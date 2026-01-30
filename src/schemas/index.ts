import { z } from "zod";

// =====================================================
// USER SCHEMAS
// =====================================================
export const UserSchema = z.object({
  id: z.string().uuid().optional(),
  privyId: z.string(),
  email: z.string().email().nullable().optional(),
  walletAddress: z
    .string()
    .regex(/^0x[a-fA-F0-9]{40}$/)
    .nullable()
    .optional(),
  name: z.string().max(255).nullable().optional(),
  avatarUrl: z.string().url().nullable().optional(),
});

export const CreateUserSchema = UserSchema.pick({
  privyId: true,
  email: true,
  walletAddress: true,
  name: true,
});

export const UpdateUserSchema = z.object({
  name: z.string().max(255).optional(),
  avatarUrl: z.string().url().optional(),
});

// =====================================================
// FUNDING SCHEMAS
// =====================================================
export const RiskLevelEnum = z.enum(["LOW", "MEDIUM", "HIGH"]);

export const IndustryEnum = z.enum([
  "F&B",
  "Retail",
  "Agriculture",
  "Technology",
  "Manufacturing",
  "Services",
  "Healthcare",
  "Education",
]);

export const FundingSchema = z.object({
  id: z.string().uuid().optional(),
  userId: z.string().uuid().optional(),
  name: z.string().min(1).max(255),
  description: z.string().optional(),
  industry: IndustryEnum.optional(),
  location: z.string().max(100).optional(),
  riskLevel: RiskLevelEnum.default("MEDIUM"),
  fundingTarget: z.number().positive(),
  currentFunding: z.number().min(0).default(0),
  minimumInvestment: z.number().positive().default(100000),
  roiPercentage: z.number().min(0).max(100).optional(),
  durationMonths: z.number().int().positive().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  remainingDays: z.number().int().min(0).default(0),
  imageUrl: z.string().url().optional(),
  isActive: z.boolean().default(true),
  isFunded: z.boolean().default(false),
  monthlyRevenue: z.number().optional(),
  monthlyExpenses: z.number().optional(),
  netProfit: z.number().optional(),
  profitMargin: z.number().optional(),
  businessAge: z.number().int().optional(),
});

export const CreateFundingSchema = FundingSchema.omit({
  id: true,
  userId: true,
  currentFunding: true,
  isFunded: true,
});

export const UpdateFundingSchema = CreateFundingSchema.partial();

// =====================================================
// INVESTMENT SCHEMAS
// =====================================================
export const InvestmentStatusEnum = z.enum([
  "LOCKED",
  "RUNNING",
  "PROFIT_GENERATING",
  "COMPLETED",
  "FAILED",
]);

export const InvestmentSchema = z.object({
  id: z.string().uuid().optional(),
  userId: z.string().uuid().optional(),
  fundingId: z.string().uuid(),
  amount: z.number().positive(),
  status: InvestmentStatusEnum.default("LOCKED"),
  expectedReturn: z.number().optional(),
  actualReturn: z.number().optional(),
  investedAt: z.string().optional(),
  completedAt: z.string().nullable().optional(),
});

export const CreateInvestmentSchema = z.object({
  fundingId: z.string().uuid(),
  amount: z.number().positive(),
  txHash: z
    .string()
    .regex(/^0x[a-fA-F0-9]{64}$/)
    .optional(), // blockchain tx hash
});

// =====================================================
// TRANSACTION SCHEMAS
// =====================================================
export const TransactionTypeEnum = z.enum([
  "DEPOSIT",
  "WITHDRAWAL",
  "INVESTMENT",
  "PROFIT",
  "REFUND",
]);

export const TransactionStatusEnum = z.enum(["PENDING", "COMPLETED", "FAILED"]);

export const TransactionSchema = z.object({
  id: z.string().uuid().optional(),
  userId: z.string().uuid().optional(),
  type: TransactionTypeEnum,
  amount: z.number().positive(),
  status: TransactionStatusEnum.default("PENDING"),
  txHash: z.string().max(66).optional(),
  description: z.string().optional(),
  createdAt: z.string().optional(),
});

export const CreateTransactionSchema = TransactionSchema.omit({
  id: true,
  userId: true,
  createdAt: true,
});

// =====================================================
// QUERY PARAMS SCHEMAS
// =====================================================
export const PaginationSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(10),
});

export const FundingQuerySchema = PaginationSchema.extend({
  industry: IndustryEnum.optional(),
  riskLevel: RiskLevelEnum.optional(),
  isActive: z.coerce.boolean().optional(),
  isFunded: z.coerce.boolean().optional(),
  search: z.string().optional(),
});

// =====================================================
// TYPES
// =====================================================
export type User = z.infer<typeof UserSchema>;
export type CreateUser = z.infer<typeof CreateUserSchema>;
export type UpdateUser = z.infer<typeof UpdateUserSchema>;

export type Funding = z.infer<typeof FundingSchema>;
export type CreateFunding = z.infer<typeof CreateFundingSchema>;
export type UpdateFunding = z.infer<typeof UpdateFundingSchema>;

export type Investment = z.infer<typeof InvestmentSchema>;
export type CreateInvestment = z.infer<typeof CreateInvestmentSchema>;

export type Transaction = z.infer<typeof TransactionSchema>;
export type CreateTransaction = z.infer<typeof CreateTransactionSchema>;

export type Pagination = z.infer<typeof PaginationSchema>;
export type FundingQuery = z.infer<typeof FundingQuerySchema>;
