import { createHmac, timingSafeEqual } from 'crypto';
import { NextRequest } from 'next/server';
import { getBlogMemberProfile, BlogMemberProfile } from '@/lib/blogModuleStore';
import { canCreateBlogRoles, canVerifyBlogRoles } from '@/lib/roles';

const COOKIE_NAME = 'ecell_rl_session';
const TOKEN_SECRET =
  process.env.BLOG_COMPARISON_SECRET ||
  process.env.SESSION_SECRET ||
  'vsb-ecell-blog-comparison-secret-2026';

export async function getAuthenticatedMember(
  request: NextRequest
): Promise<BlogMemberProfile | null> {
  try {
    const token = request.cookies.get(COOKIE_NAME)?.value;
    if (!token) return null;
    const raw = token.includes('.') ? token.split('.')[0] : token;
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
    if (!parsed?.id || typeof parsed.id !== 'string') return null;
    return await getBlogMemberProfile(parsed.id);
  } catch {
    return null;
  }
}

export function isBlogCreator(member: BlogMemberProfile): boolean {
  return canCreateBlogRoles(member.tags);
}

export function isBlogVerifier(member: BlogMemberProfile): boolean {
  return canVerifyBlogRoles(member.tags);
}

export function signComparisonToken(
  memberId: string,
  title: string,
  shortDescription: string
): { token: string; expiresAt: number } {
  const expiresAt = Date.now() + 30 * 60 * 1000;
  const payload = JSON.stringify({
    memberId,
    title: title.trim().toLowerCase(),
    shortDescription: shortDescription.trim().toLowerCase(),
    expiresAt,
  });
  const data = Buffer.from(payload).toString('base64url');
  const sig = createHmac('sha256', TOKEN_SECRET).update(data).digest('base64url');
  return { token: `${data}.${sig}`, expiresAt };
}

export function verifyComparisonToken(
  token: string | null | undefined,
  memberId: string,
  title: string,
  shortDescription: string
): boolean {
  if (!token || typeof token !== 'string' || !token.includes('.')) return false;
  const [data, sig] = token.split('.');
  if (!data || !sig) return false;
  const expected = createHmac('sha256', TOKEN_SECRET).update(data).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
  try {
    const payload = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (payload.memberId !== memberId) return false;
    if (payload.title !== title.trim().toLowerCase()) return false;
    if (payload.shortDescription !== shortDescription.trim().toLowerCase()) return false;
    if (!payload.expiresAt || payload.expiresAt < Date.now()) return false;
    return true;
  } catch {
    return false;
  }
}
