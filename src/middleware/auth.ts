import { Context, Next } from "hono";
import { PrivyClient } from "@privy-io/node";
import { query } from "../db/index.js";
import type { User } from "../schemas/index.js";

// Initialize Privy client with new config object format
const privyClient = new PrivyClient({
  appId: process.env.PRIVY_APP_ID || "",
  appSecret: process.env.PRIVY_APP_SECRET || "",
});

// Extend Hono context with user
declare module "hono" {
  interface ContextVariableMap {
    user: User | null;
    privyUserId: string | null;
  }
}

/**
 * Auth middleware - verifies Privy JWT token
 * Sets user in context if authenticated
 * Does NOT block unauthenticated requests (use requireAuth for that)
 */
export async function authMiddleware(c: Context, next: Next) {
  const authHeader = c.req.header("Authorization");

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    c.set("user", null);
    c.set("privyUserId", null);
    return next();
  }

  const token = authHeader.replace("Bearer ", "");

  try {
    // Verify token with Privy using new SDK API
    const verifiedClaims = await privyClient
      .utils()
      .auth()
      .verifyAccessToken(token);
    // Note: response uses snake_case (user_id) not camelCase (userId)
    const privyUserId = verifiedClaims.user_id;

    c.set("privyUserId", privyUserId);

    // Get user from database
    const result = await query<User>(
      "SELECT * FROM users WHERE privy_id = $1",
      [privyUserId],
    );

    if (result.rows.length > 0) {
      c.set("user", result.rows[0]);
    } else {
      // User not in database yet - will be synced on first protected request
      c.set("user", null);
    }

    return next();
  } catch (error) {
    console.error("Auth verification failed:", error);
    c.set("user", null);
    c.set("privyUserId", null);
    return next();
  }
}

/**
 * Require authentication middleware
 * Use this for routes that require a logged-in user
 */
export async function requireAuth(c: Context, next: Next) {
  const privyUserId = c.get("privyUserId");

  if (!privyUserId) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  // Sync user to database if not exists
  let user = c.get("user");
  if (!user && privyUserId) {
    console.log(`[Auth] User ${privyUserId} not in DB, syncing from Privy...`);
    user = await syncUserFromPrivy(privyUserId);
    if (user) {
      c.set("user", user);
      console.log(`[Auth] User synced successfully: ${user.id}`);
    } else {
      console.log(`[Auth] Failed to sync user, creating minimal record...`);
      // Fallback: create minimal user record if Privy API fails
      user = await createMinimalUser(privyUserId);
      if (user) {
        c.set("user", user);
        console.log(`[Auth] Minimal user created: ${user.id}`);
      }
    }
  }

  if (!user) {
    console.error(`[Auth] Could not get or create user for ${privyUserId}`);
    return c.json({ error: "User not found" }, 401);
  }

  return next();
}

/**
 * Create minimal user record when Privy API is unavailable
 */
async function createMinimalUser(privyUserId: string): Promise<User | null> {
  try {
    const result = await query<User>(
      `INSERT INTO users (privy_id)
       VALUES ($1)
       ON CONFLICT (privy_id) DO UPDATE SET updated_at = NOW()
       RETURNING *`,
      [privyUserId],
    );
    return result.rows[0] || null;
  } catch (error) {
    console.error("Failed to create minimal user:", error);
    return null;
  }
}

/**
 * Sync user from Privy to database
 * Extracts all linked accounts including email, wallets, OAuth profiles
 */
async function syncUserFromPrivy(privyUserId: string): Promise<User | null> {
  try {
    console.log(`[Privy] Fetching user ${privyUserId}...`);

    // Get user info from Privy using the users()._get() method
    const privyUser = await privyClient.users()._get(privyUserId);

    if (!privyUser) {
      console.log(`[Privy] No user found for ${privyUserId}`);
      return null;
    }

    console.log(
      `[Privy] Found user with ${privyUser.linked_accounts.length} linked accounts`,
    );

    // Extract all user data from linked accounts
    let email: string | null = null;
    let walletAddress: string | null = null;
    let name: string | null = null;
    let avatarUrl: string | null = null;

    for (const account of privyUser.linked_accounts) {
      console.log(`[Privy] Processing account type: ${account.type}`);

      // Email account
      if (account.type === "email" && "address" in account) {
        email = account.address;
        console.log(`[Privy] Found email: ${email}`);
      }

      // External wallet (MetaMask, etc.)
      if (account.type === "wallet" && "address" in account) {
        // Prefer external wallet over embedded
        if (
          !walletAddress ||
          !(
            "connector_type" in account && account.connector_type === "embedded"
          )
        ) {
          walletAddress = account.address;
          console.log(`[Privy] Found external wallet: ${walletAddress}`);
        }
      }

      // Embedded wallet (created by Privy for email users)
      if (
        account.type === "wallet" &&
        "address" in account &&
        "connector_type" in account &&
        account.connector_type === "embedded"
      ) {
        // Only use embedded wallet if no external wallet
        if (!walletAddress) {
          walletAddress = account.address;
          console.log(`[Privy] Found embedded wallet: ${walletAddress}`);
        }
      }

      // Google OAuth - get name and profile picture
      if (account.type === "google_oauth" && "name" in account) {
        if (!name && account.name) {
          name = account.name;
          console.log(`[Privy] Found name from Google: ${name}`);
        }
        // Google doesn't provide profile picture in Privy
      }

      // Twitter OAuth - get name and profile picture
      if (account.type === "twitter_oauth") {
        if (!name && "name" in account && account.name) {
          name = account.name;
          console.log(`[Privy] Found name from Twitter: ${name}`);
        }
        if (
          !avatarUrl &&
          "profile_picture_url" in account &&
          account.profile_picture_url
        ) {
          avatarUrl = account.profile_picture_url;
          console.log(`[Privy] Found avatar from Twitter: ${avatarUrl}`);
        }
      }

      // Discord OAuth
      if (account.type === "discord_oauth") {
        if (!name && "username" in account && account.username) {
          name = account.username;
          console.log(`[Privy] Found name from Discord: ${name}`);
        }
      }

      // GitHub OAuth
      if (account.type === "github_oauth") {
        if (!name && "name" in account && account.name) {
          name = account.name;
          console.log(`[Privy] Found name from GitHub: ${name}`);
        } else if (!name && "username" in account && account.username) {
          name = account.username;
        }
      }
    }

    console.log(
      `[Privy] Extracted data - email: ${email}, wallet: ${walletAddress}, name: ${name}`,
    );

    // Upsert user in database
    const result = await query<User>(
      `INSERT INTO users (privy_id, email, wallet_address, name, avatar_url)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (privy_id) DO UPDATE SET
         email = COALESCE(EXCLUDED.email, users.email),
         wallet_address = COALESCE(EXCLUDED.wallet_address, users.wallet_address),
         name = COALESCE(EXCLUDED.name, users.name),
         avatar_url = COALESCE(EXCLUDED.avatar_url, users.avatar_url),
         updated_at = NOW()
       RETURNING *`,
      [privyUserId, email, walletAddress, name, avatarUrl],
    );

    console.log(`[DB] User upserted: ${result.rows[0]?.id}`);
    return result.rows[0] || null;
  } catch (error) {
    console.error("[Privy] Failed to sync user from Privy:", error);
    return null;
  }
}
