import fs from 'fs';
import path from 'path';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { members as seedMembers } from '@/data/seed';


export interface StoredEvent {
  id: string;
  name: string;
  shortDescription: string;
  description?: string;
  isFree: boolean;
  date: string;
  time: string;
  location?: string;
  registrationUrl?: string;
  imageUrl?: string;
  gallery?: string[];
  isConcluded?: boolean;
  isComingSoon?: boolean;
  isRegistrationClosed?: boolean;

  teamId?: string;
  createdBy?: string;
  updatedBy?: string;

  createdAt?: string;
  updatedAt?: string;
}

export interface StoredMember {
  id: string;
  name: string;
  role: string;
  teamId?: string;
  avatarUrl?: string;
  portfolioUrl?: string;
  sortOrder?: number;
  tags?: string[];
  pin?: string;
}

export interface StoredBlogPost {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  contentHtml: string;
  coverImageUrl?: string;
  author: string;
  authorRole?: string;
  authorId?: string;
  authorAvatarUrl?: string;
  authorPortfolioUrl?: string;
  publishedAt: string; // YYYY-MM-DD
  readTime?: string;
  tags?: string[];
  showLogoOverlay?: boolean;
}

export interface StoredEventSuggestion {
  id: string;
  idea: string;
  contact?: string;
  createdAt: string; // ISO string
}

// ─── Default Seeds ─────────────────────────────────────────────────────────────
const defaultEvents: StoredEvent[] = [
  {
    id: 'expo-26',
    name: "Project Expo '26",
    shortDescription: "Flagship Inter-Collegiate Engineering Prototype & Innovation Summit",
    description: "Flagship hardware prototype competition hosted at VSBCETC Coimbatore. Teams present functional engineering prototypes before angel syndicates and patent mentors.",
    isFree: false,
    isComingSoon: true,
    date: "Dates Announcing Soon",
    time: "9:00 AM – 5:00 PM",
    location: "Central Auditorium & Innovation Labs, VSBCETC Coimbatore",
    registrationUrl: "https://forms.gle/vsbcetc-expo-26-registration",
    imageUrl: "https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=1200&q=80",
    gallery: [],
  },
  {
    id: 'evt-hackathon',
    name: "Hardware & IoT Hackathon",
    shortDescription: "48-Hour Rapid Embedded Prototyping Sprint where student teams build working IoT devices and sensor rigs.",
    description: "Intense 48-hour hardware design sprint where student teams build working IoT devices, sensors, and microcontroller rigs.",
    isFree: true,
    isComingSoon: false,
    date: "Completed · Archived",
    time: "48 Hours",
    location: "IoT & Mechatronics Foundry Labs, VSBCETC Coimbatore",
    registrationUrl: "",
    imageUrl: "https://images.unsplash.com/photo-1517077304055-6e89abbf09b0?auto=format&fit=crop&w=1200&q=80",
    gallery: [
      "https://images.unsplash.com/photo-1517077304055-6e89abbf09b0?auto=format&fit=crop&w=800&q=80",
      "https://images.unsplash.com/photo-1531482615713-2afd69097998?auto=format&fit=crop&w=800&q=80",
    ],
  },
];

const defaultMembers: StoredMember[] = seedMembers.map((m) => ({
  id: m.id,
  name: m.name,
  role: m.role,
  avatarUrl: m.image,
  portfolioUrl: m.socials?.linkedin || m.portfolio || '',
}));

// ─── Local JSON Store Paths ───────────────────────────────────────────────────
const eventsFilePath = path.join(process.cwd(), 'data', 'events-store.json');
const membersFilePath = path.join(process.cwd(), 'data', 'members-store.json');
const subscribersFilePath = path.join(process.cwd(), 'data', 'subscribers-store.json');
const blogsFilePath = path.join(process.cwd(), 'data', 'blogs-store.json');
const eventSuggestionsFilePath = path.join(process.cwd(), 'data', 'event-suggestions-store.json');


// ─── Supabase Client (Server-Side Cloud Sync) ────────────────────────────────

let supabase: SupabaseClient | null = null;

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

if (!supabaseUrl) {
  console.warn('Supabase URL is not configured.');
}

if (!supabaseServiceKey) {
  console.error(
    'SUPABASE_SERVICE_ROLE_KEY is missing. Server-side Supabase writes will not work.'
  );
}

if (supabaseUrl && supabaseServiceKey) {
  try {
    supabase = createClient(supabaseUrl, supabaseServiceKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
      global: {
        fetch: (url, options) =>
          fetch(url, {
            ...options,
            cache: 'no-store',
          }),
      },
    });
  } catch (error) {
    console.error('Supabase client initialization failed:', error);
    supabase = null;
  }
}


