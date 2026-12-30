import fs from 'fs';
import path from 'path';
import { randomBytes } from 'crypto';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { getStoredBlogs, getStoredMembers } from '@/lib/dataStoreServer';
import { members as seedMembers } from '@/data/seed';

export type BlogSubmissionStatus =
  | 'draft'
  | 'pending_verification'
  | 'approved'
  | 'rejected'
  | 'published';

export interface BlogSubmission {
  id: string;
  authorId: string;
  bloggerName: string;
  title: string;
  shortDescription: string;
  contentHtml: string;
  images: string[];
  status: BlogSubmissionStatus;
  comparisonToken?: string | null;
  verifierId?: string | null;
  verificationDate?: string | null;
  rejectionReason?: string | null;
  publishedAt?: string | null;
  publishedSlug?: string | null;
  submittedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BlogComparisonMeta {
  blogId: string;
  authorId: string | null;
  blogTitle: string;
  shortDescription: string;
  verificationStatus: string;
  createdDate: string;
}

export interface MemberNotification {
  id: string;
  memberId: string;
  type: 'submission' | 'approved' | 'rejected' | 'published';
  title: string;
  message: string;
  submissionId: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface BlogMemberProfile {
  id: string;
  name: string;
  role: string;
  avatarUrl: string;
  bio: string;
  tags: string[];
}

const submissionsFile = path.join(process.cwd(), 'data', 'blog-submissions-store.json');
const comparisonFile = path.join(process.cwd(), 'data', 'blog-comparison-meta-store.json');
const notificationsFile = path.join(process.cwd(), 'data', 'member-notifications-store.json');
const publishedStateKey = 'blog_submissions_published_state';

interface PublishedStateOverride {
  publishedAt: string | null;
  publishedSlug: string | null;
  verifierId: string | null;
  updatedAt: string;
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

let supabase: SupabaseClient | null = null;
if (supabaseUrl && supabaseServiceKey) {
  try {
    supabase = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: (url, options) => fetch(url, { ...options, cache: 'no-store' }) },
    });
  } catch (err) {
    console.error('Blog module Supabase client init failed:', err);
    supabase = null;
  }
}

function readJson<T>(filePath: string, fallback: T): T {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as T;
    }
  } catch (err) {
    console.error(`Blog module read error (${filePath}):`, err);
  }
  return fallback;
}

function writeJson<T>(filePath: string, data: T): void {
  try {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
  } catch (err) {
    console.error(`Blog module write error (${filePath}):`, err);
    throw err;
  }
}

function mapSubmission(row: any): BlogSubmission {
  return {
    id: row.id,
    authorId: row.author_id || row.authorId || '',
    bloggerName: row.blogger_name || row.bloggerName || '',
    title: row.title || '',
    shortDescription: row.short_description || row.shortDescription || '',
    contentHtml: row.content_html || row.contentHtml || '',
    images: Array.isArray(row.images) ? row.images : [],
    status: row.status || 'draft',
    comparisonToken: row.comparison_token || row.comparisonToken || null,
    verifierId: row.verifier_id || row.verifierId || null,
    verificationDate: row.verification_date || row.verificationDate || null,
    rejectionReason: row.rejection_reason || row.rejectionReason || null,
    publishedAt: row.published_at || row.publishedAt || null,
    publishedSlug: row.published_slug || row.publishedSlug || null,
    submittedAt: row.submitted_at || row.submittedAt || null,
    createdAt: row.created_at || row.createdAt || new Date().toISOString(),
    updatedAt: row.updated_at || row.updatedAt || new Date().toISOString(),
  };
}

function toSubmissionRow(s: BlogSubmission) {
  return {
    id: s.id,
    author_id: s.authorId,
    blogger_name: s.bloggerName,
    title: s.title,
    short_description: s.shortDescription,
    content_html: s.contentHtml,
    images: s.images || [],
    status: s.status,
    comparison_token: s.comparisonToken || null,
    verifier_id: s.verifierId || null,
    verification_date: s.verificationDate || null,
    rejection_reason: s.rejectionReason || null,
    published_at: s.publishedAt || null,
    published_slug: s.publishedSlug || null,
    submitted_at: s.submittedAt || null,
    created_at: s.createdAt,
    updated_at: s.updatedAt,
  };
}

