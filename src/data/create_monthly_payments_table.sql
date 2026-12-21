-- ==============================================================================
-- SQL Migration: Create 'monthly_payments' Table in Supabase
-- Stores monthly payment records separately from regular 'donations'.
-- Supports BOTH primary member and secondary (female family) member payments.
-- Covers BOTH 'public' and 'dev' schemas in Supabase.
-- Run this in your Supabase Project -> SQL Editor -> Run
-- ==============================================================================

-- 1. Ensure schemas exist and grant permissions
CREATE SCHEMA IF NOT EXISTS dev;

GRANT USAGE ON SCHEMA public TO postgres, anon, authenticated, service_role;
GRANT USAGE ON SCHEMA dev TO postgres, anon, authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 2. CREATE 'public.monthly_payments' TABLE
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.monthly_payments (
  id TEXT PRIMARY KEY DEFAULT ('mp_' || floor(extract(epoch from now()) * 1000)::text),
  transaction_id TEXT,
  utr_number TEXT,
  receipt_number TEXT,
  user_id TEXT,
  donor_id TEXT,
  donor_name TEXT NOT NULL DEFAULT 'MFCT Member',
  donor_role TEXT DEFAULT 'member',
  donor_avatar TEXT,
  member_type TEXT NOT NULL DEFAULT 'primary' CHECK (member_type IN ('primary', 'secondary')),
  payment_type TEXT NOT NULL DEFAULT 'member_monthly' CHECK (payment_type IN ('member_monthly', 'female_monthly')),
  female_member_id TEXT,
  female_member_name TEXT,
  amount_inr NUMERIC NOT NULL DEFAULT 0,
  billing_month TEXT,
  monthly_breakdown JSONB,
  payment_method TEXT DEFAULT 'UPI',
  payment_screenshot_url TEXT,
  razorpay_subscription_id TEXT,
  razorpay_payment_id TEXT,
  campaign_title TEXT DEFAULT 'Monthly Fee',
  community_name TEXT DEFAULT 'Mohammad Faeem Charitable Trust (MFCT)',
  district TEXT,
  category TEXT DEFAULT 'General',
  status TEXT NOT NULL DEFAULT 'pending_verification',
  rejection_reason TEXT,
  date TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for fast queries
CREATE INDEX IF NOT EXISTS idx_monthly_payments_user_id ON public.monthly_payments(user_id);
CREATE INDEX IF NOT EXISTS idx_monthly_payments_donor_id ON public.monthly_payments(donor_id);
CREATE INDEX IF NOT EXISTS idx_monthly_payments_member_type ON public.monthly_payments(member_type);
CREATE INDEX IF NOT EXISTS idx_monthly_payments_payment_type ON public.monthly_payments(payment_type);
CREATE INDEX IF NOT EXISTS idx_monthly_payments_female_member_id ON public.monthly_payments(female_member_id);
CREATE INDEX IF NOT EXISTS idx_monthly_payments_billing_month ON public.monthly_payments(billing_month);
CREATE INDEX IF NOT EXISTS idx_monthly_payments_utr_number ON public.monthly_payments(utr_number);
CREATE INDEX IF NOT EXISTS idx_monthly_payments_status ON public.monthly_payments(status);
CREATE INDEX IF NOT EXISTS idx_monthly_payments_created_at ON public.monthly_payments(created_at DESC);

-- Disable RLS to match existing repo tables (member_female_family, etc.)
ALTER TABLE public.monthly_payments DISABLE ROW LEVEL SECURITY;
GRANT ALL ON TABLE public.monthly_payments TO postgres, anon, authenticated, service_role;

-- Backfill existing monthly fee records from public.donations (idempotent)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'donations'
  ) THEN
    INSERT INTO public.monthly_payments (
      id,
      transaction_id,
      utr_number,
      receipt_number,
      user_id,
      donor_id,
      donor_name,
      donor_role,
      donor_avatar,
      member_type,
      payment_type,
      female_member_id,
      female_member_name,
      amount_inr,
      billing_month,
      monthly_breakdown,
      payment_method,
      payment_screenshot_url,
      razorpay_subscription_id,
      razorpay_payment_id,
      campaign_title,
      community_name,
      district,
      category,
      status,
      rejection_reason,
      date,
      created_at,
      updated_at
    )
    SELECT
      d.id,
      d.transaction_id,
      d.utr_number,
      d.receipt_number,
      d.donor_id,
      d.donor_id,
      COALESCE(NULLIF(d.donor_name, ''), 'MFCT Member'),
      COALESCE(NULLIF(d.donor_role, ''), 'member'),
      d.donor_avatar,
      CASE
        WHEN d.payment_type = 'female_monthly' THEN 'secondary'
        ELSE 'primary'
      END,
      CASE
        WHEN d.payment_type IN ('member_monthly', 'female_monthly') THEN d.payment_type
        WHEN LOWER(COALESCE(d.campaign_title, '')) LIKE '%female%' THEN 'female_monthly'
        ELSE 'member_monthly'
      END,
      d.female_member_id,
      d.female_member_name,
      COALESCE(d.amount_inr, 0),
      d.billing_month,
      d.monthly_breakdown,
      COALESCE(NULLIF(d.payment_method, ''), 'UPI'),
      d.payment_screenshot_url,
      CASE WHEN d.transaction_id LIKE 'sub_%' THEN d.transaction_id ELSE NULL END,
      CASE WHEN d.utr_number LIKE 'pay_%' THEN d.utr_number ELSE NULL END,
      COALESCE(NULLIF(d.campaign_title, ''), 'Monthly Fee'),
      COALESCE(NULLIF(d.community_name, ''), 'Mohammad Faeem Charitable Trust (MFCT)'),
      d.district,
      COALESCE(NULLIF(d.category, ''), 'General'),
      COALESCE(NULLIF(d.status, ''), 'verified'),
      d.rejection_reason,
      d.date,
      COALESCE(d.created_at, NOW()),
      NOW()
    FROM public.donations d
    WHERE
      d.payment_type IN ('member_monthly', 'female_monthly')
      OR LOWER(COALESCE(d.campaign_title, '')) LIKE 'monthly fee%'
    ON CONFLICT (id) DO NOTHING;
  END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 3. DEV SCHEMA MIRROR (if dev schema exists)
