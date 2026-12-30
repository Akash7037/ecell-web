import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedMember, isBlogVerifier } from '@/lib/blogModuleAuth';
import { getBlogSubmissionById } from '@/lib/blogModuleStore';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const member = await getAuthenticatedMember(request);
  if (!member) {
    return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  }

  const submission = await getBlogSubmissionById(params.id);
  if (!submission) {
    return NextResponse.json({ error: 'Submission not found' }, { status: 404 });
  }

  if (submission.authorId !== member.id && !isBlogVerifier(member)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  return NextResponse.json({ submission });
}
