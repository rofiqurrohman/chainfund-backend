import { Hono } from 'hono';
import { query, DbUser, DbStats } from '../db/index.js';
import { requireAuth } from '../middleware/auth.js';
import { UpdateUserSchema } from '../schemas/index.js';

const users = new Hono();

// Get current user profile
users.get('/me', requireAuth, async (c) => {
    const user = c.get('user') as DbUser | null;

    if (!user) {
        return c.json({ error: 'User not found' }, 404);
    }

    // Get user's portfolio stats
    const statsResult = await query<DbStats>(`
        SELECT 
            COALESCE(SUM(i.amount), 0) as total_invested,
            COALESCE(SUM(i.actual_return), 0) as total_earnings,
            COUNT(CASE WHEN i.status != 'COMPLETED' THEN 1 END) as active_investments,
            COUNT(CASE WHEN i.status = 'COMPLETED' THEN 1 END) as completed_investments
        FROM investments i
        WHERE i.user_id = $1
    `, [user.id]);

    const stats = statsResult.rows[0];

    return c.json({
        user: {
            id: user.id,
            email: user.email,
            walletAddress: user.wallet_address,
            name: user.name,
            avatarUrl: user.avatar_url,
            createdAt: user.created_at,
        },
        stats: {
            totalInvested: parseFloat(stats.total_invested) || 0,
            totalEarnings: parseFloat(stats.total_earnings) || 0,
            activeInvestments: parseInt(stats.active_investments) || 0,
            completedInvestments: parseInt(stats.completed_investments) || 0,
        },
    });
});

// Update current user profile
users.put('/me', requireAuth, async (c) => {
    const user = c.get('user') as DbUser | null;
    const body = await c.req.json();

    const parsed = UpdateUserSchema.safeParse(body);
    if (!parsed.success) {
        return c.json({ error: 'Invalid input', details: parsed.error.errors }, 400);
    }

    const { name, avatarUrl } = parsed.data;

    const result = await query<DbUser>(
        `UPDATE users 
         SET name = COALESCE($1, name),
             avatar_url = COALESCE($2, avatar_url),
             updated_at = NOW()
         WHERE id = $3
         RETURNING *`,
        [name, avatarUrl, user!.id]
    );

    const updatedUser = result.rows[0];

    return c.json({
        user: {
            id: updatedUser.id,
            email: updatedUser.email,
            walletAddress: updatedUser.wallet_address,
            name: updatedUser.name,
            avatarUrl: updatedUser.avatar_url,
        },
    });
});

export default users;
