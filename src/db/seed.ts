import pg from 'pg';
import dotenv from 'dotenv';
import { databaseConfig } from './index.js';

// Load environment variables
dotenv.config();

const { Pool } = pg;

// Sample data for seeding
const sampleFundings = [
    {
        name: 'Warung Kopi Nusantara',
        description: 'Ekspansi jaringan kedai kopi premium dengan fokus pada biji kopi lokal Nusantara. Target membuka 5 cabang baru di area Jabodetabek dalam 12 bulan.',
        industry: 'F&B',
        location: 'Jakarta',
        risk_level: 'LOW',
        funding_target: 500000000,
        current_funding: 385000000,
        minimum_investment: 1000000,
        roi_percentage: 15,
        duration_months: 12,
        start_date: '2026-01-15',
        end_date: '2026-02-15',
        remaining_days: 35,
        image_url: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=800',
        is_active: true,
        monthly_revenue: 150000000,
        monthly_expenses: 95000000,
        net_profit: 55000000,
        profit_margin: 36.7,
        business_age: 24,
    },
    {
        name: 'TaniMaju Agritech',
        description: 'Platform teknologi pertanian yang menghubungkan petani langsung dengan pembeli. Fokus pada hidroponik dan smart farming untuk hasil optimal.',
        industry: 'Agriculture',
        location: 'Bandung',
        risk_level: 'MEDIUM',
        funding_target: 750000000,
        current_funding: 750000000,
        minimum_investment: 2000000,
        roi_percentage: 18,
        duration_months: 18,
        start_date: '2025-11-01',
        end_date: '2025-12-01',
        remaining_days: 0,
        image_url: 'https://images.unsplash.com/photo-1530836369250-ef72a3f5cda8?w=800',
        is_active: true,
        is_funded: true,
        monthly_revenue: 200000000,
        monthly_expenses: 140000000,
        net_profit: 60000000,
        profit_margin: 30,
        business_age: 18,
    },
    {
        name: 'Batik Digital Indonesia',
        description: 'E-commerce batik dengan AR try-on feature. Memberdayakan pengrajin batik tradisional dengan akses pasar digital nasional dan internasional.',
        industry: 'Retail',
        location: 'Yogyakarta',
        risk_level: 'MEDIUM',
        funding_target: 300000000,
        current_funding: 180000000,
        minimum_investment: 500000,
        roi_percentage: 20,
        duration_months: 12,
        start_date: '2026-01-20',
        end_date: '2026-02-20',
        remaining_days: 40,
        image_url: 'https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=800',
        is_active: true,
        monthly_revenue: 80000000,
        monthly_expenses: 55000000,
        net_profit: 25000000,
        profit_margin: 31.3,
        business_age: 12,
    },
    {
        name: 'EduKids Learning Center',
        description: 'Franchise bimbingan belajar dengan metode interaktif dan teknologi gamifikasi. Ekspansi ke 10 lokasi baru di Jawa Timur.',
        industry: 'Education',
        location: 'Surabaya',
        risk_level: 'LOW',
        funding_target: 400000000,
        current_funding: 320000000,
        minimum_investment: 1000000,
        roi_percentage: 14,
        duration_months: 24,
        start_date: '2026-02-01',
        end_date: '2026-03-01',
        remaining_days: 50,
        image_url: 'https://images.unsplash.com/photo-1503676260728-1c00da094a0b?w=800',
        is_active: true,
        monthly_revenue: 120000000,
        monthly_expenses: 85000000,
        net_profit: 35000000,
        profit_margin: 29.2,
        business_age: 36,
    },
    {
        name: 'HealthTech Clinic',
        description: 'Klinik kesehatan digital dengan telemedicine dan home care service. Integrasi AI untuk diagnosis awal dan manajemen kesehatan preventif.',
        industry: 'Healthcare',
        location: 'Jakarta',
        risk_level: 'HIGH',
        funding_target: 1000000000,
        current_funding: 450000000,
        minimum_investment: 5000000,
        roi_percentage: 25,
        duration_months: 24,
        start_date: '2026-01-10',
        end_date: '2026-02-28',
        remaining_days: 48,
        image_url: 'https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?w=800',
        is_active: true,
        monthly_revenue: 350000000,
        monthly_expenses: 250000000,
        net_profit: 100000000,
        profit_margin: 28.6,
        business_age: 8,
    },
    {
        name: 'CloudKitchen Nusantara',
        description: 'Ghost kitchen dengan 15+ brand makanan Indonesia modern. Fokus pada delivery dan ekspansi ke 50 titik di seluruh Indonesia.',
        industry: 'F&B',
        location: 'Jakarta',
        risk_level: 'MEDIUM',
        funding_target: 600000000,
        current_funding: 600000000,
        minimum_investment: 1500000,
        roi_percentage: 22,
        duration_months: 15,
        start_date: '2025-10-01',
        end_date: '2025-11-01',
        remaining_days: 0,
        image_url: 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=800',
        is_active: true,
        is_funded: true,
        monthly_revenue: 280000000,
        monthly_expenses: 195000000,
        net_profit: 85000000,
        profit_margin: 30.4,
        business_age: 14,
    },
];

// Seed fundings
async function seedFundings(pool: pg.Pool) {
    console.log('🌱 Seeding fundings...');

    for (const funding of sampleFundings) {
        await pool.query(
            `INSERT INTO fundings (
                name, description, industry, location, risk_level,
                funding_target, current_funding, minimum_investment,
                roi_percentage, duration_months, start_date, end_date,
                remaining_days, image_url, is_active, is_funded,
                monthly_revenue, monthly_expenses, net_profit,
                profit_margin, business_age
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21)
            ON CONFLICT DO NOTHING`,
            [
                funding.name,
                funding.description,
                funding.industry,
                funding.location,
                funding.risk_level,
                funding.funding_target,
                funding.current_funding,
                funding.minimum_investment,
                funding.roi_percentage,
                funding.duration_months,
                funding.start_date,
                funding.end_date,
                funding.remaining_days,
                funding.image_url,
                funding.is_active,
                funding.is_funded || false,
                funding.monthly_revenue,
                funding.monthly_expenses,
                funding.net_profit,
                funding.profit_margin,
                funding.business_age,
            ]
        );
        console.log(`  ✓ ${funding.name}`);
    }
}

// Main seed function
async function seed() {
    console.log(`
╔═══════════════════════════════════════╗
║     ChainFund Database Seeding        ║
╚═══════════════════════════════════════╝
`);

    const pool = new Pool(databaseConfig);

    try {
        // Check if data already exists
        const existing = await pool.query('SELECT COUNT(*) FROM fundings');
        const count = parseInt(existing.rows[0].count);

        if (count > 0) {
            console.log(`⚠️  Database already has ${count} fundings. Skipping seed.`);
            console.log('   Use --force to seed anyway.\n');

            if (!process.argv.includes('--force')) {
                await pool.end();
                return;
            }
            console.log('   --force detected, proceeding with seed...\n');
        }

        await seedFundings(pool);

        console.log('\n✅ Seeding completed successfully!\n');
    } catch (error) {
        console.error('\n❌ Seeding failed:', error);
        process.exit(1);
    } finally {
        await pool.end();
    }
}

// Run seeding
seed();
