import { Hono } from "hono";
import {
  query,
  transaction,
  DbInvestment,
  DbFunding,
  DbUser,
} from "../db/index.js";
import { requireAuth } from "../middleware/auth.js";
import { CreateInvestmentSchema } from "../schemas/index.js";

const investments = new Hono();

// Helper to transform DB row
function transformInvestment(row: DbInvestment) {
  return {
    id: row.id,
    userId: row.user_id,
    fundingId: row.funding_id,
    projectName: row.funding_name,
    amount: parseFloat(row.amount) || 0,
    status: row.status,
    expectedReturn: parseFloat(row.expected_return) || 0,
    actualReturn: row.actual_return ? parseFloat(row.actual_return) : null,
    investedAt: row.invested_at,
    completedAt: row.completed_at,
  };
}

// Get user's investments (AUTHENTICATED)
investments.get("/", requireAuth, async (c) => {
  const user = c.get("user") as DbUser | null;

  const result = await query<DbInvestment>(
    `SELECT i.*, f.name as funding_name
         FROM investments i
         JOIN fundings f ON i.funding_id = f.id
         WHERE i.user_id = $1
         ORDER BY i.invested_at DESC`,
    [user!.id],
  );

  return c.json({
    investments: result.rows.map(transformInvestment),
  });
});

// Get single investment (AUTHENTICATED)
investments.get("/:id", requireAuth, async (c) => {
  const id = c.req.param("id");
  const user = c.get("user") as DbUser | null;

  const result = await query<DbInvestment>(
    `SELECT i.*, f.name as funding_name
         FROM investments i
         JOIN fundings f ON i.funding_id = f.id
         WHERE i.id = $1 AND i.user_id = $2`,
    [id, user!.id],
  );

  if (result.rows.length === 0) {
    return c.json({ error: "Investment not found" }, 404);
  }

  return c.json({
    investment: transformInvestment(result.rows[0]),
  });
});

// Create investment (AUTHENTICATED)
investments.post("/", requireAuth, async (c) => {
  const user = c.get("user") as DbUser | null;
  const body = await c.req.json();

  const parsed = CreateInvestmentSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: "Invalid input", details: parsed.error.errors },
      400,
    );
  }

  const { fundingId, amount, txHash } = parsed.data;

  // Check funding exists and is active
  const fundingResult = await query<DbFunding>(
    "SELECT * FROM fundings WHERE id = $1",
    [fundingId],
  );

  if (fundingResult.rows.length === 0) {
    return c.json({ error: "Funding not found" }, 404);
  }

  const funding = fundingResult.rows[0];

  if (!funding.is_active) {
    return c.json({ error: "Funding is not active" }, 400);
  }

  if (funding.is_funded) {
    return c.json({ error: "Funding is already fully funded" }, 400);
  }

  const minimumInvestment = parseFloat(funding.minimum_investment) || 0;
  if (amount < minimumInvestment) {
    return c.json(
      {
        error: `Minimum investment is ${minimumInvestment}`,
      },
      400,
    );
  }

  // Calculate expected return
  const roiPercentage = parseFloat(funding.roi_percentage || "0") || 0;
  const expectedReturn = amount * (1 + roiPercentage / 100);

  // Use transaction to ensure atomic updates
  const investment = await transaction(async (client) => {
    // Create investment
    const invResult = await client.query(
      `INSERT INTO investments (user_id, funding_id, amount, expected_return, status)
             VALUES ($1, $2, $3, $4, 'LOCKED')
             RETURNING *`,
      [user!.id, fundingId, amount, expectedReturn],
    );

    // Update funding current amount
    const newCurrentFunding = parseFloat(funding.current_funding) + amount;
    const fundingTarget = parseFloat(funding.funding_target);
    const isFunded = newCurrentFunding >= fundingTarget;

    await client.query(
      `UPDATE fundings 
             SET current_funding = $1, is_funded = $2, updated_at = NOW()
             WHERE id = $3`,
      [newCurrentFunding, isFunded, fundingId],
    );

    // Create transaction record with optional txHash
    await client.query(
      `INSERT INTO transactions (user_id, type, amount, status, tx_hash, description)
             VALUES ($1, 'INVESTMENT', $2, 'COMPLETED', $3, $4)`,
      [user!.id, amount, txHash || null, `Investment in ${funding.name}`],
    );

    return invResult.rows[0];
  });

  // Get funding name for response
  const result = await query<DbInvestment>(
    `SELECT i.*, f.name as funding_name
         FROM investments i
         JOIN fundings f ON i.funding_id = f.id
         WHERE i.id = $1`,
    [investment.id],
  );

  return c.json(
    {
      investment: transformInvestment(result.rows[0]),
    },
    201,
  );
});

export default investments;
