import { Hono } from "hono";
import { query, DbFunding, DbUser } from "../db/index.js";
import { requireAuth } from "../middleware/auth.js";
import {
  CreateFundingSchema,
  UpdateFundingSchema,
  FundingQuerySchema,
} from "../schemas/index.js";

const fundings = new Hono();

// Helper to transform DB row to API response
function transformFunding(row: DbFunding) {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    description: row.description,
    industry: row.industry,
    location: row.location,
    riskLevel: row.risk_level,
    fundingTarget: parseFloat(row.funding_target) || 0,
    currentFunding: parseFloat(row.current_funding) || 0,
    minimumInvestment: parseFloat(row.minimum_investment) || 0,
    roiPercentage: parseFloat(row.roi_percentage || "0") || 0,
    durationMonths: row.duration_months,
    startDate: row.start_date,
    endDate: row.end_date,
    remainingDays: row.remaining_days,
    imageUrl: row.image_url,
    isActive: row.is_active,
    isFunded: row.is_funded,
    contractAddress: row.contract_address,
    financialDetails: {
      monthlyRevenue: parseFloat(row.monthly_revenue || "0") || 0,
      monthlyExpenses: parseFloat(row.monthly_expenses || "0") || 0,
      netProfit: parseFloat(row.net_profit || "0") || 0,
      profitMargin: parseFloat(row.profit_margin || "0") || 0,
      businessAge: row.business_age,
    },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// List all fundings (PUBLIC)
fundings.get("/", async (c) => {
  const queryParams = FundingQuerySchema.safeParse(c.req.query());

  const { page, limit, industry, riskLevel, isActive, isFunded, search } =
    queryParams.success ? queryParams.data : { page: 1, limit: 10 };

  const offset = (page - 1) * limit;

  // Build query conditions
  const conditions: string[] = [];
  const params: unknown[] = [];
  let paramIndex = 1;

  if (industry) {
    conditions.push(`industry = $${paramIndex++}`);
    params.push(industry);
  }
  if (riskLevel) {
    conditions.push(`risk_level = $${paramIndex++}`);
    params.push(riskLevel);
  }
  if (isActive !== undefined) {
    conditions.push(`is_active = $${paramIndex++}`);
    params.push(isActive);
  }
  if (isFunded !== undefined) {
    conditions.push(`is_funded = $${paramIndex++}`);
    params.push(isFunded);
  }
  if (search) {
    conditions.push(
      `(name ILIKE $${paramIndex} OR description ILIKE $${paramIndex})`,
    );
    params.push(`%${search}%`);
    paramIndex++;
  }

  const whereClause =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  // Get total count
  const countResult = await query<{ count: string }>(
    `SELECT COUNT(*) FROM fundings ${whereClause}`,
    params,
  );
  const total = parseInt(countResult.rows[0].count);

  // Get fundings
  const result = await query<DbFunding>(
    `SELECT * FROM fundings ${whereClause} 
         ORDER BY created_at DESC 
         LIMIT $${paramIndex++} OFFSET $${paramIndex}`,
    [...params, limit, offset],
  );

  return c.json({
    fundings: result.rows.map(transformFunding),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  });
});

// Get single funding (PUBLIC)
fundings.get("/:id", async (c) => {
  const id = c.req.param("id");

  const result = await query<DbFunding>(
    "SELECT * FROM fundings WHERE id = $1",
    [id],
  );

  if (result.rows.length === 0) {
    return c.json({ error: "Funding not found" }, 404);
  }

  interface DbUpdate {
    id: string;
    title: string;
    content: string | null;
    created_at: string;
  }

  // Get funding updates
  const updatesResult = await query<DbUpdate>(
    `SELECT id, title, content, created_at 
         FROM funding_updates 
         WHERE funding_id = $1 
         ORDER BY created_at DESC`,
    [id],
  );

  const funding = transformFunding(result.rows[0]);

  return c.json({
    funding: {
      ...funding,
      updates: updatesResult.rows.map((row) => ({
        id: row.id,
        title: row.title,
        content: row.content,
        date: row.created_at,
      })),
    },
  });
});

// Get user's own fundings (AUTHENTICATED)
fundings.get("/my/list", requireAuth, async (c) => {
  const user = c.get("user") as DbUser | null;

  const result = await query<DbFunding>(
    `SELECT * FROM fundings WHERE user_id = $1 ORDER BY created_at DESC`,
    [user!.id],
  );

  return c.json({
    fundings: result.rows.map(transformFunding),
  });
});

// Create funding (AUTHENTICATED)
fundings.post("/", requireAuth, async (c) => {
  const user = c.get("user") as DbUser | null;
  const body = await c.req.json();

  const parsed = CreateFundingSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: "Invalid input", details: parsed.error.errors },
      400,
    );
  }

  const data = parsed.data;

  const result = await query<DbFunding>(
    `INSERT INTO fundings (
            user_id, name, description, industry, location, risk_level,
            funding_target, minimum_investment, roi_percentage, duration_months,
            start_date, end_date, remaining_days, image_url, is_active,
            monthly_revenue, monthly_expenses, net_profit, profit_margin, business_age
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20)
        RETURNING *`,
    [
      user!.id,
      data.name,
      data.description,
      data.industry,
      data.location,
      data.riskLevel,
      data.fundingTarget,
      data.minimumInvestment,
      data.roiPercentage,
      data.durationMonths,
      data.startDate,
      data.endDate,
      data.remainingDays,
      data.imageUrl,
      data.isActive,
      data.monthlyRevenue,
      data.monthlyExpenses,
      data.netProfit,
      data.profitMargin,
      data.businessAge,
    ],
  );

  return c.json(
    {
      funding: transformFunding(result.rows[0]),
    },
    201,
  );
});

