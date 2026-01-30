import { createPublicClient, http, Chain } from "viem";
import { baseSepolia, base } from "viem/chains";

// =============================================================
//                      CHAIN CONFIGURATION
// =============================================================

const CHAIN_ID = parseInt(process.env.CHAIN_ID || "84532");

export const getChain = (): Chain => {
  switch (CHAIN_ID) {
    case 8453:
      return base;
    case 84532:
    default:
      return baseSepolia;
  }
};

// =============================================================
//                    CONTRACT ADDRESSES
// =============================================================

export const CONTRACTS = {
  // CampaignFactory address - deployed contract
  CAMPAIGN_FACTORY:
    process.env.CAMPAIGN_FACTORY_ADDRESS ||
    "0x86dE4584E46c52A6f7bB910a924C419c9A5F346f",

  // IDRX Token address
  IDRX_TOKEN:
    process.env.IDRX_TOKEN_ADDRESS ||
    "0x0000000000000000000000000000000000000000",
} as const;

// =============================================================
//                       RPC CONFIGURATION
// =============================================================

// Public RPC endpoints for Base
const RPC_URLS = {
  // Base Mainnet public RPCs
  mainnet: [
    "https://mainnet.base.org",
    "https://base.llamarpc.com",
    "https://base.drpc.org",
  ],
  // Base Sepolia public RPCs
  sepolia: [
    "https://sepolia.base.org",
    "https://base-sepolia.drpc.org",
    "https://base-sepolia-rpc.publicnode.com",
  ],
} as const;

const getRpcUrl = (): string => {
  const chain = getChain();
  if (chain.id === 8453) {
    return process.env.BASE_MAINNET_RPC_URL || RPC_URLS.mainnet[0];
  }
  // Use env var or fallback to public RPC
  return process.env.BASE_SEPOLIA_RPC_URL || RPC_URLS.sepolia[0];
};

// =============================================================
//                       PUBLIC CLIENT
// =============================================================

// Create client - uses chain's default RPC if custom URL fails
export const publicClient = createPublicClient({
  chain: getChain(),
  transport: http(getRpcUrl(), {
    retryCount: 3,
    retryDelay: 1000,
  }),
});

// =============================================================
//                       BLOCK EXPLORER
// =============================================================

export const getExplorerUrl = (
  type: "tx" | "address",
  hash: string,
): string => {
  const chain = getChain();
  const baseUrl =
    chain.id === 8453 ? "https://basescan.org" : "https://sepolia.basescan.org";

  return `${baseUrl}/${type}/${hash}`;
};

// =============================================================
//                       CONSTANTS
// =============================================================

export const IDRX_DECIMALS = 18;

// Convert IDRX amount to wei (with decimals)
export const toIdrxWei = (amount: number): bigint => {
  return BigInt(Math.floor(amount * 10 ** IDRX_DECIMALS));
};

// Convert wei to IDRX amount
export const fromIdrxWei = (wei: bigint): number => {
  return Number(wei) / 10 ** IDRX_DECIMALS;
};

// =============================================================
//                       LOGGING
// =============================================================

export const logBlockchainConfig = () => {
  const chain = getChain();
  console.log(`
🔗 Blockchain Configuration
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
📡 Chain: ${chain.name} (${chain.id})
🏭 Factory: ${CONTRACTS.CAMPAIGN_FACTORY}
💰 IDRX: ${CONTRACTS.IDRX_TOKEN}
🌐 RPC: ${getRpcUrl()}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`);
};
