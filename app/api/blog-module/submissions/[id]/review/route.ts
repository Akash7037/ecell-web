import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedMember, isBlogVerifier } from '@/lib/blogModuleAuth';
import {
  getBlogSubmissionById,
  saveBlogSubmission,
  upsertBlogComparisonMeta,
  createMemberNotification,
} from '@/lib/blogModuleStore';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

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

  const body = await request.json().catch(() => null);
  const action = body?.action;
  if (action !== 'approve' && action !== 'reject') {
    return NextResponse.json({ error: 'Invalid review action' }, { status: 400 });
  }

  const submission = await getBlogSubmissionById(params.id);
  if (!submission) {
    return NextResponse.json({ error: 'Submission not found' }, { status: 404 });
  }
  if (submission.status !== 'pending_verification') {
    return NextResponse.json(
      { error: 'Only pending submissions can be reviewed' },
      { status: 400 }
    );
  }

  const now = new Date().toISOString();

  if (action === 'approve') {
    const approved = await saveBlogSubmission({
      ...submission,
      status: 'approved',
      verifierId: member.id,
      verificationDate: now,
      rejectionReason: null,
      updatedAt: now,
    });

    // Metadata only (no full content/images) for future duplicate comparisons.
    await upsertBlogComparisonMeta({
      blogId: submission.id,
      authorId: submission.authorId,
      blogTitle: submission.title,
      shortDescription: submission.shortDescription,
      verificationStatus: 'Approved',
      createdDate: now,
    });

    await createMemberNotification({
      memberId: submission.authorId,
      type: 'approved',
      title: 'Blog approved',
      message: `Your blog "${submission.title}" has been approved by the verification team.`,
      submissionId: submission.id,
    });

    return NextResponse.json({ success: true, submission: approved });
  }

  const rejectionReason = String(body?.rejectionReason || '').trim();
  if (!rejectionReason) {
    return NextResponse.json(
      { error: 'A rejection reason is required' },
      { status: 400 }
    );
  }

  const rejected = await saveBlogSubmission({
    ...submission,
    status: 'rejected',
    verifierId: member.id,
    verificationDate: now,
    rejectionReason,
    updatedAt: now,
  });

  await createMemberNotification({
    memberId: submission.authorId,
    type: 'rejected',
    title: 'Blog rejected',
    message: `Your blog "${submission.title}" was rejected. Reason: ${rejectionReason}`,
    submissionId: submission.id,
  });

  return NextResponse.json({ success: true, submission: rejected });
}
