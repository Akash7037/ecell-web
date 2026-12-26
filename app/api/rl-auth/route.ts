import { NextRequest, NextResponse } from 'next/server';
import { getStoredMembers, verifyMemberCredentials, updateMemberPin } from '@/lib/dataStoreServer';

export const dynamic = 'force-dynamic';

const COOKIE_NAME = 'ecell_rl_session';

export async function GET(request: NextRequest) {
  try {
    const cookieVal = request.cookies.get(COOKIE_NAME)?.value;
    if (!cookieVal) {
      return NextResponse.json({ authenticated: false }, { status: 200 });
    }

    const parsed = JSON.parse(Buffer.from(cookieVal, 'base64url').toString('utf-8'));
    if (!parsed?.id) {
      return NextResponse.json({ authenticated: false }, { status: 200 });
    }

    const members = await getStoredMembers();
    const member = members.find((m) => m.id === parsed.id);
    if (!member) {
      return NextResponse.json({ authenticated: false }, { status: 200 });
    }

    return NextResponse.json({
      authenticated: true,
      member: {
        id: member.id,
        name: member.name,
        role: member.role,
        avatarUrl: member.avatarUrl || '',
        tags: member.tags || [],
      },
    });
  } catch {
    return NextResponse.json({ authenticated: false }, { status: 200 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { memberId, pin } = body;

    if (!memberId || !pin) {
      return NextResponse.json(
        { error: 'Please select your name and enter your PIN.' },
        { status: 400 }
      );
    }

    const member = await verifyMemberCredentials(memberId, pin);
    if (!member) {
      return NextResponse.json(
        { error: 'Invalid member or PIN. Please try again.' },
        { status: 401 }
      );
    }

    const token = Buffer.from(JSON.stringify({ id: member.id })).toString('base64url');
    const response = NextResponse.json({
      authenticated: true,
      member: {
        id: member.id,
        name: member.name,
        role: member.role,
        avatarUrl: member.avatarUrl || '',
        tags: member.tags || [],
      },
    });

    response.cookies.set(COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 7, // 7 days
    });

    return response;
  } catch {
    return NextResponse.json(
      { error: 'Authentication failed.' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const cookieVal = request.cookies.get(COOKIE_NAME)?.value;
    if (!cookieVal) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }

    const parsed = JSON.parse(Buffer.from(cookieVal, 'base64url').toString('utf-8'));
    if (!parsed?.id) {
      return NextResponse.json({ error: 'Invalid session' }, { status: 401 });
    }

    const { currentPin, newPin } = await request.json();
    if (!currentPin || !newPin || String(newPin).trim().length < 4) {
      return NextResponse.json(
        { error: 'New password must be at least 4 characters.' },
        { status: 400 }
      );
    }

    const ok = await updateMemberPin(parsed.id, String(currentPin), String(newPin));
    if (!ok) {
      return NextResponse.json(
        { error: 'Current password is incorrect.' },
        { status: 401 }
      );
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Failed to update password.' }, { status: 500 });
  }
}

export async function DELETE() {
  const response = NextResponse.json({ authenticated: false });
  response.cookies.delete(COOKIE_NAME);
  return response;
}
