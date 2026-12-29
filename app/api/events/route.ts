
import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { randomBytes } from 'crypto';

import {
  getStoredEvents,
  saveStoredEvent,
  deleteStoredEvent,
  getStoredMembers,
  StoredEvent,
} from '@/lib/dataStoreServer';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';

const MEMBER_COOKIE = 'ecell_rl_session';
const LEGACY_ADMIN_COOKIE = 'ecell_admin_session';

type AuthResult =
  | { type: 'admin'; role: 'super_admin' }
  | { type: 'member'; memberId: string; tags: string[] }
  | null;

function parseMemberCookie(token: string): string | null {
  try {
    // Support both base64url JSON ({ id }) and signed (data.sig) tokens
    const raw = token.includes('.') ? token.split('.')[0] : token;
    const payload = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
    if (typeof payload?.id === 'string' && payload.id) {
      return payload.id;
    }
    return null;
  } catch {
    return null;
  }
}

async function getAuth(request: NextRequest): Promise<AuthResult> {
  // 1. Check /rl-admin member session cookie
  const memberToken = request.cookies.get(MEMBER_COOKIE)?.value;
  if (memberToken) {
    const memberId = parseMemberCookie(memberToken);
    if (memberId) {
      const members = await getStoredMembers();
      const member = members.find((item) => item.id === memberId);
      if (member) {
        const tags = member.tags || [];
        if (tags.includes('super_admin')) {
          return { type: 'admin', role: 'super_admin' };
        }
        if (
          tags.includes('event_manager') ||
          tags.includes('people_representative') ||
          tags.includes('content_verifier')
        ) {
          return { type: 'member', memberId: member.id, tags };
        }
      }
    }
  }

  // 2. Check legacy /admin session cookie
  const legacyAdmin = request.cookies.get(LEGACY_ADMIN_COOKIE)?.value;
  if (legacyAdmin === 'true') {
    return { type: 'admin', role: 'super_admin' };
  }

  return null;
}

function canAccessEvent(auth: AuthResult): boolean {
  return Boolean(auth);
}

function refreshEventPages() {
  revalidatePath('/', 'page');
  revalidatePath('/events', 'page');
  revalidatePath('/admin', 'page');
  revalidatePath('/rl-admin', 'page');
}

// GET /api/events
export async function GET() {
  try {
    const events = await getStoredEvents();
    return NextResponse.json(events, {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate',
      },
    });
  } catch (error) {
    console.error('GET /api/events error:', error);
    return NextResponse.json({ error: 'Failed to fetch events' }, { status: 500 });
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

    if (existingEvent && !canAccessEvent(auth)) {
      return NextResponse.json(
        { error: 'You do not have permission to manage events' },
        { status: 403 }
      );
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

    if (!canAccessEvent(auth)) {
      return NextResponse.json(
        { error: 'You do not have permission to delete events' },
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
