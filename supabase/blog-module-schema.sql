-- Blog Module Schema (Blog Creator + Blog Verification)
-- Run this in your Supabase Dashboard -> SQL Editor.
-- This migration ONLY adds new tables; it does not alter or drop any existing tables or data.

-- 1. Full blog submissions (content, images, status, verification & rejection metadata)
CREATE TABLE IF NOT EXISTS blog_submissions (
  id TEXT PRIMARY KEY,
  author_id TEXT NOT NULL,
  blogger_name TEXT NOT NULL,
  title TEXT NOT NULL,
  short_description TEXT NOT NULL,
  content_html TEXT NOT NULL DEFAULT '',
  images JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'pending_verification', 'approved', 'rejected', 'published')),
  comparison_token TEXT,
  verifier_id TEXT,
  verification_date TIMESTAMPTZ,
  rejection_reason TEXT,
  published_at TIMESTAMPTZ,
  published_slug TEXT,
  submitted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 1b. Idempotent upgrades for existing installations
ALTER TABLE blog_submissions ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ;
ALTER TABLE blog_submissions ADD COLUMN IF NOT EXISTS published_slug TEXT;
ALTER TABLE blog_submissions DROP CONSTRAINT IF EXISTS blog_submissions_status_check;
ALTER TABLE blog_submissions ADD CONSTRAINT blog_submissions_status_check
  CHECK (status IN ('draft', 'pending_verification', 'approved', 'rejected', 'published'));

-- 2. Comparison metadata only (NO full blog content, images, or submission body)
CREATE TABLE IF NOT EXISTS blog_comparison_meta (
  blog_id TEXT NOT NULL,
  author_id TEXT,
  blog_title TEXT NOT NULL,
  short_description TEXT NOT NULL DEFAULT '',
  verification_status TEXT NOT NULL DEFAULT 'Approved',
  created_date TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (blog_id, verification_status)
);

-- 3. Per-member notifications
CREATE TABLE IF NOT EXISTS member_notifications (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  submission_id TEXT,
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Indexes
CREATE INDEX IF NOT EXISTS idx_blog_submissions_author ON blog_submissions(author_id);
CREATE INDEX IF NOT EXISTS idx_blog_submissions_status ON blog_submissions(status);
CREATE INDEX IF NOT EXISTS idx_blog_comparison_status ON blog_comparison_meta(verification_status);
CREATE INDEX IF NOT EXISTS idx_member_notifications_member ON member_notifications(member_id, is_read, created_at DESC);

-- 5. Row Level Security
-- The application uses a custom cookie-based /rl-admin session (not Supabase Auth),
-- and all database access is performed server-side with the service-role key.
-- Enabling RLS with service_role-only policies blocks all direct anon/authenticated
-- access to private submissions, comparison metadata, and member notifications.
ALTER TABLE blog_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE blog_comparison_meta ENABLE ROW LEVEL SECURITY;
ALTER TABLE member_notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "blog_module_service_role_submissions" ON blog_submissions;
CREATE POLICY "blog_module_service_role_submissions" ON blog_submissions
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "blog_module_service_role_comparison" ON blog_comparison_meta;
CREATE POLICY "blog_module_service_role_comparison" ON blog_comparison_meta
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "blog_module_service_role_notifications" ON member_notifications;
CREATE POLICY "blog_module_service_role_notifications" ON member_notifications
  FOR ALL TO service_role USING (true) WITH CHECK (true);
