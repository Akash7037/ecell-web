
import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { randomBytes, createHmac, timingSafeEqual } from 'crypto';

import {
  getStoredEvents,
  saveStoredEvent,
  deleteStoredEvent,
  getStoredMembers,
  StoredEvent,
} from '@/lib/dataStoreServer';

import { verifySession } from '@/lib/auth';
import { canManageTeamEvent, isTeamId } from '@/lib/roles';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';

const MEMBER_COOKIE = 'ecell_rl_session';
const ADMIN_COOKIE = 'session_token';

type AuthResult =
  | { type: 'admin'; role: 'super_admin' }
  | { type: 'member'; memberId: string; teamId: string }
  | null;

function verifyMemberToken(token: string): string | null {
  try {
    const secret = process.env.MEMBER_SESSION_SECRET;

    if (!secret || secret.length < 32) return null;

    const parts = token.split('.');
    if (parts.length !== 2) return null;

    const [data, signature] = parts;

    const expected = createHmac('sha256', secret)
      .update(data)
      .digest();

    const actual = Buffer.from(signature, 'base64url');

    if (
      actual.length !== expected.length ||
      !timingSafeEqual(actual, expected)
    ) {
      return null;
    }

    const payload = JSON.parse(
      Buffer.from(data, 'base64url').toString('utf8')
    );

    if (
      typeof payload.id !== 'string' ||
      typeof payload.expiresAt !== 'number' ||
      payload.expiresAt <= Date.now()
    ) {
      return null;
    }

    return payload.id;
  } catch {
    return null;
  }
}

async function getAuth(request: NextRequest): Promise<AuthResult> {
  // Verify Super Admin session first.
  const adminToken = request.cookies.get(ADMIN_COOKIE)?.value;

  if (adminToken) {
    const session = await verifySession(adminToken);

    if (session?.role === 'super_admin') {
      return { type: 'admin', role: 'super_admin' };
    }
  }

  // Verify member session.
  const memberToken = request.cookies.get(MEMBER_COOKIE)?.value;

  if (!memberToken) return null;

  const memberId = verifyMemberToken(memberToken);
  if (!memberId) return null;

  const members = await getStoredMembers();
  const member = members.find((item) => item.id === memberId);

 if (!member || !member.teamId || !isTeamId(member.teamId)) {
  return null;
}

  return {
    type: 'member',
    memberId: member.id,
    teamId: member.teamId,
  };
}

function canAccessEvent(auth: AuthResult, event: StoredEvent): boolean {
  if (!auth) return false;

  if (auth.type === 'admin') return true;

  return canManageTeamEvent(auth.teamId, event.teamId, []);
}

function refreshEventPages() {
  revalidatePath('/', 'page');
  revalidatePath('/events', 'page');
  revalidatePath('/admin', 'page');
}

// GET /api/events
export async function GET(request: NextRequest) {
  try {
    const events = await getStoredEvents();
    const auth = await getAuth(request);

    // Public website retains the existing public event listing.
    if (!auth) {
      return NextResponse.json(events, {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate',
        },
      });
    }

    // Super Admin can see all events.
    if (auth.type === 'admin') {
      return NextResponse.json(events, {
        headers: { 'Cache-Control': 'no-store' },
      });
    }

    // Members can see only their team's events.
    const teamEvents = events.filter((event) =>
      canAccessEvent(auth, event)
    );

    return NextResponse.json(teamEvents, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    console.error('GET /api/events error:', error);

    return NextResponse.json(
      { error: 'Failed to fetch events' },
      { status: 500 }
    );
  }
}

