-- ==============================================================================
-- Migration: Add video_url column to campaigns table (public & dev schemas)
-- Run this in your Supabase Dashboard -> SQL Editor -> New query -> Run
-- ==============================================================================

-- 1. Add video_url column to public.campaigns
ALTER TABLE public.campaigns
  ADD COLUMN IF NOT EXISTS video_url TEXT DEFAULT '';

-- 2. Add video_url column to dev.campaigns (if dev schema and table exist)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'dev' AND table_name = 'campaigns'
  ) THEN
    ALTER TABLE dev.campaigns
      ADD COLUMN IF NOT EXISTS video_url TEXT DEFAULT '';
  END IF;
END $$;

-- 3. Reload PostgREST schema cache so API routes immediately see the new column
NOTIFY pgrst, 'reload schema';