// Update funding (OWNER ONLY)
fundings.put("/:id", requireAuth, async (c) => {
  const id = c.req.param("id");
  const user = c.get("user") as DbUser | null;
  const body = await c.req.json();

  // Check ownership
  const existing = await query<{ user_id: string }>(
    "SELECT user_id FROM fundings WHERE id = $1",
    [id],
  );

  if (existing.rows.length === 0) {
    return c.json({ error: "Funding not found" }, 404);
  }

  if (existing.rows[0].user_id !== user!.id) {
    return c.json({ error: "Forbidden" }, 403);
  }

  const parsed = UpdateFundingSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: "Invalid input", details: parsed.error.errors },
      400,
    );
  }

  const data = parsed.data;

  // Build dynamic update query
  const updates: string[] = [];
  const values: unknown[] = [];
  let paramIndex = 1;

  const fields: [string, unknown][] = [
    ["name", data.name],
    ["description", data.description],
    ["industry", data.industry],
    ["location", data.location],
    ["risk_level", data.riskLevel],
    ["funding_target", data.fundingTarget],
    ["minimum_investment", data.minimumInvestment],
    ["roi_percentage", data.roiPercentage],
    ["duration_months", data.durationMonths],
    ["start_date", data.startDate],
    ["end_date", data.endDate],
    ["remaining_days", data.remainingDays],
    ["image_url", data.imageUrl],
    ["is_active", data.isActive],
    ["monthly_revenue", data.monthlyRevenue],
    ["monthly_expenses", data.monthlyExpenses],
    ["net_profit", data.netProfit],
    ["profit_margin", data.profitMargin],
    ["business_age", data.businessAge],
  ];

  for (const [field, value] of fields) {
    if (value !== undefined) {
      updates.push(`${field} = $${paramIndex++}`);
      values.push(value);
    }
  }

  if (updates.length === 0) {
    return c.json({ error: "No updates provided" }, 400);
  }

  values.push(id);

  const result = await query<DbFunding>(
    `UPDATE fundings SET ${updates.join(", ")}, updated_at = NOW() 
         WHERE id = $${paramIndex}
         RETURNING *`,
    values,
  );

  return c.json({
    funding: transformFunding(result.rows[0]),
  });
});

// Delete funding (OWNER ONLY)
fundings.delete("/:id", requireAuth, async (c) => {
  const id = c.req.param("id");
  const user = c.get("user") as DbUser | null;

  // Check ownership
  const existing = await query<{ user_id: string }>(
    "SELECT user_id FROM fundings WHERE id = $1",
    [id],
  );

  if (existing.rows.length === 0) {
    return c.json({ error: "Funding not found" }, 404);
  }

  if (existing.rows[0].user_id !== user!.id) {
    return c.json({ error: "Forbidden" }, 403);
  }

  // Check if there are any investments
  const investmentsResult = await query<{ count: string }>(
    "SELECT COUNT(*) FROM investments WHERE funding_id = $1",
    [id],
  );

  if (parseInt(investmentsResult.rows[0].count) > 0) {
    return c.json(
      { error: "Cannot delete funding with existing investments" },
      400,
    );
  }

  await query("DELETE FROM fundings WHERE id = $1", [id]);

  return c.json({ success: true });
});

// Update funding contract address after blockchain deployment (OWNER ONLY)
fundings.put("/:id/contract", requireAuth, async (c) => {
  const id = c.req.param("id");
  const user = c.get("user") as DbUser | null;
  const body = await c.req.json();

  const { contractAddress } = body;

  if (!contractAddress || typeof contractAddress !== "string") {
    return c.json({ error: "contractAddress is required" }, 400);
  }

  // Validate Ethereum address format
  if (!/^0x[a-fA-F0-9]{40}$/.test(contractAddress)) {
    return c.json({ error: "Invalid contract address format" }, 400);
  }

  // Check ownership
  const existing = await query<{
    user_id: string;
    contract_address: string | null;
  }>("SELECT user_id, contract_address FROM fundings WHERE id = $1", [id]);

  if (existing.rows.length === 0) {
    return c.json({ error: "Funding not found" }, 404);
  }

  if (existing.rows[0].user_id !== user!.id) {
    return c.json({ error: "Forbidden" }, 403);
  }

  // Check if already has contract
  if (existing.rows[0].contract_address) {
    return c.json({ error: "Contract already deployed for this funding" }, 400);
  }

  // Update contract address
  const result = await query<DbFunding>(
    `UPDATE fundings SET contract_address = $1, updated_at = NOW() 
     WHERE id = $2 RETURNING *`,
    [contractAddress, id],
  );

  console.log(`[Funding] Contract deployed for ${id}: ${contractAddress}`);

  return c.json({
    funding: transformFunding(result.rows[0]),
  });
});

export default fundings;