async function getPublishedStateOverrides(): Promise<Record<string, PublishedStateOverride>> {
  if (!supabase) return {};
  try {
    const { data, error } = await supabase
      .from('site_settings')
      .select('value')
      .eq('key', publishedStateKey)
      .maybeSingle();
    const overrides = (data as any)?.value?.overrides;
    if (!error && overrides && typeof overrides === 'object') return overrides;
  } catch (err) {
    console.warn('blog_submissions published state read warning:', err);
  }
  return {};
}

async function savePublishedStateOverride(
  id: string,
  state: PublishedStateOverride | null
): Promise<void> {
  if (!supabase) return;
  const overrides = await getPublishedStateOverrides();
  if (state) overrides[id] = state;
  else delete overrides[id];
  const { error } = await supabase.from('site_settings').upsert({
    key: publishedStateKey,
    value: { overrides },
    updated_at: new Date().toISOString(),
  }, { onConflict: 'key' });
  if (error) throw error;
}

function applyPublishedStateOverride(
  s: BlogSubmission,
  overrides: Record<string, PublishedStateOverride>
): BlogSubmission {
  const state = overrides[s.id];
  if (!state || new Date(s.updatedAt || s.createdAt).getTime() > new Date(state.updatedAt).getTime()) {
    return s;
  }
  return {
    ...s,
    status: 'published',
    publishedAt: state.publishedAt,
    publishedSlug: state.publishedSlug,
    verifierId: state.verifierId || s.verifierId,
    updatedAt: state.updatedAt,
  };
}

async function upsertSubmissionRow(record: BlogSubmission): Promise<void> {
  if (!supabase) return;
  const row: Record<string, any> = toSubmissionRow(record);
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const { error } = await supabase
      .from('blog_submissions')
      .upsert(row, { onConflict: 'id' });
    if (!error) {
      await savePublishedStateOverride(record.id, null);
      return;
    }
    const missing = /Could not find the '([^']+)' column/.exec(error.message || '');
    if (error.code === 'PGRST204' && missing && missing[1] in row) {
      delete row[missing[1]];
      continue;
    }
    if (error.code === '23514' && record.status === 'published') {
      row.status = 'approved';
      await supabase
        .from('blog_submissions')
        .upsert(row, { onConflict: 'id' })
        .then(({ error: fallbackError }) => {
          if (fallbackError) throw fallbackError;
        });
      await savePublishedStateOverride(record.id, {
        publishedAt: record.publishedAt || null,
        publishedSlug: record.publishedSlug || null,
        verifierId: record.verifierId || null,
        updatedAt: record.updatedAt,
      });
      return;
    }
    throw error;
  }
  throw new Error('Unable to persist blog submission: unsupported schema columns');
}

function mergeSubmissionRecords(
  remote: BlogSubmission[],
  local: BlogSubmission[]
): BlogSubmission[] {
  const byId = new Map<string, BlogSubmission>();
  for (const s of remote) byId.set(s.id, s);
  for (const s of local) {
    const existing = byId.get(s.id);
    if (!existing || new Date(s.updatedAt || s.createdAt).getTime() >= new Date(existing.updatedAt || existing.createdAt).getTime()) {
      byId.set(s.id, s);
    }
  }
  return Array.from(byId.values());
}

export function newBlogId(prefix = 'sub'): string {
  return `${prefix}-${Date.now()}-${randomBytes(5).toString('hex')}`;
}

// ─── Authorised Member Profile ───────────────────────────────────────────────
export async function getBlogMemberProfile(memberId: string): Promise<BlogMemberProfile | null> {
  const members = await getStoredMembers();
  const member = members.find((m) => m.id === memberId);
  if (!member) return null;

  let bio = '';
  if (supabase) {
    try {
      const { data } = await supabase
        .from('members')
        .select('bio')
        .eq('id', memberId)
        .maybeSingle();
      bio = (data as any)?.bio || '';
    } catch {}
  }
  if (!bio) {
    bio = (seedMembers as any[]).find((m) => m.id === memberId)?.bio || '';
  }

  return {
    id: member.id,
    name: member.name,
    role: member.role,
    avatarUrl: member.avatarUrl || '',
    bio,
    tags: member.tags || [],
  };
}

