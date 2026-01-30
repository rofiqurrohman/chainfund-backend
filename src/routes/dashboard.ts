import { Hono } from 'hono';
import { query, DbStats } from '../db/index.js';
import { requireAuth } from '../middleware/auth.js';
import type { DbUser } from '../db/index.js';

const dashboard = new Hono();

// Get user portfolio stats (AUTHENTICATED)
dashboard.get('/stats', requireAuth, async (c) => {
    const user = c.get('user') as DbUser | null;

    // Get investment stats
    const statsResult = await query<DbStats>(`
        SELECT 
            COALESCE(SUM(amount), 0) as total_invested,
            COALESCE(SUM(actual_return), 0) as total_earnings,
            COALESCE(SUM(expected_return), 0) as total_expected,
            COUNT(*) as total_investments,
            COUNT(CASE WHEN status NOT IN ('COMPLETED', 'FAILED') THEN 1 END) as active_investments,
            COUNT(CASE WHEN status = 'COMPLETED' THEN 1 END) as completed_investments
        FROM investments
        WHERE user_id = $1
    `, [user!.id]);

    const stats = statsResult.rows[0];

    const totalInvested = parseFloat(stats.total_invested) || 0;
    const totalEarnings = parseFloat(stats.total_earnings) || 0;
    const totalExpected = parseFloat(stats.total_expected || '0') || 0;
    const activeInvestments = parseInt(stats.active_investments) || 0;
    const completedInvestments = parseInt(stats.completed_investments) || 0;

    // Calculate average ROI
    const averageROI = totalInvested > 0
        ? ((totalExpected - totalInvested) / totalInvested) * 100
        : 0;

    // Get total value (invested + earnings)
    const totalValue = totalInvested + totalEarnings;

    return c.json({
        stats: {
            totalValue,
            totalInvested,
            totalEarnings,
            activeInvestments,
            completedInvestments,
            averageROI: Math.round(averageROI * 100) / 100,
        },
    });
});

// Get earnings chart data (AUTHENTICATED)
dashboard.get('/earnings', requireAuth, async (c) => {
    const user = c.get('user') as DbUser | null;

    // Get monthly earnings for last 6 months
    const result = await query<DbStats>(`
        WITH months AS (
            SELECT generate_series(
                date_trunc('month', NOW() - interval '5 months'),
                date_trunc('month', NOW()),
                interval '1 month'
            ) as month
        )
        SELECT 
            TO_CHAR(m.month, 'Mon') as month,
            COALESCE(SUM(i.actual_return), 0) as earnings,
            COALESCE(SUM(i.amount), 0) as invested
        FROM months m
        LEFT JOIN investments i ON 
            date_trunc('month', i.invested_at) <= m.month
            AND (i.completed_at IS NULL OR date_trunc('month', i.completed_at) > m.month)
            AND i.user_id = $1
        GROUP BY m.month
        ORDER BY m.month ASC
    `, [user!.id]);

    return c.json({
        earnings: result.rows.map((row) => ({
            month: row.month,
            earnings: parseFloat(row.earnings || '0') || 0,
            invested: parseFloat(row.invested || '0') || 0,
        })),
    });
});

// Get transaction history (AUTHENTICATED)
dashboard.get('/transactions', requireAuth, async (c) => {
    const user = c.get('user') as DbUser | null;
    const limit = parseInt(c.req.query('limit') || '20');
    const offset = parseInt(c.req.query('offset') || '0');

    interface DbTransactionRow {
        id: string;
        type: string;
        amount: string;
        status: string;
        tx_hash: string | null;
        description: string | null;
        created_at: string;
    }

    const result = await query<DbTransactionRow>(`
        SELECT * FROM transactions
        WHERE user_id = $1
        ORDER BY created_at DESC
        LIMIT $2 OFFSET $3
    `, [user!.id, limit, offset]);

    const countResult = await query<{ count: string }>(
        'SELECT COUNT(*) FROM transactions WHERE user_id = $1',
        [user!.id]
    );

    return c.json({
        transactions: result.rows.map((row) => ({
            id: row.id,
            type: row.type,
            amount: parseFloat(row.amount) || 0,
            status: row.status,
            txHash: row.tx_hash,
            description: row.description,
            timestamp: row.created_at,
        })),
        total: parseInt(countResult.rows[0].count),
    });
});

// Get wallet stats (AUTHENTICATED)
dashboard.get('/wallet', requireAuth, async (c) => {
    const user = c.get('user') as DbUser | null;

    // Get transaction summaries
    const result = await query<DbStats>(`
        SELECT 
            COALESCE(SUM(CASE WHEN type = 'DEPOSIT' AND status = 'COMPLETED' THEN amount ELSE 0 END), 0) as total_deposited,
            COALESCE(SUM(CASE WHEN type = 'WITHDRAWAL' AND status = 'COMPLETED' THEN amount ELSE 0 END), 0) as total_withdrawn,
            COALESCE(SUM(CASE WHEN type = 'INVESTMENT' AND status = 'COMPLETED' THEN amount ELSE 0 END), 0) as total_invested,
            COALESCE(SUM(CASE WHEN type = 'PROFIT' AND status = 'COMPLETED' THEN amount ELSE 0 END), 0) as total_profit,
            COUNT(CASE WHEN status = 'PENDING' THEN 1 END) as pending_transactions
        FROM transactions
        WHERE user_id = $1
    `, [user!.id]);

    const stats = result.rows[0];

    const totalDeposited = parseFloat(stats.total_deposited || '0') || 0;
    const totalWithdrawn = parseFloat(stats.total_withdrawn || '0') || 0;
    const totalInvested = parseFloat(stats.total_invested) || 0;
    const totalProfit = parseFloat(stats.total_profit || '0') || 0;
    const pendingTransactions = parseInt(stats.pending_transactions || '0') || 0;

    // Calculate current balance
    const balance = totalDeposited - totalWithdrawn - totalInvested + totalProfit;

    return c.json({
        wallet: {
            balance,
            totalDeposited,
            totalWithdrawn,
            pendingTransactions,
        },
    });
});

export default dashboard;
