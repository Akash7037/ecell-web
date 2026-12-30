import { NextRequest, NextResponse } from 'next/server';
import {
  getAuthenticatedMember,
  isBlogCreator,
  isBlogVerifier,
  signComparisonToken,
  verifyComparisonToken,
} from '@/lib/blogModuleAuth';
import {
  getBlogSubmissions,
  saveBlogSubmission,
  newBlogId,
  createMemberNotification,
  BlogSubmission,
} from '@/lib/blogModuleStore';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(request: NextRequest) {
  const member = await getAuthenticatedMember(request);
  if (!member) {
    return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const scope = searchParams.get('scope');
  const statusParam = searchParams.get('status');

  if (scope === 'verification') {
    if (!isBlogVerifier(member)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    const submissions = await getBlogSubmissions(
        statusParam === 'pending_verification' ||
        statusParam === 'approved' ||
        statusParam === 'rejected' ||
        statusParam === 'published' ||
        statusParam === 'draft'
        ? { status: statusParam }
        : {}
    );
    return NextResponse.json({ submissions });
  }

  // Default: only the logged-in member's own submissions
  const submissions = await getBlogSubmissions({ authorId: member.id });
  return NextResponse.json({ submissions });
}

export async function POST(request: NextRequest) {
  const member = await getAuthenticatedMember(request);
  if (!member) {
    return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  }
  if (!isBlogCreator(member)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }

  const title = String(body.title || '').trim();
  const shortDescription = String(body.shortDescription || '').trim();
  const contentHtml = String(body.contentHtml || '').trim();
  const images = Array.isArray(body.images)
    ? body.images.filter((u: unknown): u is string => typeof u === 'string' && u.trim().length > 0)
    : [];
  const requestedStatus = body.status === 'pending_verification' ? 'pending_verification' : 'draft';

  if (!title) {
    return NextResponse.json({ error: 'Blog title is required' }, { status: 400 });
  }
  if (!shortDescription) {
    return NextResponse.json({ error: 'Short description is required' }, { status: 400 });
  }

  let submission: BlogSubmission | null = null;
  if (typeof body.submissionId === 'string' && body.submissionId.trim()) {
    const existing = await getBlogSubmissions({ authorId: member.id });
    const found = existing.find((s) => s.id === body.submissionId.trim());
    if (found && found.status === 'draft') {
      submission = found;
    }
  }

  // Only a successful AI comparison permits submitting for review.
  if (requestedStatus === 'pending_verification') {
    if (!contentHtml) {
      return NextResponse.json({ error: 'Blog content is required before submission' }, { status: 400 });
    }
    if (!verifyComparisonToken(body.comparisonToken, member.id, title, shortDescription)) {
      return NextResponse.json(
        {
          error:
            'A successful similarity comparison is required before submitting for review. Please run Compare with Existing Blogs again.',
        },
        { status: 400 }
      );
    }
  }

  const now = new Date().toISOString();
  const record: BlogSubmission = {
    id: submission?.id || newBlogId('sub'),
    // Author identity always comes from the authenticated session, never from client input.
    authorId: member.id,
    bloggerName: member.name,
    title,
    shortDescription,
    contentHtml,
    images,
    status: requestedStatus,
    comparisonToken: requestedStatus === 'pending_verification' ? body.comparisonToken : null,
    verifierId: null,
    verificationDate: null,
    rejectionReason: null,
    submittedAt: requestedStatus === 'pending_verification' ? now : null,
    createdAt: submission?.createdAt || now,
    updatedAt: now,
  };

  await saveBlogSubmission(record);

  if (requestedStatus === 'pending_verification') {
    await createMemberNotification({
      memberId: member.id,
      type: 'submission',
      title: 'Blog submitted for verification',
      message: `Your blog "${title}" has been successfully submitted for verification.`,
      submissionId: record.id,
    });
  }

  return NextResponse.json({ success: true, submission: record });
}