// ─── Blog Submissions ────────────────────────────────────────────────────────
export async function getBlogSubmissions(filter: {
  authorId?: string;
  status?: BlogSubmissionStatus;
} = {}): Promise<BlogSubmission[]> {
  const overrides = await getPublishedStateOverrides();
  let remote: BlogSubmission[] = [];

  if (supabase) {
    try {
      let q = supabase.from('blog_submissions').select('*');
      if (filter.authorId) q = q.eq('author_id', filter.authorId);
      const { data, error } = await q.order('created_at', { ascending: false });
      if (!error && data) {
        remote = data.map((d) => applyPublishedStateOverride(mapSubmission(d), overrides));
      }
    } catch (err) {
      console.warn('blog_submissions read warning, using file store:', err);
    }
  }

  const local = readJson<BlogSubmission[]>(submissionsFile, []).map((s) =>
    applyPublishedStateOverride(s, overrides)
  );
  const submissions = mergeSubmissionRecords(remote, local).filter((s) => {
    if (filter.authorId && s.authorId !== filter.authorId) return false;
    if (filter.status && s.status !== filter.status) return false;
    return true;
  });

  return submissions.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export async function getBlogSubmissionById(id: string): Promise<BlogSubmission | null> {
  const overrides = await getPublishedStateOverrides();
  let remote: BlogSubmission | null = null;
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('blog_submissions')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (!error && data) remote = applyPublishedStateOverride(mapSubmission(data), overrides);
    } catch (err) {
      console.warn('blog_submissions single read warning:', err);
    }
  }
  const localRecord = readJson<BlogSubmission[]>(submissionsFile, []).find((s) => s.id === id) || null;
  const local = localRecord ? applyPublishedStateOverride(localRecord, overrides) : null;
  if (remote && local) {
    return new Date(local.updatedAt || local.createdAt).getTime() >= new Date(remote.updatedAt || remote.createdAt).getTime()
      ? local
      : remote;
  }
  return local || remote;
}

export async function saveBlogSubmission(submission: BlogSubmission): Promise<BlogSubmission> {
  const now = new Date().toISOString();
  const record: BlogSubmission = {
    ...submission,
    createdAt: submission.createdAt || now,
    updatedAt: now,
  };

  await upsertSubmissionRow(record);

  const local = readJson<BlogSubmission[]>(submissionsFile, []);
  const index = local.findIndex((s) => s.id === record.id);
  if (index >= 0) local[index] = record;
  else local.unshift(record);
  writeJson(submissionsFile, local);

  return record;
}

// ─── Comparison Metadata (approved/published only, never full content) ───────
export async function upsertBlogComparisonMeta(entry: BlogComparisonMeta): Promise<void> {
  if (supabase) {
    try {
      const { error } = await supabase.from('blog_comparison_meta').upsert({
        blog_id: entry.blogId,
        author_id: entry.authorId,
        blog_title: entry.blogTitle,
        short_description: entry.shortDescription,
        verification_status: entry.verificationStatus,
        created_date: entry.createdDate,
      }, { onConflict: 'blog_id,verification_status' });
      if (error) throw error;
    } catch (err) {
      console.warn('blog_comparison_meta save warning:', err);
    }
  }

  const local = readJson<BlogComparisonMeta[]>(comparisonFile, []);
  const index = local.findIndex(
    (m) => m.blogId === entry.blogId && m.verificationStatus === entry.verificationStatus
  );
  if (index >= 0) local[index] = entry;
  else local.unshift(entry);
  writeJson(comparisonFile, local);
}

