import { Hono } from "hono";
import {
  getCampaigns,
  getCampaignInfo,
  getAllCampaignsWithInfo,
  getCampaignsByOwner,
  getContribution,
  isValidCampaign,
} from "../blockchain/web3.js";
import { CONTRACTS, getExplorerUrl } from "../blockchain/config.js";
import { requireAuth } from "../middleware/auth.js";
import type { DbUser } from "../db/index.js";
import type { Address } from "viem";

const blockchain = new Hono();

// =============================================================
//                    PUBLIC ROUTES
// =============================================================

/**
 * Get factory info and stats
 */
blockchain.get("/factory", async (c) => {
  try {
    const campaigns = await getCampaigns();

    return c.json({
      factoryAddress: CONTRACTS.CAMPAIGN_FACTORY,
      idrxToken: CONTRACTS.IDRX_TOKEN,
      totalCampaigns: campaigns.length,
      explorerUrl: getExplorerUrl("address", CONTRACTS.CAMPAIGN_FACTORY),
    });
  } catch (error) {
    console.error("Error getting factory info:", error);
    return c.json({ error: "Failed to get factory info" }, 500);
  }
});

/**
 * Get all campaigns from blockchain
 */
blockchain.get("/campaigns", async (c) => {
  try {
    const campaigns = await getAllCampaignsWithInfo();

    return c.json({
      campaigns: campaigns.map((campaign) => ({
        ...campaign,
        explorerUrl: getExplorerUrl("address", campaign.address),
        deadlineFormatted: new Date(campaign.deadline * 1000).toISOString(),
      })),
      total: campaigns.length,
    });
  } catch (error) {
    console.error("Error getting campaigns:", error);
    return c.json({ error: "Failed to get campaigns" }, 500);
  }
});

/**
 * Get single campaign info
 */
blockchain.get("/campaigns/:address", async (c) => {
  const address = c.req.param("address") as Address;

  try {
    // Validate campaign address
    const isValid = await isValidCampaign(address);
    if (!isValid) {
      return c.json({ error: "Invalid campaign address" }, 404);
    }

    const campaign = await getCampaignInfo(address);

    return c.json({
      campaign: {
        ...campaign,
        explorerUrl: getExplorerUrl("address", campaign.address),
        deadlineFormatted: new Date(campaign.deadline * 1000).toISOString(),
      },
    });
  } catch (error) {
    console.error("Error getting campaign:", error);
    return c.json({ error: "Failed to get campaign info" }, 500);
  }
});

// =============================================================
//                    AUTHENTICATED ROUTES
// =============================================================

/**
 * Get user's campaigns (by wallet address)
 */
blockchain.get("/my-campaigns", requireAuth, async (c) => {
  const user = c.get("user") as DbUser | null;

  if (!user?.wallet_address) {
    return c.json({ error: "Wallet not connected" }, 400);
  }

  try {
    const campaignAddresses = await getCampaignsByOwner(
      user.wallet_address as Address,
    );
    const campaigns = await Promise.all(
      campaignAddresses.map((addr) => getCampaignInfo(addr)),
    );

    return c.json({
      campaigns: campaigns.map((campaign) => ({
        ...campaign,
        explorerUrl: getExplorerUrl("address", campaign.address),
      })),
    });
  } catch (error) {
    console.error("Error getting my campaigns:", error);
    return c.json({ error: "Failed to get campaigns" }, 500);
  }
});

/**
 * Get user's contribution in a campaign
 */
blockchain.get("/campaigns/:address/contribution", requireAuth, async (c) => {
  const address = c.req.param("address") as Address;
  const user = c.get("user") as DbUser | null;

  if (!user?.wallet_address) {
    return c.json({ error: "Wallet not connected" }, 400);
  }

  try {
    const contribution = await getContribution(
      address,
      user.wallet_address as Address,
    );

    return c.json({
      campaignAddress: address,
      investorAddress: user.wallet_address,
      contribution,
    });
  } catch (error) {
    console.error("Error getting contribution:", error);
    return c.json({ error: "Failed to get contribution" }, 500);
  }
});

export default blockchain;