// ─── File System Helpers ───────────────────────────────────────────────────────
function readJsonFile<T>(filePath: string, fallback: T): T {
  try {
    if (fs.existsSync(filePath)) {
      const data = fs.readFileSync(filePath, 'utf-8');
      return JSON.parse(data);
    }
  } catch (err) {
    console.error(`Error reading ${filePath}:`, err);
  }
  return fallback;
}

function writeJsonFile<T>(filePath: string, data: T): void {
  try {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
  } catch (err) {
    console.error(`Error writing ${filePath}:`, err);
  }
}

// ─── Events Store ─────────────────────────────────────────────────────────────
export async function getStoredEvents(): Promise<StoredEvent[]> {
  if (supabase) {
    try {
      const { data, error } = await supabase.from('events').select('*').order('created_at', { ascending: false });
      if (!error && data) {
        // If Supabase is completely empty (fresh setup), seed with defaultEvents once
        if (data.length === 0) {
          const seeds = fs.existsSync(eventsFilePath)
            ? readJsonFile<StoredEvent[]>(eventsFilePath, defaultEvents)
            : defaultEvents;
          for (const ev of seeds) {
            try {
              await supabase.from('events').upsert({
                id: ev.id,
                name: ev.name,
                short_description: ev.shortDescription,
                description: ev.description || '',
                is_free: ev.isFree,
                date: ev.date,
                time: ev.time,
                location: ev.location || '',
                registration_url: ev.registrationUrl || '',
                image_url: ev.imageUrl || '',
                gallery: ev.gallery || [],
                team_id: ev.teamId || null,
                created_by: ev.createdBy || null,
                updated_by: ev.updatedBy || null,
                created_at: ev.createdAt || new Date().toISOString(),
                updated_at: ev.updatedAt || new Date().toISOString(),
              });
            } catch (err) {
              console.warn('Error seeding event to Supabase:', err);
            }
          }
          return seeds;
        }

        // Fetch coming_soon_events and closed_registration_events from site_settings
        let comingSoonSet = new Set<string>();
        let closedRegSet = new Set<string>();
        try {
          const { data: csData } = await supabase
            .from('site_settings')
            .select('value')
            .eq('key', 'coming_soon_events')
            .maybeSingle();

          if (csData?.value?.eventIds && Array.isArray(csData.value.eventIds)) {
            comingSoonSet = new Set(csData.value.eventIds);
          }

          const { data: crData } = await supabase
            .from('site_settings')
            .select('value')
            .eq('key', 'closed_registration_events')
            .maybeSingle();

          if (crData?.value?.eventIds && Array.isArray(crData.value.eventIds)) {
            closedRegSet = new Set(crData.value.eventIds);
          }
        } catch (csErr) {
          console.warn('Could not read event status settings from site_settings:', csErr);
        }

        // Return current events directly from Supabase
        const eventsList: StoredEvent[] = data.map((d: any) => ({
          id: d.id,
          name: d.name,
          shortDescription: d.short_description || d.shortDescription || '',
          description: d.description || '',
          isFree: d.is_free ?? d.isFree ?? true,
          date: d.date,
          time: d.time,
          location: d.location || '',
          registrationUrl: d.registration_url || d.registrationUrl || '',
          imageUrl: d.image_url || d.imageUrl || '',
          gallery: Array.isArray(d.gallery) ? d.gallery : [],

        // Event ownership and team information
          teamId: d.team_id || d.teamId || undefined,
          createdBy: d.created_by || d.createdBy || undefined,
          updatedBy: d.updated_by || d.updatedBy || undefined,
          createdAt: d.created_at || d.createdAt || undefined,
          updatedAt: d.updated_at || d.updatedAt || undefined,

          isComingSoon: comingSoonSet.has(d.id),
          isRegistrationClosed: closedRegSet.has(d.id),
        }));

        // Apply custom event queue order from site_settings if available
        try {
          const { data: orderData } = await supabase
            .from('site_settings')
            .select('value')
            .eq('key', 'events_order')
            .maybeSingle();

          if (orderData?.value?.order && Array.isArray(orderData.value.order)) {
            const orderMap = new Map(orderData.value.order.map((id: string, index: number) => [id, index]));
            return [...eventsList].sort((a, b) => {
              const orderA = orderMap.has(a.id) ? (orderMap.get(a.id) as number) : 9999;
              const orderB = orderMap.has(b.id) ? (orderMap.get(b.id) as number) : 9999;
              return orderA - orderB;
            });
          }
        } catch (orderErr) {
          console.warn('Could not read events_order from site_settings:', orderErr);
        }

        return eventsList;
      }
    } catch (err) {
      console.warn('Supabase getStoredEvents error, using file store:', err);
    }
  }

  // File fallback
  if (!fs.existsSync(eventsFilePath)) {
    writeJsonFile(eventsFilePath, defaultEvents);
    return defaultEvents;
  }
  return readJsonFile<StoredEvent[]>(eventsFilePath, defaultEvents);
}