export async function getApprovedComparisonMeta(): Promise<BlogComparisonMeta[]> {
  const byId = new Map<string, BlogComparisonMeta>();

  // 1. Existing published public blogs (read-only reuse of the public collection)
  try {
    const published = await getStoredBlogs();
    for (const b of published) {
      const key = `published:${b.id || b.slug}`;
      byId.set(key, {
        blogId: b.id || b.slug,
        authorId: b.authorId || null,
        blogTitle: b.title,
        shortDescription: b.excerpt || '',
        verificationStatus: 'Published',
        createdDate: b.publishedAt || new Date().toISOString(),
      });
    }
  } catch (err) {
    console.warn('Could not read published blogs for comparison:', err);
  }

  // 2. Approved submission metadata from the dedicated comparison table
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('blog_comparison_meta')
        .select('*')
        .eq('verification_status', 'Approved');
      if (!error && data) {
        for (const row of data as any[]) {
          const entry: BlogComparisonMeta = {
            blogId: row.blog_id,
            authorId: row.author_id || null,
            blogTitle: row.blog_title,
            shortDescription: row.short_description || '',
            verificationStatus: row.verification_status,
            createdDate: row.created_date || new Date().toISOString(),
          };
          byId.set(`approved:${entry.blogId}`, entry);
        }
      }
    } catch (err) {
      console.warn('blog_comparison_meta read warning:', err);
    }
  }

  const local = readJson<BlogComparisonMeta[]>(comparisonFile, []).filter(
    (m) => m.verificationStatus === 'Approved'
  );
  for (const entry of local) {
    byId.set(`approved:${entry.blogId}`, entry);
  }

  return Array.from(byId.values());
}

// ─── Per-Member Notifications ────────────────────────────────────────────────
function mapNotification(row: any): MemberNotification {
  return {
    id: row.id,
    memberId: row.member_id || row.memberId,
    type: row.type,
    title: row.title,
    message: row.message,
    submissionId: row.submission_id || row.submissionId || null,
    isRead: Boolean(row.is_read ?? row.isRead ?? false),
    createdAt: row.created_at || row.createdAt || new Date().toISOString(),
  };
}

export async function getMemberNotifications(memberId: string): Promise<MemberNotification[]> {
  let notifications: MemberNotification[] = [];

  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('member_notifications')
        .select('*')
        .eq('member_id', memberId)
        .order('created_at', { ascending: false });
      if (!error && data) notifications = data.map(mapNotification);
    } catch (err) {
      console.warn('member_notifications read warning:', err);
    }
  }

  if (notifications.length === 0) {
    const local = readJson<MemberNotification[]>(notificationsFile, []);
    notifications = local.filter((n) => n.memberId === memberId);
  }

  return notifications.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export async function createMemberNotification(
  notification: Omit<MemberNotification, 'id' | 'isRead' | 'createdAt'>
): Promise<MemberNotification> {
  const record: MemberNotification = {
    ...notification,
    id: newBlogId('notif'),
    isRead: false,
    createdAt: new Date().toISOString(),
  };

  if (supabase) {
    try {
      const { error } = await supabase.from('member_notifications').insert({
        id: record.id,
        member_id: record.memberId,
        type: record.type,
        title: record.title,
        message: record.message,
        submission_id: record.submissionId,
        is_read: false,
        created_at: record.createdAt,
      });
      if (error) throw error;
    } catch (err) {
      console.warn('member_notifications save warning:', err);
    }
  }

  const local = readJson<MemberNotification[]>(notificationsFile, []);
  local.unshift(record);
  writeJson(notificationsFile, local);

  return record;
}

export async function markNotificationsRead(memberId: string): Promise<void> {
  if (supabase) {
    try {
      await supabase
        .from('member_notifications')
        .update({ is_read: true })
        .eq('member_id', memberId)
        .eq('is_read', false);
    } catch (err) {
      console.warn('member_notifications mark-read warning:', err);
    }
  }

  const local = readJson<MemberNotification[]>(notificationsFile, []);
  const updated = local.map((n) =>
    n.memberId === memberId ? { ...n, isRead: true } : n
  );
  writeJson(notificationsFile, updated);
}
