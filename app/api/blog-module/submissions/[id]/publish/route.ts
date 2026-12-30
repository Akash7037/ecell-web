import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { randomBytes } from 'crypto';
import { getAuthenticatedMember, isBlogVerifier } from '@/lib/blogModuleAuth';
import {
  getBlogSubmissionById,
  saveBlogSubmission,
  createMemberNotification,
} from '@/lib/blogModuleStore';
import {
  getStoredBlogs,
  getStoredMembers,
  saveStoredBlog,
  StoredBlogPost,
} from '@/lib/dataStoreServer';
import { slugify, estimateReadTime } from '@/lib/slugUtils';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

function uniqueSlug(title: string, existing: StoredBlogPost[]): string {
  const base = slugify(title) || `blog-${randomBytes(4).toString('hex')}`;
  const taken = new Set(existing.map((b) => b.slug));
  if (!taken.has(base)) return base;
  let suffix = 2;
  while (taken.has(`${base}-${suffix}`)) suffix += 1;
  return `${base}-${suffix}`;
}

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const member = await getAuthenticatedMember(request);
  if (!member) {
    return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  }
  if (!isBlogVerifier(member)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const submission = await getBlogSubmissionById(params.id);
  if (!submission) {
    return NextResponse.json({ error: 'Submission not found' }, { status: 404 });
  }
  if (submission.status !== 'approved') {
    return NextResponse.json(
      { error: 'Only approved submissions can be published to the public portal' },
      { status: 400 }
    );
  }

  const existingBlogs = await getStoredBlogs();
  const slug = uniqueSlug(submission.title, existingBlogs);
  const members = await getStoredMembers();
  const author = members.find((m) => m.id === submission.authorId);
  const now = new Date().toISOString();

  const publicBlog: StoredBlogPost = {
    id: `blog-${randomBytes(6).toString('hex')}`,
    slug,
    title: submission.title,
    excerpt: submission.shortDescription,
    contentHtml: submission.contentHtml,
    coverImageUrl: submission.images?.[0] || undefined,
    author: submission.bloggerName || author?.name || 'E-Cell Council',
    authorRole: author?.role || 'VSBCETC',
    authorId: submission.authorId,
    authorAvatarUrl: author?.avatarUrl || undefined,
    authorPortfolioUrl: author?.portfolioUrl || undefined,
    publishedAt: now.split('T')[0],
    readTime: estimateReadTime(submission.contentHtml),
    tags: [],
    showLogoOverlay: false,
  };

  let published: Awaited<ReturnType<typeof saveBlogSubmission>>;
  try {
    published = await saveBlogSubmission({
      ...submission,
      status: 'published',
      verifierId: member.id,
      publishedAt: now,
      publishedSlug: slug,
      updatedAt: now,
    });
  } catch (err: any) {
    console.error('Blog publish database error:', err);
    const detail = err?.message || 'Unknown database error';
    const code = err?.code ? ` (${err.code})` : '';
    return NextResponse.json(
      { error: `Database rejected publishing the blog${code}: ${detail}` },
      { status: err?.code === '23514' ? 409 : 500 }
    );
  }

  const saved = await saveStoredBlog(publicBlog);
  if (!saved) {
    return NextResponse.json({ error: 'Failed to publish blog to the public portal' }, { status: 500 });
  }

  await createMemberNotification({
    memberId: submission.authorId,
    type: 'published',
    title: 'Blog published to public portal',
    message: `Your blog "${submission.title}" is now live on the public blog portal.`,
    submissionId: submission.id,
  });

  try {
    revalidatePath('/', 'page');
    revalidatePath('/blog', 'page');
    revalidatePath(`/blog/${slug}`, 'page');
    revalidatePath('/sitemap.xml');
  } catch (err) {
    console.warn('Blog publish revalidation warning:', err);
  }

  return NextResponse.json({ success: true, submission: published, blog: publicBlog });
}