// POST /api/events — create or update event
export async function POST(request: NextRequest) {
  try {
    const auth = await getAuth(request);

    if (!auth) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      );
    }

    const body = await request.json();

    if (
      typeof body.name !== 'string' ||
      !body.name.trim() ||
      typeof body.date !== 'string' ||
      !body.date.trim()
    ) {
      return NextResponse.json(
        { error: 'Event name and date are required' },
        { status: 400 }
      );
    }

    const existingEvents = await getStoredEvents();

    const requestedId =
      typeof body.id === 'string' ? body.id : undefined;

    const existingEvent = requestedId
      ? existingEvents.find((event) => event.id === requestedId)
      : undefined;

    if (requestedId && !existingEvent) {
      return NextResponse.json(
        { error: 'Event not found' },
        { status: 404 }
      );
    }

    if (existingEvent && !canAccessEvent(auth, existingEvent)) {
      return NextResponse.json(
        { error: 'You cannot manage events owned by another team' },
        { status: 403 }
      );
    }

    let teamId: string | undefined;
    let createdBy: string | undefined;

    if (auth.type === 'member') {
      // Ownership is always assigned from the verified session.
      teamId = auth.teamId;
      createdBy = existingEvent?.createdBy || auth.memberId;
    } else {
      // Super Admin may create an event for a selected team.
      const requestedTeamId = body.teamId;

      if (requestedTeamId !== undefined && !isTeamId(requestedTeamId)) {
        return NextResponse.json(
          { error: 'Invalid team ID' },
          { status: 400 }
        );
      }

      teamId = existingEvent?.teamId || requestedTeamId;
      createdBy = existingEvent?.createdBy;
    }

    const now = new Date().toISOString();

    const event: StoredEvent = {
      id: existingEvent?.id ||
        `evt-${randomBytes(6).toString('hex')}`,

      name: body.name.trim(),
      shortDescription:
        typeof body.shortDescription === 'string'
          ? body.shortDescription
          : '',
      description:
        typeof body.description === 'string'
          ? body.description
          : undefined,

      isFree: body.isFree ?? true,
      date: body.date.trim(),
      time:
        typeof body.time === 'string' && body.time.trim()
          ? body.time.trim()
          : 'TBA',

      location:
        typeof body.location === 'string'
          ? body.location.trim()
          : undefined,

      registrationUrl:
        typeof body.registrationUrl === 'string'
          ? body.registrationUrl.trim()
          : undefined,

      imageUrl:
        typeof body.imageUrl === 'string'
          ? body.imageUrl.trim()
          : undefined,

      gallery: Array.isArray(body.gallery)
        ? body.gallery.filter(
            (item: unknown): item is string =>
              typeof item === 'string'
          )
        : undefined,

      isConcluded: Boolean(body.isConcluded),
      isComingSoon: Boolean(body.isComingSoon),
      isRegistrationClosed: Boolean(body.isRegistrationClosed),

      // Preserve original ownership on updates.
      teamId,
      createdBy,
      updatedBy:
        auth.type === 'member'
          ? auth.memberId
          : 'super_admin',

      createdAt: existingEvent?.createdAt || now,
      updatedAt: now,
    };

    const saved = await saveStoredEvent(event);

    refreshEventPages();

    return NextResponse.json(saved, { status: 200 });
  } catch (error) {
    console.error('POST /api/events error:', error);

    return NextResponse.json(
      { error: 'Failed to save event' },
      { status: 500 }
    );
  }
}

// DELETE /api/events?id=...
export async function DELETE(request: NextRequest) {
  try {
    const auth = await getAuth(request);

    if (!auth) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      );
    }

    const id = new URL(request.url).searchParams.get('id');

    if (!id) {
      return NextResponse.json(
        { error: 'Event ID is required' },
        { status: 400 }
      );
    }

    const events = await getStoredEvents();
    const event = events.find((item) => item.id === id);

    if (!event) {
      return NextResponse.json(
        { error: 'Event not found' },
        { status: 404 }
      );
    }

    if (!canAccessEvent(auth, event)) {
      return NextResponse.json(
        { error: 'You cannot delete events owned by another team' },
        { status: 403 }
      );
    }

    await deleteStoredEvent(id);

    refreshEventPages();

    return NextResponse.json({
      success: true,
      deletedId: id,
    });
  } catch (error) {
    console.error('DELETE /api/events error:', error);

    return NextResponse.json(
      { error: 'Failed to delete event' },
      { status: 500 }
    );
  }
}
