import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedMember } from '@/lib/blogModuleAuth';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(request: NextRequest) {
  const member = await getAuthenticatedMember(request);
  if (!member) {
    return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  }
  return NextResponse.json({ member });
}
