import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedMember, isBlogCreator, signComparisonToken } from '@/lib/blogModuleAuth';
import { getApprovedComparisonMeta } from '@/lib/blogModuleStore';
import { checkSemanticDuplicate } from '@/lib/blogAiService';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function POST(request: NextRequest) {
  const member = await getAuthenticatedMember(request);
  if (!member) {
    return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  }
  if (!isBlogCreator(member)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const title = String(body?.title || '').trim();
  const shortDescription = String(body?.shortDescription || '').trim();

  if (!title || !shortDescription) {
    return NextResponse.json(
      { error: 'Blog title and short description are required for comparison' },
      { status: 400 }
    );
  }

  const existing = await getApprovedComparisonMeta();
  const result = await checkSemanticDuplicate(
    { title, shortDescription },
    existing.map((b) => ({
      blogId: b.blogId,
      blogTitle: b.blogTitle,
      shortDescription: b.shortDescription,
    }))
  );

  if (!result.ok) {
    return NextResponse.json(
      { success: false, error: result.error, isDuplicate: null },
      { status: 502 }
    );
  }

  if (result.isDuplicate) {
    return NextResponse.json({
      success: true,
      isDuplicate: true,
      matchTitle: result.matchTitle || null,
      provider: result.provider,
      message: 'Similar blog content already exists. Please try a different topic.',
    });
  }

  const { token } = signComparisonToken(member.id, title, shortDescription);
  return NextResponse.json({
    success: true,
    isDuplicate: false,
    provider: result.provider,
    comparisonToken: token,
    message: 'No similar published blog found. You can proceed with writing your blog.',
  });
}
