-- ==============================================================================
-- SQL Migration: Razorpay AutoPay Subscriptions (Primary ₹100/mo & Female ₹50/mo)
-- Covers BOTH 'public' and 'dev' schemas in Supabase.
-- Run this in your Supabase Project -> SQL Editor -> Run
-- ==============================================================================

-- 1. USERS TABLE: Primary Member AutoPay tracking columns
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS razorpay_subscription_id TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS razorpay_plan_id TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS autopay_status TEXT DEFAULT 'inactive';
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS autopay_next_charge_at TEXT;

CREATE INDEX IF NOT EXISTS idx_users_razorpay_sub_id ON public.users(razorpay_subscription_id);

-- 2. MEMBER_FEMALE_FAMILY TABLE: Female Member AutoPay tracking columns
ALTER TABLE public.member_female_family ADD COLUMN IF NOT EXISTS razorpay_subscription_id TEXT;
ALTER TABLE public.member_female_family ADD COLUMN IF NOT EXISTS razorpay_plan_id TEXT;
ALTER TABLE public.member_female_family ADD COLUMN IF NOT EXISTS autopay_status TEXT DEFAULT 'inactive';
ALTER TABLE public.member_female_family ADD COLUMN IF NOT EXISTS autopay_next_charge_at TEXT;

CREATE INDEX IF NOT EXISTS idx_female_members_razorpay_sub_id ON public.member_female_family(razorpay_subscription_id);

-- 3. RAZORPAY_SUBSCRIPTIONS TABLE: Central audit log & webhook lookup
CREATE TABLE IF NOT EXISTS public.razorpay_subscriptions (
  id TEXT PRIMARY KEY,
  plan_id TEXT NOT NULL,
  target_type TEXT NOT NULL CHECK (target_type IN ('primary', 'female')),
  user_id TEXT NOT NULL,
  female_member_id TEXT,
  status TEXT NOT NULL DEFAULT 'created',
  amount_inr NUMERIC NOT NULL DEFAULT 100,
  payment_method TEXT,
  next_charge_at TEXT,
  short_url TEXT,
  last_payment_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rzp_subs_user_id ON public.razorpay_subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_rzp_subs_female_id ON public.razorpay_subscriptions(female_member_id);
CREATE INDEX IF NOT EXISTS idx_rzp_subs_status ON public.razorpay_subscriptions(status);

-- 4. DEV SCHEMA MIRROR (if dev schema exists)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'dev') THEN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'dev' AND table_name = 'users') THEN
      ALTER TABLE dev.users ADD COLUMN IF NOT EXISTS razorpay_subscription_id TEXT;
      ALTER TABLE dev.users ADD COLUMN IF NOT EXISTS razorpay_plan_id TEXT;
      ALTER TABLE dev.users ADD COLUMN IF NOT EXISTS autopay_status TEXT DEFAULT 'inactive';
      ALTER TABLE dev.users ADD COLUMN IF NOT EXISTS autopay_next_charge_at TEXT;
      CREATE INDEX IF NOT EXISTS idx_dev_users_razorpay_sub_id ON dev.users(razorpay_subscription_id);
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'dev' AND table_name = 'member_female_family') THEN
      ALTER TABLE dev.member_female_family ADD COLUMN IF NOT EXISTS razorpay_subscription_id TEXT;
      ALTER TABLE dev.member_female_family ADD COLUMN IF NOT EXISTS razorpay_plan_id TEXT;
      ALTER TABLE dev.member_female_family ADD COLUMN IF NOT EXISTS autopay_status TEXT DEFAULT 'inactive';
      ALTER TABLE dev.member_female_family ADD COLUMN IF NOT EXISTS autopay_next_charge_at TEXT;
      CREATE INDEX IF NOT EXISTS idx_dev_female_members_razorpay_sub_id ON dev.member_female_family(razorpay_subscription_id);
    END IF;

    CREATE TABLE IF NOT EXISTS dev.razorpay_subscriptions (
      id TEXT PRIMARY KEY,
      plan_id TEXT NOT NULL,
      target_type TEXT NOT NULL CHECK (target_type IN ('primary', 'female')),
      user_id TEXT NOT NULL,
      female_member_id TEXT,
      status TEXT NOT NULL DEFAULT 'created',
      amount_inr NUMERIC NOT NULL DEFAULT 100,
      payment_method TEXT,
      next_charge_at TEXT,
      short_url TEXT,
      last_payment_id TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_dev_rzp_subs_user_id ON dev.razorpay_subscriptions(user_id);
    CREATE INDEX IF NOT EXISTS idx_dev_rzp_subs_female_id ON dev.razorpay_subscriptions(female_member_id);
    CREATE INDEX IF NOT EXISTS idx_dev_rzp_subs_status ON dev.razorpay_subscriptions(status);
  END IF;
END $$;