export async function saveStoredEvent(event: StoredEvent): Promise<StoredEvent> {
  if (supabase) {
    try {
      await supabase.from('events').upsert({
        id: event.id,
        name: event.name,
        short_description: event.shortDescription,
        description: event.description || '',
        is_free: event.isFree,
        date: event.date,
        time: event.time,
        location: event.location || '',
        registration_url: event.registrationUrl || '',
        image_url: event.imageUrl || '',
        gallery: event.gallery || [],

        // Event ownership and team information
        team_id: event.teamId || null,
        created_by: event.createdBy || null,
        updated_by: event.updatedBy || null,
        created_at: event.createdAt || new Date().toISOString(),
        updated_at: event.updatedAt || new Date().toISOString(),
      });

      if (event.isComingSoon !== undefined) {
        try {
          const { data: csData } = await supabase
            .from('site_settings')
            .select('value')
            .eq('key', 'coming_soon_events')
            .maybeSingle();

          let currentIds: string[] = Array.isArray(csData?.value?.eventIds) ? csData.value.eventIds : [];
          if (event.isComingSoon) {
            if (!currentIds.includes(event.id)) {
              currentIds.push(event.id);
            }
          } else {
            currentIds = currentIds.filter((id) => id !== event.id);
          }

          await supabase.from('site_settings').upsert({
            key: 'coming_soon_events',
            value: { eventIds: currentIds },
            updated_at: new Date().toISOString(),
          });
        } catch (csErr) {
          console.warn('Could not update coming_soon_events:', csErr);
        }
      }

      if (event.isRegistrationClosed !== undefined) {
        try {
          const { data: crData } = await supabase
            .from('site_settings')
            .select('value')
            .eq('key', 'closed_registration_events')
            .maybeSingle();

          let currentIds: string[] = Array.isArray(crData?.value?.eventIds) ? crData.value.eventIds : [];
          if (event.isRegistrationClosed) {
            if (!currentIds.includes(event.id)) {
              currentIds.push(event.id);
            }
          } else {
            currentIds = currentIds.filter((id) => id !== event.id);
          }

          await supabase.from('site_settings').upsert({
            key: 'closed_registration_events',
            value: { eventIds: currentIds },
            updated_at: new Date().toISOString(),
          });
        } catch (crErr) {
          console.warn('Could not update closed_registration_events:', crErr);
        }
      }
    } catch (err) {
      console.warn('Supabase saveStoredEvent error, saved to file:', err);
    }
  }

  // Save directly to file store without circular getStoredEvents call
  try {
    let current: StoredEvent[] = [];
    if (fs.existsSync(eventsFilePath)) {
      current = readJsonFile<StoredEvent[]>(eventsFilePath, []);
    }
    const index = current.findIndex((e) => e.id === event.id);
    let updated: StoredEvent[];
    if (index >= 0) {
      updated = current.map((e) => (e.id === event.id ? event : e));
    } else {
      updated = [event, ...current];
    }
    writeJsonFile(eventsFilePath, updated);
  } catch (err) {
    console.warn('File store save error:', err);
  }

  return event;
}

export async function deleteStoredEvent(id: string): Promise<boolean> {
  if (supabase) {
    try {
      const { error } = await supabase.from('events').delete().eq('id', id);
      if (error) {
        console.error('Supabase deleteStoredEvent error:', error);
      }

      // Clean up coming_soon_events and closed_registration_events in site_settings
      try {
        const { data: csData } = await supabase
          .from('site_settings')
          .select('value')
          .eq('key', 'coming_soon_events')
          .maybeSingle();
        if (csData?.value?.eventIds && Array.isArray(csData.value.eventIds)) {
          const updatedIds = csData.value.eventIds.filter((eid: string) => eid !== id);
          await supabase.from('site_settings').upsert({
            key: 'coming_soon_events',
            value: { eventIds: updatedIds },
            updated_at: new Date().toISOString(),
          });
        }

        const { data: crData } = await supabase
          .from('site_settings')
          .select('value')
          .eq('key', 'closed_registration_events')
          .maybeSingle();
        if (crData?.value?.eventIds && Array.isArray(crData.value.eventIds)) {
          const updatedIds = crData.value.eventIds.filter((eid: string) => eid !== id);
          await supabase.from('site_settings').upsert({
            key: 'closed_registration_events',
            value: { eventIds: updatedIds },
            updated_at: new Date().toISOString(),
          });
        }
      } catch (csErr) {
        console.warn('Could not clean up event status settings on delete:', csErr);
      }
    } catch (err) {
      console.warn('Supabase deleteStoredEvent error:', err);
    }
  }

  // Delete directly from local file store without circular getStoredEvents call
  try {
    if (fs.existsSync(eventsFilePath)) {
      const current = readJsonFile<StoredEvent[]>(eventsFilePath, []);
      const filtered = current.filter((e) => e.id !== id);
      writeJsonFile(eventsFilePath, filtered);
    }
  } catch (err) {
    console.warn('File store delete error:', err);
  }

  return true;
}


