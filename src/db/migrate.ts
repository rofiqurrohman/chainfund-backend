import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import pg from 'pg';
import dotenv from 'dotenv';
import { databaseConfig } from './index.js';

// Load environment variables
dotenv.config();

const { Pool } = pg;

// Get current directory
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Database connection config
// const getDbConfig = () => ({
//     host: process.env.DATABASE_HOST || 'localhost',
//     port: parseInt(process.env.DATABASE_PORT || '5432'),
//     database: process.env.DATABASE_NAME || 'chainfund',
//     user: process.env.DATABASE_USER || 'postgres',
//     password: process.env.DATABASE_PASSWORD || 'password',
// });

// Create database if not exists
async function createDatabase() {
    // const config = getDbConfig();
    const dbName = databaseConfig.database;

    // Connect to postgres default database
    const pool = new Pool({
        ...databaseConfig,
        database: 'postgres',
    });

    try {
        // Check if database exists
        const result = await pool.query(
            `SELECT 1 FROM pg_database WHERE datname = $1`,
            [dbName]
        );

        if (result.rows.length === 0) {
            console.log(`📦 Creating database "${dbName}"...`);
            await pool.query(`CREATE DATABASE "${dbName}"`);
            console.log(`✅ Database "${dbName}" created successfully!`);
        } else {
            console.log(`📦 Database "${dbName}" already exists.`);
        }
    } finally {
        await pool.end();
    }
}

// Run schema migration
async function runMigration() {
    // const config = getDbConfig();
    const pool = new Pool(databaseConfig);

    try {
        console.log('🔄 Running database migration...');

        // Read schema.sql
        const schemaPath = join(__dirname, 'schema.sql');
        const schema = readFileSync(schemaPath, 'utf-8');

        // Execute schema
        await pool.query(schema);

        console.log('✅ Migration completed successfully!');
    } catch (error) {
        console.error('❌ Migration failed:', error);
        throw error;
    } finally {
        await pool.end();
    }
}

// Main migration function
async function migrate() {
    console.log(`
╔═══════════════════════════════════════╗
║     ChainFund Database Migration      ║
╚═══════════════════════════════════════╝
`);

    try {
        // await createDatabase();
        await runMigration();
        console.log('\n🎉 All migrations completed!\n');
    } catch (error) {
        console.error('\n💥 Migration failed!\n');
        process.exit(1);
    }
}

// Run migration
migrate();