-- ------------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'dev') THEN
    CREATE TABLE IF NOT EXISTS dev.monthly_payments (
      id TEXT PRIMARY KEY DEFAULT ('mp_' || floor(extract(epoch from now()) * 1000)::text),
      transaction_id TEXT,
      utr_number TEXT,
      receipt_number TEXT,
      user_id TEXT,
      donor_id TEXT,
      donor_name TEXT NOT NULL DEFAULT 'MFCT Member',
      donor_role TEXT DEFAULT 'member',
      donor_avatar TEXT,
      member_type TEXT NOT NULL DEFAULT 'primary' CHECK (member_type IN ('primary', 'secondary', 'combined')),
      payment_type TEXT NOT NULL DEFAULT 'member_monthly' CHECK (payment_type IN ('member_monthly', 'female_monthly', 'combined_monthly')),
      female_member_id TEXT,
      female_member_name TEXT,
      amount_inr NUMERIC NOT NULL DEFAULT 0,
      billing_month TEXT,
      monthly_breakdown JSONB,
      payment_method TEXT DEFAULT 'UPI',
      payment_screenshot_url TEXT,
      razorpay_subscription_id TEXT,
      razorpay_payment_id TEXT,
      campaign_title TEXT DEFAULT 'Monthly Fee',
      community_name TEXT DEFAULT 'Mohammad Faeem Charitable Trust (MFCT)',
      district TEXT,
      category TEXT DEFAULT 'General',
      status TEXT NOT NULL DEFAULT 'pending_verification',
      rejection_reason TEXT,
      date TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_dev_monthly_payments_user_id ON dev.monthly_payments(user_id);
    CREATE INDEX IF NOT EXISTS idx_dev_monthly_payments_donor_id ON dev.monthly_payments(donor_id);
    CREATE INDEX IF NOT EXISTS idx_dev_monthly_payments_member_type ON dev.monthly_payments(member_type);
    CREATE INDEX IF NOT EXISTS idx_dev_monthly_payments_payment_type ON dev.monthly_payments(payment_type);
    CREATE INDEX IF NOT EXISTS idx_dev_monthly_payments_female_member_id ON dev.monthly_payments(female_member_id);
    CREATE INDEX IF NOT EXISTS idx_dev_monthly_payments_billing_month ON dev.monthly_payments(billing_month);
    CREATE INDEX IF NOT EXISTS idx_dev_monthly_payments_utr_number ON dev.monthly_payments(utr_number);
    CREATE INDEX IF NOT EXISTS idx_dev_monthly_payments_status ON dev.monthly_payments(status);
    CREATE INDEX IF NOT EXISTS idx_dev_monthly_payments_created_at ON dev.monthly_payments(created_at DESC);

    ALTER TABLE dev.monthly_payments DISABLE ROW LEVEL SECURITY;
    GRANT ALL ON TABLE dev.monthly_payments TO postgres, anon, authenticated, service_role;

    IF EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_schema = 'dev' AND table_name = 'donations'
    ) THEN
      INSERT INTO dev.monthly_payments (
        id,
        transaction_id,
        utr_number,
        receipt_number,
        user_id,
        donor_id,
        donor_name,
        donor_role,
        donor_avatar,
        member_type,
        payment_type,
        female_member_id,
        female_member_name,
        amount_inr,
        billing_month,
        monthly_breakdown,
        payment_method,
        payment_screenshot_url,
        razorpay_subscription_id,
        razorpay_payment_id,
        campaign_title,
        community_name,
        district,
        category,
        status,
        rejection_reason,
        date,
        created_at,
        updated_at
      )
      SELECT
        d.id,
        d.transaction_id,
        d.utr_number,
        d.receipt_number,
        d.donor_id,
        d.donor_id,
        COALESCE(NULLIF(d.donor_name, ''), 'MFCT Member'),
        COALESCE(NULLIF(d.donor_role, ''), 'member'),
        d.donor_avatar,
        CASE
          WHEN d.payment_type = 'female_monthly' THEN 'secondary'
          WHEN d.payment_type = 'combined_monthly' THEN 'combined'
          ELSE 'primary'
        END,
        CASE
          WHEN d.payment_type IN ('member_monthly', 'female_monthly', 'combined_monthly') THEN d.payment_type
          WHEN LOWER(COALESCE(d.campaign_title, '')) LIKE '%female%' THEN 'female_monthly'
          ELSE 'member_monthly'
        END,
        d.female_member_id,
        d.female_member_name,
        COALESCE(d.amount_inr, 0),
        d.billing_month,
        d.monthly_breakdown,
        COALESCE(NULLIF(d.payment_method, ''), 'UPI'),
        d.payment_screenshot_url,
        CASE WHEN d.transaction_id LIKE 'sub_%' THEN d.transaction_id ELSE NULL END,
        CASE WHEN d.utr_number LIKE 'pay_%' THEN d.utr_number ELSE NULL END,
        COALESCE(NULLIF(d.campaign_title, ''), 'Monthly Fee'),
        COALESCE(NULLIF(d.community_name, ''), 'Mohammad Faeem Charitable Trust (MFCT)'),
        d.district,
        COALESCE(NULLIF(d.category, ''), 'General'),
        COALESCE(NULLIF(d.status, ''), 'verified'),
        d.rejection_reason,
        d.date,
        COALESCE(d.created_at, NOW()),
        NOW()
      FROM dev.donations d
      WHERE
        d.payment_type IN ('member_monthly', 'female_monthly')
        OR LOWER(COALESCE(d.campaign_title, '')) LIKE 'monthly fee%'
      ON CONFLICT (id) DO NOTHING;
    END IF;
  END IF;
END $$;