export async function reorderStoredEvents(orderedIds: string[]): Promise<boolean> {
  if (supabase) {
    try {
      await supabase
        .from('site_settings')
        .upsert({
          key: 'events_order',
          value: { order: orderedIds },
          updated_at: new Date().toISOString(),
        });
    } catch (err) {
      console.warn('Supabase reorderStoredEvents error:', err);
    }
  }

  try {
    let current: StoredEvent[] = [];
    if (fs.existsSync(eventsFilePath)) {
      current = readJsonFile<StoredEvent[]>(eventsFilePath, defaultEvents);
    }
    const eventMap = new Map(current.map((e) => [e.id, e]));
    const reordered: StoredEvent[] = [];

    orderedIds.forEach((id) => {
      const e = eventMap.get(id);
      if (e) {
        reordered.push(e);
        eventMap.delete(id);
      }
    });

    // Append any events not explicitly in orderedIds
    eventMap.forEach((e) => {
      reordered.push(e);
    });

    writeJsonFile(eventsFilePath, reordered);
  } catch (err) {
    console.warn('File store reorderStoredEvents error:', err);
  }

  return true;
}

// ─── Members Store ─────────────────────────────────────────────────────────────
const memberRolesFilePath = path.join(process.cwd(), 'data', 'member-roles.json');
const MEMBER_ROLES_SETTINGS_KEY = 'member_roles';

interface MemberRoleRecord {
  tags: string[];
  pin?: string;
}

async function getMemberRolesMap(): Promise<Record<string, MemberRoleRecord>> {
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('site_settings')
        .select('value')
        .eq('key', MEMBER_ROLES_SETTINGS_KEY)
        .maybeSingle();

      if (!error && data?.value && typeof data.value === 'object') {
        return data.value as Record<string, MemberRoleRecord>;
      }
    } catch (err) {
      console.warn('Supabase getMemberRolesMap error, using file fallback:', err);
    }
  }
  return readJsonFile<Record<string, MemberRoleRecord>>(memberRolesFilePath, {});
}

async function saveMemberRoleRecord(memberId: string, tags?: string[], pin?: string) {
  const map = await getMemberRolesMap();
  const existing = map[memberId] || { tags: [] };
  map[memberId] = {
    tags: Array.isArray(tags) ? tags : existing.tags,
    pin: pin !== undefined ? pin : existing.pin,
  };

  if (supabase) {
    try {
      const { error } = await supabase.from('site_settings').upsert({
        key: MEMBER_ROLES_SETTINGS_KEY,
        value: map,
        updated_at: new Date().toISOString(),
      });
      if (error) {
        console.error('Supabase saveMemberRoleRecord error:', error);
      }
    } catch (err) {
      console.warn('Supabase saveMemberRoleRecord exception:', err);
    }
  }

  try {
    writeJsonFile(memberRolesFilePath, map);
  } catch (err) {
    console.warn('File store memberRoles save error:', err);
  }
}

export async function verifyMemberCredentials(memberId: string, pin: string): Promise<StoredMember | null> {
  const members = await getStoredMembers();
  const member = members.find((m) => m.id === memberId);
  if (!member) return null;

  const rolesMap = await getMemberRolesMap();
  const record = rolesMap[memberId];
  const expectedPin = record?.pin || 'ecell@2026';

  if (pin.trim() !== expectedPin) {
    return null;
  }

  return {
    ...member,
    tags: record?.tags || member.tags || [],
  };
}

export async function updateMemberPin(memberId: string, currentPin: string, newPin: string): Promise<boolean> {
  const verified = await verifyMemberCredentials(memberId, currentPin);
  if (!verified) return false;

  await saveMemberRoleRecord(memberId, undefined, newPin.trim());
  return true;
}

