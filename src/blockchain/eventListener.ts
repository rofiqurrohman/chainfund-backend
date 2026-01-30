import {
  publicClient,
  CONTRACTS,
  fromIdrxWei,
  getExplorerUrl,
} from "./config.js";
import { CAMPAIGN_FACTORY_ABI, CAMPAIGN_VAULT_ABI } from "./abis.js";
import { query } from "../db/index.js";
import type { Address } from "viem";

// =============================================================
//                    EVENT TYPES
// =============================================================

interface CampaignCreatedEvent {
  campaign: Address;
  owner: Address;
  targetAmount: bigint;
  duration: bigint;
  deadline: bigint;
}

interface InvestedEvent {
  investor: Address;
  amount: bigint;
  totalRaised: bigint;
}

interface WithdrawnEvent {
  owner: Address;
  amount: bigint;
}

interface RefundedEvent {
  investor: Address;
  amount: bigint;
}

// =============================================================
//                    EVENT HANDLERS
// =============================================================

/**
 * Handle CampaignCreated event - sync to database
 */
async function handleCampaignCreated(
  args: CampaignCreatedEvent,
  txHash: string,
): Promise<void> {
  console.log(`📢 CampaignCreated: ${args.campaign} by ${args.owner}`);

  try {
    // Check if user exists
    const userResult = await query<{ id: string }>(
      "SELECT id FROM users WHERE wallet_address = $1",
      [args.owner.toLowerCase()],
    );

    if (userResult.rows.length === 0) {
      console.log(`⚠️ User not found for wallet: ${args.owner}`);
      return;
    }

    const userId = userResult.rows[0].id;
    const targetAmount = fromIdrxWei(args.targetAmount);
    const deadline = new Date(Number(args.deadline) * 1000);

    // Create or update funding with contract address
    await query(
      `INSERT INTO fundings (
                user_id, name, description, contract_address, tx_hash,
                funding_target, end_date, is_active
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, true)
            ON CONFLICT (contract_address) DO UPDATE SET
                tx_hash = EXCLUDED.tx_hash,
                updated_at = NOW()`,
      [
        userId,
        `Campaign ${args.campaign.slice(0, 8)}`,
        "Campaign created from blockchain",
        args.campaign.toLowerCase(),
        txHash,
        targetAmount,
        deadline,
      ],
    );

    console.log(`✅ Synced campaign ${args.campaign} to database`);
  } catch (error) {
    console.error(`❌ Error syncing campaign:`, error);
  }
}

/**
 * Handle Invested event - sync to database
 */
async function handleInvested(
  campaignAddress: Address,
  args: InvestedEvent,
  txHash: string,
): Promise<void> {
  console.log(
    `📢 Invested: ${args.investor} invested ${fromIdrxWei(args.amount)} IDRX`,
  );

  try {
    // Get user
    const userResult = await query<{ id: string }>(
      "SELECT id FROM users WHERE wallet_address = $1",
      [args.investor.toLowerCase()],
    );

    if (userResult.rows.length === 0) {
      console.log(`⚠️ Investor not found: ${args.investor}`);
      return;
    }

    // Get funding
    const fundingResult = await query<{ id: string; roi_percentage: string }>(
      "SELECT id, roi_percentage FROM fundings WHERE contract_address = $1",
      [campaignAddress.toLowerCase()],
    );

    if (fundingResult.rows.length === 0) {
      console.log(`⚠️ Funding not found for campaign: ${campaignAddress}`);
      return;
    }

    const userId = userResult.rows[0].id;
    const fundingId = fundingResult.rows[0].id;
    const amount = fromIdrxWei(args.amount);
    const roiPercentage = parseFloat(
      fundingResult.rows[0].roi_percentage || "0",
    );
    const expectedReturn = amount * (1 + roiPercentage / 100);

    // Create investment record
    await query(
      `INSERT INTO investments (
                user_id, funding_id, amount, expected_return, status, tx_hash
            ) VALUES ($1, $2, $3, $4, 'LOCKED', $5)
            ON CONFLICT DO NOTHING`,
      [userId, fundingId, amount, expectedReturn, txHash],
    );

    // Update funding current amount
    const totalRaised = fromIdrxWei(args.totalRaised);
    await query(
      `UPDATE fundings SET 
                current_funding = $1,
                updated_at = NOW()
            WHERE contract_address = $2`,
      [totalRaised, campaignAddress.toLowerCase()],
    );

    // Create transaction record
    await query(
      `INSERT INTO transactions (user_id, type, amount, status, tx_hash, description)
            VALUES ($1, 'INVESTMENT', $2, 'COMPLETED', $3, $4)`,
      [userId, amount, txHash, `Investment in campaign`],
    );

    console.log(`✅ Synced investment from ${args.investor}`);
  } catch (error) {
    console.error(`❌ Error syncing investment:`, error);
  }
}

/**
 * Handle Withdrawn event - update funding status
 */
async function handleWithdrawn(
  campaignAddress: Address,
  args: WithdrawnEvent,
  txHash: string,
): Promise<void> {
  console.log(
    `📢 Withdrawn: ${args.owner} withdrew ${fromIdrxWei(args.amount)} IDRX`,
  );

  try {
    // Update funding status
    await query(
      `UPDATE fundings SET 
                is_funded = true,
                is_active = false,
                updated_at = NOW()
            WHERE contract_address = $1`,
      [campaignAddress.toLowerCase()],
    );

    // Update all investments for this funding
    await query(
      `UPDATE investments SET 
                status = 'COMPLETED',
                completed_at = NOW()
            WHERE funding_id = (
                SELECT id FROM fundings WHERE contract_address = $1
            )`,
      [campaignAddress.toLowerCase()],
    );

    console.log(`✅ Synced withdrawal for campaign ${campaignAddress}`);
  } catch (error) {
    console.error(`❌ Error syncing withdrawal:`, error);
  }
}

