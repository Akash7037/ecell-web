import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedMember } from '@/lib/blogModuleAuth';
import { getMemberNotifications, markNotificationsRead } from '@/lib/blogModuleStore';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(request: NextRequest) {
  const member = await getAuthenticatedMember(request);
  if (!member) {
    return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  }
  const notifications = await getMemberNotifications(member.id);
  return NextResponse.json({ notifications });
}

export async function PATCH(request: NextRequest) {
  const member = await getAuthenticatedMember(request);
  if (!member) {
    return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  }
  await markNotificationsRead(member.id);
  return NextResponse.json({ success: true });
}