export async function getStoredMembers(): Promise<StoredMember[]> {
  const rolesMap = await getMemberRolesMap();

  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('members')
        .select('*')
        .order('sort_order', { ascending: true, nullsFirst: false })
        .order('created_at', { ascending: true });
      if (!error && data && data.length > 0) {
        return data.map((d: any) => ({
          id: d.id,
          name: d.name,
          role: d.role,
          avatarUrl: d.avatar_url || d.avatarUrl || '',
          teamId: d.team_id || d.teamId || undefined,
          portfolioUrl: d.portfolio_url || d.portfolioUrl || '',
          sortOrder: d.sort_order ?? 0,
          tags: rolesMap[d.id]?.tags || (Array.isArray(d.tags) ? d.tags : []),
        }));
      }
    } catch (err) {
      console.warn('Supabase getStoredMembers error, using file store:', err);
    }
  }

  // File fallback
  if (!fs.existsSync(membersFilePath)) {
    writeJsonFile(membersFilePath, defaultMembers);
    return defaultMembers.map((m) => ({
      ...m,
      tags: rolesMap[m.id]?.tags || m.tags || [],
    }));
  }
  const fileMembers = readJsonFile<StoredMember[]>(membersFilePath, defaultMembers);
  return [...fileMembers]
    .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
    .map((m) => ({
      ...m,
      tags: rolesMap[m.id]?.tags || m.tags || [],
    }));
}

export async function saveStoredMember(member: StoredMember): Promise<StoredMember> {
  let nextSortOrder = member.sortOrder;

  if (supabase) {
    try {
      if (nextSortOrder === undefined || nextSortOrder === null) {
        // Check if member already has a sort_order
        const { data: existing } = await supabase
          .from('members')
          .select('sort_order')
          .eq('id', member.id)
          .maybeSingle();

        if (existing?.sort_order !== undefined && existing?.sort_order !== null) {
          nextSortOrder = existing.sort_order;
        } else {
          // New member: find max sort_order and append to the end (LAST)
          const { data: maxRows } = await supabase
            .from('members')
            .select('sort_order')
            .order('sort_order', { ascending: false })
            .limit(1);
          const maxOrder = maxRows && maxRows.length > 0 ? (maxRows[0].sort_order || 0) : 0;
          nextSortOrder = maxOrder + 1;
        }
      }

      await supabase.from('members').upsert({
        id: member.id,
        name: member.name,
        role: member.role,
        team_id: member.teamId || null,
        avatar_url: member.avatarUrl || '',
        portfolio_url: member.portfolioUrl || '',
        sort_order: nextSortOrder,
      });
    } catch (err) {
      console.warn('Supabase saveStoredMember error, saved to file:', err);
    }
  }

  try {
    let current: StoredMember[] = [];
    if (fs.existsSync(membersFilePath)) {
      current = readJsonFile<StoredMember[]>(membersFilePath, defaultMembers);
    }
    const index = current.findIndex((m) => m.id === member.id);
    let updated: StoredMember[];
    if (index >= 0) {
      updated = current.map((m) =>
        m.id === member.id
          ? { ...member, sortOrder: nextSortOrder ?? m.sortOrder }
          : m
      );
    } else {
      const maxOrder = current.reduce((max, m) => Math.max(max, m.sortOrder || 0), 0);
      const assignedOrder = nextSortOrder ?? maxOrder + 1;
      // Add new member to the end of the array (LAST)
      updated = [...current, { ...member, sortOrder: assignedOrder }];
    }
    writeJsonFile(membersFilePath, updated);
  } catch (err) {
    console.warn('File store member save error:', err);
  }

  // Persist abstract role tags & login PIN in database
  if (member.tags !== undefined || member.pin !== undefined) {
    await saveMemberRoleRecord(member.id, member.tags, member.pin);
  }

  return { ...member, sortOrder: nextSortOrder };
}

export async function deleteStoredMember(id: string): Promise<boolean> {
  if (supabase) {
    try {
      const { error } = await supabase.from('members').delete().eq('id', id);
      if (error) {
        console.error('Supabase deleteStoredMember error:', error);
      }
    } catch (err) {
      console.warn('Supabase deleteStoredMember error:', err);
    }
  }

  try {
    if (fs.existsSync(membersFilePath)) {
      const current = readJsonFile<StoredMember[]>(membersFilePath, []);
      const filtered = current.filter((m) => m.id !== id);
      writeJsonFile(membersFilePath, filtered);
    }
  } catch (err) {
    console.warn('File store member delete error:', err);
  }

  return true;
}

