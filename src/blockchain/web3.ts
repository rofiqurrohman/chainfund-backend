import { publicClient, CONTRACTS, fromIdrxWei } from "./config.js";
import { CAMPAIGN_FACTORY_ABI, CAMPAIGN_VAULT_ABI, ERC20_ABI } from "./abis.js";
import type { Address } from "viem";

// =============================================================
//                    CAMPAIGN INFO TYPE
// =============================================================

export interface CampaignInfo {
  address: Address;
  owner: Address;
  targetAmount: number;
  deadline: number;
  totalRaised: number;
  withdrawn: boolean;
  investorCount: number;
  isActive: boolean;
  isSuccessful: boolean;
  progress: number;
  remainingTime: number;
}

// =============================================================
//                    FACTORY FUNCTIONS
// =============================================================

/**
 * Get all campaign addresses from factory
 */
export async function getCampaigns(): Promise<Address[]> {
  const campaigns = await publicClient.readContract({
    address: CONTRACTS.CAMPAIGN_FACTORY as Address,
    abi: CAMPAIGN_FACTORY_ABI,
    functionName: "getCampaigns",
  });
  return campaigns as Address[];
}

/**
 * Get campaign count
 */
export async function getCampaignCount(): Promise<number> {
  const count = await publicClient.readContract({
    address: CONTRACTS.CAMPAIGN_FACTORY as Address,
    abi: CAMPAIGN_FACTORY_ABI,
    functionName: "getCampaignCount",
  });
  return Number(count);
}

/**
 * Get campaigns by owner
 */
export async function getCampaignsByOwner(owner: Address): Promise<Address[]> {
  const campaigns = await publicClient.readContract({
    address: CONTRACTS.CAMPAIGN_FACTORY as Address,
    abi: CAMPAIGN_FACTORY_ABI,
    functionName: "getCampaignsByOwner",
    args: [owner],
  });
  return campaigns as Address[];
}

/**
 * Check if address is valid campaign
 */
export async function isValidCampaign(
  campaignAddress: Address,
): Promise<boolean> {
  const isValid = await publicClient.readContract({
    address: CONTRACTS.CAMPAIGN_FACTORY as Address,
    abi: CAMPAIGN_FACTORY_ABI,
    functionName: "isValidCampaign",
    args: [campaignAddress],
  });
  return isValid as boolean;
}

// =============================================================
//                    VAULT FUNCTIONS
// =============================================================

/**
 * Get detailed campaign info from vault
 */
export async function getCampaignInfo(
  campaignAddress: Address,
): Promise<CampaignInfo> {
  const [info, isActive, isSuccessful, progress, remainingTime] =
    await Promise.all([
      publicClient.readContract({
        address: campaignAddress,
        abi: CAMPAIGN_VAULT_ABI,
        functionName: "getCampaignInfo",
      }),
      publicClient.readContract({
        address: campaignAddress,
        abi: CAMPAIGN_VAULT_ABI,
        functionName: "isActive",
      }),
      publicClient.readContract({
        address: campaignAddress,
        abi: CAMPAIGN_VAULT_ABI,
        functionName: "isSuccessful",
      }),
      publicClient.readContract({
        address: campaignAddress,
        abi: CAMPAIGN_VAULT_ABI,
        functionName: "getProgress",
      }),
      publicClient.readContract({
        address: campaignAddress,
        abi: CAMPAIGN_VAULT_ABI,
        functionName: "getRemainingTime",
      }),
    ]);

  const [owner, targetAmount, deadline, totalRaised, withdrawn, investorCount] =
    info as [Address, bigint, bigint, bigint, boolean, bigint];

  return {
    address: campaignAddress,
    owner,
    targetAmount: fromIdrxWei(targetAmount),
    deadline: Number(deadline),
    totalRaised: fromIdrxWei(totalRaised),
    withdrawn,
    investorCount: Number(investorCount),
    isActive: isActive as boolean,
    isSuccessful: isSuccessful as boolean,
    progress: Number(progress) / 100, // Convert basis points to percentage
    remainingTime: Number(remainingTime),
  };
}

/**
 * Get investor contribution for a campaign
 */
export async function getContribution(
  campaignAddress: Address,
  investor: Address,
): Promise<number> {
  const contribution = await publicClient.readContract({
    address: campaignAddress,
    abi: CAMPAIGN_VAULT_ABI,
    functionName: "getContribution",
    args: [investor],
  });
  return fromIdrxWei(contribution as bigint);
}

/**
 * Get all campaigns with full info
 */
export async function getAllCampaignsWithInfo(): Promise<CampaignInfo[]> {
  const addresses = await getCampaigns();
  const campaignInfos = await Promise.all(
    addresses.map((addr) => getCampaignInfo(addr)),
  );
  return campaignInfos;
}

// =============================================================
//                    IDRX TOKEN FUNCTIONS
// =============================================================

/**
 * Get IDRX balance
 */
export async function getIdrxBalance(address: Address): Promise<number> {
  const balance = await publicClient.readContract({
    address: CONTRACTS.IDRX_TOKEN as Address,
    abi: ERC20_ABI,
    functionName: "balanceOf",
    args: [address],
  });
  return fromIdrxWei(balance as bigint);
}

/**
 * Get IDRX allowance for campaign
 */
export async function getIdrxAllowance(
  owner: Address,
  spender: Address,
): Promise<number> {
  const allowance = await publicClient.readContract({
    address: CONTRACTS.IDRX_TOKEN as Address,
    abi: ERC20_ABI,
    functionName: "allowance",
    args: [owner, spender],
  });
  return fromIdrxWei(allowance as bigint);
}
