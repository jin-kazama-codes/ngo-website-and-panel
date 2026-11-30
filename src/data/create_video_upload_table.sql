-- ==============================================================================
-- SQL to Create 'video_upload' / 'video_uploads' Table in Supabase (PostgreSQL)
-- Run this script in your Supabase Dashboard -> SQL Editor -> Run
-- ==============================================================================

-- 1. Ensure API roles have permissions on public & dev schemas
GRANT USAGE ON SCHEMA public TO postgres, anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO postgres, anon, authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO postgres, anon, authenticated, service_role;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'dev') THEN
    GRANT USAGE ON SCHEMA dev TO postgres, anon, authenticated, service_role;
    GRANT ALL ON ALL TABLES IN SCHEMA dev TO postgres, anon, authenticated, service_role;
    GRANT ALL ON ALL SEQUENCES IN SCHEMA dev TO postgres, anon, authenticated, service_role;
  END IF;
END $$;

-- 2. Create 'video_upload' in 'public' schema
CREATE TABLE IF NOT EXISTS public.video_upload (
  id TEXT PRIMARY KEY DEFAULT ('vid-' || floor(extract(epoch from now()) * 1000)::text),
  title TEXT NOT NULL,
  video_url TEXT NOT NULL,
  video_link TEXT,
  public_id TEXT DEFAULT '',
  cloudinary_public_id TEXT DEFAULT '',
  description TEXT DEFAULT '',
  extra_info TEXT DEFAULT '',
  category TEXT DEFAULT 'General',
  thumbnail_url TEXT DEFAULT '',
  duration NUMERIC DEFAULT 0,
  format TEXT DEFAULT 'mp4',
  bytes BIGINT DEFAULT 0,
  uploaded_by TEXT DEFAULT '',
  uploaded_by_name TEXT DEFAULT '',
  uploaded_by_role TEXT DEFAULT '',
  status TEXT DEFAULT 'active',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Ensure all columns exist on public.video_upload
ALTER TABLE public.video_upload ADD COLUMN IF NOT EXISTS video_link TEXT;
ALTER TABLE public.video_upload ADD COLUMN IF NOT EXISTS public_id TEXT DEFAULT '';
ALTER TABLE public.video_upload ADD COLUMN IF NOT EXISTS cloudinary_public_id TEXT DEFAULT '';
ALTER TABLE public.video_upload ADD COLUMN IF NOT EXISTS description TEXT DEFAULT '';
ALTER TABLE public.video_upload ADD COLUMN IF NOT EXISTS extra_info TEXT DEFAULT '';
ALTER TABLE public.video_upload ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'General';
ALTER TABLE public.video_upload ADD COLUMN IF NOT EXISTS thumbnail_url TEXT DEFAULT '';
ALTER TABLE public.video_upload ADD COLUMN IF NOT EXISTS duration NUMERIC DEFAULT 0;
ALTER TABLE public.video_upload ADD COLUMN IF NOT EXISTS format TEXT DEFAULT 'mp4';
ALTER TABLE public.video_upload ADD COLUMN IF NOT EXISTS bytes BIGINT DEFAULT 0;
ALTER TABLE public.video_upload ADD COLUMN IF NOT EXISTS uploaded_by TEXT DEFAULT '';
ALTER TABLE public.video_upload ADD COLUMN IF NOT EXISTS uploaded_by_name TEXT DEFAULT '';
ALTER TABLE public.video_upload ADD COLUMN IF NOT EXISTS uploaded_by_role TEXT DEFAULT '';
ALTER TABLE public.video_upload ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'active';
ALTER TABLE public.video_upload ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- Enable RLS and setup policies for public.video_upload
ALTER TABLE public.video_upload ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read video_upload" ON public.video_upload;
CREATE POLICY "Allow public read video_upload" ON public.video_upload FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow insert video_upload" ON public.video_upload;
CREATE POLICY "Allow insert video_upload" ON public.video_upload FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Allow update video_upload" ON public.video_upload;
CREATE POLICY "Allow update video_upload" ON public.video_upload FOR UPDATE USING (true);

DROP POLICY IF EXISTS "Allow delete video_upload" ON public.video_upload;
CREATE POLICY "Allow delete video_upload" ON public.video_upload FOR DELETE USING (true);

-- Also create 'public.video_uploads' alias table
CREATE TABLE IF NOT EXISTS public.video_uploads (LIKE public.video_upload INCLUDING ALL);
ALTER TABLE public.video_uploads ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow public read video_uploads" ON public.video_uploads;
CREATE POLICY "Allow public read video_uploads" ON public.video_uploads FOR SELECT USING (true);
DROP POLICY IF EXISTS "Allow insert video_uploads" ON public.video_uploads;
CREATE POLICY "Allow insert video_uploads" ON public.video_uploads FOR INSERT WITH CHECK (true);
DROP POLICY IF EXISTS "Allow update video_uploads" ON public.video_uploads;
CREATE POLICY "Allow update video_uploads" ON public.video_uploads FOR UPDATE USING (true);
DROP POLICY IF EXISTS "Allow delete video_uploads" ON public.video_uploads;
CREATE POLICY "Allow delete video_uploads" ON public.video_uploads FOR DELETE USING (true);

-- 3. DEV SCHEMA SETUP (if dev schema exists)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'dev') THEN
    CREATE TABLE IF NOT EXISTS dev.video_upload (LIKE public.video_upload INCLUDING ALL);
    ALTER TABLE dev.video_upload ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "Allow read dev video_upload" ON dev.video_upload;
    CREATE POLICY "Allow read dev video_upload" ON dev.video_upload FOR SELECT USING (true);
    DROP POLICY IF EXISTS "Allow insert dev video_upload" ON dev.video_upload;
    CREATE POLICY "Allow insert dev video_upload" ON dev.video_upload FOR INSERT WITH CHECK (true);
    DROP POLICY IF EXISTS "Allow update dev video_upload" ON dev.video_upload;
    CREATE POLICY "Allow update dev video_upload" ON dev.video_upload FOR UPDATE USING (true);
    DROP POLICY IF EXISTS "Allow delete dev video_upload" ON dev.video_upload;
    CREATE POLICY "Allow delete dev video_upload" ON dev.video_upload FOR DELETE USING (true);

    CREATE TABLE IF NOT EXISTS dev.video_uploads (LIKE public.video_upload INCLUDING ALL);
    ALTER TABLE dev.video_uploads ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "Allow read dev video_uploads" ON dev.video_uploads;
    CREATE POLICY "Allow read dev video_uploads" ON dev.video_uploads FOR SELECT USING (true);
    DROP POLICY IF EXISTS "Allow insert dev video_uploads" ON dev.video_uploads;
    CREATE POLICY "Allow insert dev video_uploads" ON dev.video_uploads FOR INSERT WITH CHECK (true);
    DROP POLICY IF EXISTS "Allow update dev video_uploads" ON dev.video_uploads;
    CREATE POLICY "Allow update dev video_uploads" ON dev.video_uploads FOR UPDATE USING (true);
    DROP POLICY IF EXISTS "Allow delete dev video_uploads" ON dev.video_uploads;
    CREATE POLICY "Allow delete dev video_uploads" ON dev.video_uploads FOR DELETE USING (true);
  END IF;
END $$;

-- 4. Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';