export async function reorderStoredMembers(orderedIds: string[]): Promise<boolean> {
  if (supabase) {
    try {
      const updates = orderedIds.map((id, index) =>
        supabase!.from('members').update({ sort_order: index + 1 }).eq('id', id)
      );
      await Promise.all(updates);
    } catch (err) {
      console.warn('Supabase reorderStoredMembers error:', err);
    }
  }

  try {
    let current: StoredMember[] = [];
    if (fs.existsSync(membersFilePath)) {
      current = readJsonFile<StoredMember[]>(membersFilePath, defaultMembers);
    }
    const memberMap = new Map(current.map((m) => [m.id, m]));
    const reordered: StoredMember[] = [];

    orderedIds.forEach((id, index) => {
      const m = memberMap.get(id);
      if (m) {
        reordered.push({ ...m, sortOrder: index + 1 });
        memberMap.delete(id);
      }
    });

    // Append any members not explicitly in orderedIds to prevent data loss
    memberMap.forEach((m) => {
      reordered.push({ ...m, sortOrder: reordered.length + 1 });
    });

    writeJsonFile(membersFilePath, reordered);
  } catch (err) {
    console.warn('File store reorderStoredMembers error:', err);
  }

  return true;
}

// ─── Subscribers Store ─────────────────────────────────────────────────────────
export async function getSubscribers(): Promise<string[]> {
  if (supabase) {
    try {
      const { data, error } = await supabase.from('subscribers').select('email');
      if (!error && data && data.length > 0) {
        return data.map((d: any) => d.email);
      }
    } catch (err) {
      console.warn('Supabase getSubscribers error, using file store:', err);
    }
  }

  return readJsonFile<string[]>(subscribersFilePath, []);
}

export async function addSubscriber(email: string): Promise<{ success: boolean; isNew: boolean }> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return { success: false, isNew: false };
  }

  if (supabase) {
    try {
      await supabase.from('subscribers').upsert({ email: cleanEmail });
    } catch (err) {
      console.warn('Supabase addSubscriber error, saving to file:', err);
    }
  }

  const list = readJsonFile<string[]>(subscribersFilePath, []);
  const exists = list.includes(cleanEmail);
  if (!exists) {
    list.push(cleanEmail);
    writeJsonFile(subscribersFilePath, list);
    return { success: true, isNew: true };
  }
  return { success: true, isNew: false };
}

export async function removeSubscriber(email: string): Promise<boolean> {
  const cleanEmail = email.trim().toLowerCase();
  if (supabase) {
    try {
      await supabase.from('subscribers').delete().eq('email', cleanEmail);
    } catch (err) {
      console.warn('Supabase removeSubscriber error:', err);
    }
  }

  const list = readJsonFile<string[]>(subscribersFilePath, []);
  const filtered = list.filter((e) => e !== cleanEmail);
  writeJsonFile(subscribersFilePath, filtered);
  return true;
}

// ─── Blogs Store ──────────────────────────────────────────────────────────────
export async function getStoredBlogs(): Promise<StoredBlogPost[]> {
  let blogs: StoredBlogPost[] = [];

  if (supabase) {
    // 1. Primary Cloud Store: site_settings 'blogs_store' (Always works, no schema changes required)
    try {
      const { data: ssData, error: ssError } = await supabase
        .from('site_settings')
        .select('value')
        .eq('key', 'blogs_store')
        .maybeSingle();

      if (!ssError && ssData?.value?.blogs && Array.isArray(ssData.value.blogs) && ssData.value.blogs.length > 0) {
        blogs = ssData.value.blogs;
      }
    } catch (err) {
      console.warn('Supabase site_settings blogs_store read warning:', err);
    }

    // 2. Secondary Cloud Store: dedicated 'blogs' table if created
    if (blogs.length === 0) {
      try {
        const { data, error } = await supabase
          .from('blogs')
          .select('*')
          .order('published_at', { ascending: false });

        if (!error && data && data.length > 0) {
          blogs = data.map((d: any) => ({
            id: d.id,
            slug: d.slug,
            title: d.title,
            excerpt: d.excerpt || '',
            contentHtml: d.content_html || d.contentHtml || '',
            coverImageUrl: d.cover_image_url || d.coverImageUrl || '',
            author: d.author || 'E-Cell Council',
            authorRole: d.author_role || d.authorRole || '',
            authorId: d.author_id || d.authorId || undefined,
            authorAvatarUrl: d.author_avatar_url || d.authorAvatarUrl || undefined,
            authorPortfolioUrl: d.author_portfolio_url || d.authorPortfolioUrl || undefined,
            publishedAt: d.published_at || d.publishedAt || new Date().toISOString().split('T')[0],
            readTime: d.read_time || d.readTime || '4 min read',
            tags: Array.isArray(d.tags) ? d.tags : [],
            showLogoOverlay: d.show_logo_overlay !== undefined ? Boolean(d.show_logo_overlay) : (d.showLogoOverlay !== false),
          }));
        }
      } catch (err) {
        // Table may not exist yet
      }
    }
  }

  // 3. Local JSON file fallback
  if (blogs.length === 0) {
    blogs = readJsonFile<StoredBlogPost[]>(blogsFilePath, []);
    // Auto-seed to Supabase site_settings if Supabase is connected but empty
    if (supabase && blogs.length > 0) {
      try {
        await supabase.from('site_settings').upsert({
          key: 'blogs_store',
          value: { blogs },
          updated_at: new Date().toISOString(),
        });
      } catch (seedErr) {
        console.warn('Auto-seed blogs to Supabase warning:', seedErr);
      }
    }
  }

  // Sort chronological descending: newest on top, older below
  blogs.sort((a, b) => {
    const timeA = new Date(a.publishedAt).getTime() || 0;
    const timeB = new Date(b.publishedAt).getTime() || 0;
    return timeB - timeA;
  });

  return blogs;
}

