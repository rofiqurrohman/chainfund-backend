import pg from "pg";
import dotenv from "dotenv";

dotenv.config();

const { Pool } = pg;

export const databaseConfig = {
  host: process.env.DATABASE_HOST || "localhost",
  port: parseInt(process.env.DATABASE_PORT || "5432"),
  database: process.env.DATABASE_NAME || "chainfund",
  user: process.env.DATABASE_USER || "postgres",
  password: process.env.DATABASE_PASSWORD || "password",
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
  ssl: { rejectUnauthorized: false },
};

// Create connection pool
export const pool = new Pool(databaseConfig);

// Test connection
pool.on("connect", () => {
  console.log("📦 Connected to PostgreSQL");
});

pool.on("error", (err) => {
  console.error("❌ PostgreSQL pool error:", err);
});

// DB Row types (snake_case as returned by PostgreSQL)
export interface DbUser {
  id: string;
  privy_id: string;
  email: string | null;
  wallet_address: string | null;
  name: string | null;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface DbFunding {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  industry: string | null;
  location: string | null;
  risk_level: string;
  funding_target: string;
  current_funding: string;
  minimum_investment: string;
  roi_percentage: string | null;
  duration_months: number | null;
  start_date: string | null;
  end_date: string | null;
  remaining_days: number;
  image_url: string | null;
  is_active: boolean;
  is_funded: boolean;
  contract_address: string | null;
  monthly_revenue: string | null;
  monthly_expenses: string | null;
  net_profit: string | null;
  profit_margin: string | null;
  business_age: number | null;
  created_at: string;
  updated_at: string;
}

export interface DbInvestment {
  id: string;
  user_id: string;
  funding_id: string;
  funding_name?: string;
  amount: string;
  status: string;
  expected_return: string;
  actual_return: string | null;
  invested_at: string;
  completed_at: string | null;
}

export interface DbTransaction {
  id: string;
  user_id: string;
  type: string;
  amount: string;
  status: string;
  tx_hash: string | null;
  description: string | null;
  created_at: string;
}

export interface DbStats {
  total_invested: string;
  total_earnings: string;
  total_expected?: string;
  active_investments: string;
  completed_investments: string;
  total_deposited?: string;
  total_withdrawn?: string;
  total_profit?: string;
  pending_transactions?: string;
  month?: string;
  earnings?: string;
  invested?: string;
  count?: string;
}

// Helper function for queries
export async function query<T extends pg.QueryResultRow = pg.QueryResultRow>(
  text: string,
  params?: unknown[],
): Promise<pg.QueryResult<T>> {
  const start = Date.now();
  const result = await pool.query<T>(text, params);
  const duration = Date.now() - start;
  console.log(`📊 Query executed in ${duration}ms, rows: ${result.rowCount}`);
  return result;
}

// Transaction helper
export async function transaction<T>(
  callback: (client: pg.PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await callback(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export default pool;