/**
 * Handle Refunded event - update investment status
 */
async function handleRefunded(
  campaignAddress: Address,
  args: RefundedEvent,
  txHash: string,
): Promise<void> {
  console.log(
    `📢 Refunded: ${args.investor} refunded ${fromIdrxWei(args.amount)} IDRX`,
  );

  try {
    // Get user
    const userResult = await query<{ id: string }>(
      "SELECT id FROM users WHERE wallet_address = $1",
      [args.investor.toLowerCase()],
    );

    if (userResult.rows.length === 0) return;

    const userId = userResult.rows[0].id;
    const amount = fromIdrxWei(args.amount);

    // Update investment status
    await query(
      `UPDATE investments SET 
                status = 'FAILED',
                completed_at = NOW()
            WHERE user_id = $1 AND funding_id = (
                SELECT id FROM fundings WHERE contract_address = $2
            )`,
      [userId, campaignAddress.toLowerCase()],
    );

    // Create refund transaction
    await query(
      `INSERT INTO transactions (user_id, type, amount, status, tx_hash, description)
            VALUES ($1, 'REFUND', $2, 'COMPLETED', $3, 'Campaign refund')`,
      [userId, amount, txHash],
    );

    console.log(`✅ Synced refund for ${args.investor}`);
  } catch (error) {
    console.error(`❌ Error syncing refund:`, error);
  }
}

// =============================================================
//                    EVENT LISTENER
// =============================================================

let isListening = false;
let unwatchFactory: (() => void) | null = null;
const campaignWatchers = new Map<string, () => void>();

/**
 * Start listening to Factory events
 */
export function startFactoryEventListener(): void {
  if (isListening) {
    console.log("⚠️ Event listener already running");
    return;
  }

  console.log("🎧 Starting Factory event listener...");

  unwatchFactory = publicClient.watchContractEvent({
    address: CONTRACTS.CAMPAIGN_FACTORY as Address,
    abi: CAMPAIGN_FACTORY_ABI,
    eventName: "CampaignCreated",
    onLogs: async (logs) => {
      for (const log of logs) {
        const args = (log as unknown as { args: CampaignCreatedEvent }).args;
        const txHash = log.transactionHash || "";

        await handleCampaignCreated(args, txHash);

        // Start watching the new campaign
        startCampaignEventListener(args.campaign);
      }
    },
    onError: (error) => {
      // console.error("❌ Factory event error:", error);
    },
  });

  isListening = true;
  console.log("✅ Factory event listener started");
}

/**
 * Start listening to Campaign Vault events
 */
export function startCampaignEventListener(campaignAddress: Address): void {
  const key = campaignAddress.toLowerCase();

  if (campaignWatchers.has(key)) {
    return; // Already watching
  }

  console.log(`🎧 Starting event listener for campaign: ${campaignAddress}`);

  // Watch Invested events
  const unwatchInvested = publicClient.watchContractEvent({
    address: campaignAddress,
    abi: CAMPAIGN_VAULT_ABI,
    eventName: "Invested",
    onLogs: async (logs) => {
      for (const log of logs) {
        const args = (log as unknown as { args: InvestedEvent }).args;
        await handleInvested(campaignAddress, args, log.transactionHash || "");
      }
    },
  });

  // Watch Withdrawn events
  const unwatchWithdrawn = publicClient.watchContractEvent({
    address: campaignAddress,
    abi: CAMPAIGN_VAULT_ABI,
    eventName: "Withdrawn",
    onLogs: async (logs) => {
      for (const log of logs) {
        const args = (log as unknown as { args: WithdrawnEvent }).args;
        await handleWithdrawn(campaignAddress, args, log.transactionHash || "");
      }
    },
  });

  // Watch Refunded events
  const unwatchRefunded = publicClient.watchContractEvent({
    address: campaignAddress,
    abi: CAMPAIGN_VAULT_ABI,
    eventName: "Refunded",
    onLogs: async (logs) => {
      for (const log of logs) {
        const args = (log as unknown as { args: RefundedEvent }).args;
        await handleRefunded(campaignAddress, args, log.transactionHash || "");
      }
    },
  });

  // Store cleanup functions
  campaignWatchers.set(key, () => {
    unwatchInvested();
    unwatchWithdrawn();
    unwatchRefunded();
  });
}

/**
 * Start watching all existing campaigns
 */
export async function startAllCampaignListeners(): Promise<void> {
  try {
    const campaignCount = await publicClient.readContract({
      address: CONTRACTS.CAMPAIGN_FACTORY as Address,
      abi: CAMPAIGN_FACTORY_ABI,
      functionName: "getCampaignCount",
    });

    const campaigns = await publicClient.readContract({
      address: CONTRACTS.CAMPAIGN_FACTORY as Address,
      abi: CAMPAIGN_FACTORY_ABI,
      functionName: "getCampaigns",
    });

    console.log(`📊 Found ${campaignCount} existing campaigns`);

    for (const campaign of campaigns as Address[]) {
      startCampaignEventListener(campaign);
    }
  } catch (error) {
    console.error("❌ Error starting campaign listeners:", error);
  }
}

/**
 * Stop all event listeners
 */
export function stopEventListeners(): void {
  if (unwatchFactory) {
    unwatchFactory();
    unwatchFactory = null;
  }

  for (const unwatch of campaignWatchers.values()) {
    unwatch();
  }
  campaignWatchers.clear();

  isListening = false;
  console.log("🛑 All event listeners stopped");
}

/**
 * Initialize event listeners
 */
export async function initEventListeners(): Promise<void> {
  startFactoryEventListener();
  await startAllCampaignListeners();
}
