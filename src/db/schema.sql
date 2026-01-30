-- ChainFund Database Schema
-- Run this file to set up the PostgreSQL database

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- =====================================================
-- USERS TABLE
-- Synced from Privy authentication
-- =====================================================
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    privy_id VARCHAR(255) UNIQUE NOT NULL,
    email VARCHAR(255),
    wallet_address VARCHAR(42),
    name VARCHAR(255),
    avatar_url TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_privy_id ON users(privy_id);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_wallet ON users(wallet_address);

-- =====================================================
-- FUNDINGS TABLE
-- Projects created by users for crowdfunding
-- =====================================================
CREATE TABLE IF NOT EXISTS fundings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    industry VARCHAR(50),
    location VARCHAR(100),
    risk_level VARCHAR(20) DEFAULT 'MEDIUM',
    funding_target DECIMAL(18, 2) NOT NULL,
    current_funding DECIMAL(18, 2) DEFAULT 0,
    minimum_investment DECIMAL(18, 2) DEFAULT 100000,
    roi_percentage DECIMAL(5, 2),
    duration_months INTEGER,
    start_date DATE,
    end_date DATE,
    remaining_days INTEGER DEFAULT 0,
    image_url TEXT,
    is_active BOOLEAN DEFAULT true,
    is_funded BOOLEAN DEFAULT false,
    -- Blockchain integration
    contract_address VARCHAR(42),
    monthly_revenue DECIMAL(18, 2),
    monthly_expenses DECIMAL(18, 2),
    net_profit DECIMAL(18, 2),
    profit_margin DECIMAL(5, 2),
    business_age INTEGER,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_fundings_user_id ON fundings(user_id);
CREATE INDEX IF NOT EXISTS idx_fundings_is_active ON fundings(is_active);
CREATE INDEX IF NOT EXISTS idx_fundings_industry ON fundings(industry);

-- =====================================================
-- FUNDING_UPDATES TABLE
-- Updates/news for funding projects
-- =====================================================
CREATE TABLE IF NOT EXISTS funding_updates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    funding_id UUID REFERENCES fundings(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    content TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_funding_updates_funding_id ON funding_updates(funding_id);

-- =====================================================
-- INVESTMENTS TABLE
-- User investments in funding projects
-- =====================================================
CREATE TABLE IF NOT EXISTS investments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    funding_id UUID REFERENCES fundings(id) ON DELETE CASCADE,
    amount DECIMAL(18, 2) NOT NULL,
    status VARCHAR(30) DEFAULT 'LOCKED',
    expected_return DECIMAL(18, 2),
    actual_return DECIMAL(18, 2),
    invested_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    completed_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX IF NOT EXISTS idx_investments_user_id ON investments(user_id);
CREATE INDEX IF NOT EXISTS idx_investments_funding_id ON investments(funding_id);
CREATE INDEX IF NOT EXISTS idx_investments_status ON investments(status);

-- =====================================================
-- TRANSACTIONS TABLE
-- Transaction history for users
-- =====================================================
CREATE TABLE IF NOT EXISTS transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    type VARCHAR(30) NOT NULL,
    amount DECIMAL(18, 2) NOT NULL,
    status VARCHAR(20) DEFAULT 'PENDING',
    tx_hash VARCHAR(66),
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_transactions_user_id ON transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_transactions_type ON transactions(type);
CREATE INDEX IF NOT EXISTS idx_transactions_status ON transactions(status);

-- =====================================================
-- TRIGGER: Update updated_at timestamp
-- =====================================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Drop existing triggers first (idempotent)
DROP TRIGGER IF EXISTS update_users_updated_at ON users;
DROP TRIGGER IF EXISTS update_fundings_updated_at ON fundings;

CREATE TRIGGER update_users_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_fundings_updated_at
    BEFORE UPDATE ON fundings
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