export async function getStoredBlogBySlug(slug: string): Promise<StoredBlogPost | null> {
  const blogs = await getStoredBlogs();
  const normalizedSlug = slug.trim().toLowerCase();
  return blogs.find((b) => b.slug.toLowerCase() === normalizedSlug || b.id === normalizedSlug) || null;
}

export async function saveStoredBlog(blog: StoredBlogPost): Promise<boolean> {
  const blogs = await getStoredBlogs();
  const index = blogs.findIndex((b) => b.id === blog.id || b.slug === blog.slug);

  if (index >= 0) {
    blogs[index] = { ...blogs[index], ...blog };
  } else {
    blogs.unshift(blog);
  }

  // Keep sorted descending
  blogs.sort((a, b) => {
    const timeA = new Date(a.publishedAt).getTime() || 0;
    const timeB = new Date(b.publishedAt).getTime() || 0;
    return timeB - timeA;
  });

  // Always write to local JSON file
  writeJsonFile(blogsFilePath, blogs);

  // Sync to Supabase cloud
  if (supabase) {
    // 1. Sync to site_settings 'blogs_store' (Guaranteed to work across all Vercel instances)
    try {
      await supabase.from('site_settings').upsert({
        key: 'blogs_store',
        value: { blogs },
        updated_at: new Date().toISOString(),
      });
    } catch (err) {
      console.warn('Supabase site_settings save error:', err);
    }

    // 2. Also sync to 'blogs' table if available
    try {
      await supabase.from('blogs').upsert({
        id: blog.id,
        slug: blog.slug,
        title: blog.title,
        excerpt: blog.excerpt,
        content_html: blog.contentHtml,
        cover_image_url: blog.coverImageUrl || '',
        author: blog.author,
        author_role: blog.authorRole || '',
        author_id: blog.authorId || '',
        author_avatar_url: blog.authorAvatarUrl || '',
        author_portfolio_url: blog.authorPortfolioUrl || '',
        published_at: blog.publishedAt,
        read_time: blog.readTime || '4 min read',
        tags: blog.tags || [],
        show_logo_overlay: blog.showLogoOverlay !== false,
      });
    } catch (err) {
      // Table may not exist yet
    }
  }

  return true;
}

export async function deleteStoredBlog(idOrSlug: string): Promise<boolean> {
  const blogs = await getStoredBlogs();
  const filtered = blogs.filter((b) => b.id !== idOrSlug && b.slug !== idOrSlug);

  // Always write to local JSON file
  writeJsonFile(blogsFilePath, filtered);

  // Sync deletion to Supabase cloud
  if (supabase) {
    try {
      await supabase.from('site_settings').upsert({
        key: 'blogs_store',
        value: { blogs: filtered },
        updated_at: new Date().toISOString(),
      });
    } catch (err) {
      console.warn('Supabase site_settings delete error:', err);
    }

    try {
      await supabase.from('blogs').delete().or(`id.eq.${idOrSlug},slug.eq.${idOrSlug}`);
    } catch (err) {
      // Table may not exist yet
    }
  }

  return true;
}

// ─── Event Suggestions Store ──────────────────────────────────────────────────
export async function getStoredEventSuggestions(): Promise<StoredEventSuggestion[]> {
  let suggestions: StoredEventSuggestion[] = [];

  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('site_settings')
        .select('value')
        .eq('key', 'event_suggestions')
        .maybeSingle();

      if (!error && data?.value?.suggestions && Array.isArray(data.value.suggestions)) {
        suggestions = data.value.suggestions;
      }
    } catch (err) {
      console.warn('Supabase site_settings event_suggestions read warning:', err);
    }
  }

  if (suggestions.length === 0) {
    suggestions = readJsonFile<StoredEventSuggestion[]>(eventSuggestionsFilePath, []);
  }

  // Sort newest first
  suggestions.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  return suggestions;
}

export async function saveStoredEventSuggestion(suggestion: StoredEventSuggestion): Promise<boolean> {
  const suggestions = await getStoredEventSuggestions();
  // Filter out any duplicate id just in case
  const filtered = suggestions.filter((s) => s.id !== suggestion.id);
  filtered.unshift(suggestion);

  writeJsonFile(eventSuggestionsFilePath, filtered);

  if (supabase) {
    try {
      await supabase.from('site_settings').upsert({
        key: 'event_suggestions',
        value: { suggestions: filtered },
        updated_at: new Date().toISOString(),
      });
    } catch (err) {
      console.warn('Supabase site_settings save error for event_suggestions:', err);
    }
  }

  return true;
}

export async function deleteStoredEventSuggestion(id: string): Promise<boolean> {
  const suggestions = await getStoredEventSuggestions();
  const filtered = suggestions.filter((s) => s.id !== id);

  writeJsonFile(eventSuggestionsFilePath, filtered);

  if (supabase) {
    try {
      await supabase.from('site_settings').upsert({
        key: 'event_suggestions',
        value: { suggestions: filtered },
        updated_at: new Date().toISOString(),
      });
    } catch (err) {
      console.warn('Supabase site_settings delete error for event_suggestions:', err);
    }
  }

  return true;
}


// ─── Certificates Store ────────────────────────────────────────────────────────
const certificatesFilePath = path.join(process.cwd(), 'data', 'certificates-store.json');
const CERTIFICATES_SETTINGS_KEY = 'certificates_registry';

export interface StoredCertificate {
  code: string; // e.g. EXP0001
  verifyUrl: string;
  eventCode: string; // 3-char prefix e.g. EXP
  eventId: string;
  eventName: string;
  eventDate: string;
  participantName: string;
  classAndYear: string;
  batchId: string;
  createdAt: string;
  rawRow?: Record<string, string>;
}

export async function getStoredCertificates(): Promise<StoredCertificate[]> {
  let certs: StoredCertificate[] = [];

  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('site_settings')
        .select('value')
        .eq('key', CERTIFICATES_SETTINGS_KEY)
        .maybeSingle();

      if (!error && data?.value?.certificates && Array.isArray(data.value.certificates)) {
        certs = data.value.certificates;
      }
    } catch (err) {
      console.warn('Supabase certificates read warning:', err);
    }
  }

  if (certs.length === 0) {
    certs = readJsonFile<StoredCertificate[]>(certificatesFilePath, []);
  }

  return certs;
}

export async function getCertificateByCode(code: string): Promise<StoredCertificate | null> {
  const normalized = code.trim().toUpperCase();
  if (!normalized) return null;

  const certs = await getStoredCertificates();
  return certs.find((c) => c.code.toUpperCase() === normalized) || null;
}

export async function saveCertificateBatch(newCerts: StoredCertificate[]): Promise<StoredCertificate[]> {
  const existing = await getStoredCertificates();
  const existingCodes = new Set(existing.map((c) => c.code.toUpperCase()));
  const filteredNew = newCerts.filter((c) => !existingCodes.has(c.code.toUpperCase()));
  const merged = [...filteredNew, ...existing];

  try {
    writeJsonFile(certificatesFilePath, merged);
  } catch (err) {
    console.warn('File store certificates save error:', err);
  }

  if (supabase) {
    try {
      await supabase.from('site_settings').upsert({
        key: CERTIFICATES_SETTINGS_KEY,
        value: { certificates: merged },
        updated_at: new Date().toISOString(),
      });
    } catch (err) {
      console.warn('Supabase certificates save error:', err);
    }
  }

  return filteredNew;
}

export async function deleteCertificateBatch(batchId: string): Promise<boolean> {
  const existing = await getStoredCertificates();
  const filtered = existing.filter((c) => c.batchId !== batchId);

  try {
    writeJsonFile(certificatesFilePath, filtered);
  } catch (err) {
    console.warn('File store certificates delete error:', err);
  }

  if (supabase) {
    try {
      await supabase.from('site_settings').upsert({
        key: CERTIFICATES_SETTINGS_KEY,
        value: { certificates: filtered },
        updated_at: new Date().toISOString(),
      });
    } catch (err) {
      console.warn('Supabase certificates delete error:', err);
    }
  }

  return true;
}
