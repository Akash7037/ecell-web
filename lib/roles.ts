export type RoleTag =
  | 'super_admin'
  | 'content_verifier'
  | 'document_verifier'
  | 'blog_creator'
  | 'event_manager'
  | 'people_representative';

export interface RoleDefinition {
  id: RoleTag;
  label: string;
  shortLabel: string;
  description: string;
  badgeClass: string;
}

export const ROLE_DEFINITIONS: RoleDefinition[] = [
  {
    id: 'super_admin',
    label: 'Super Admin',
    shortLabel: 'Super Admin',
    description: 'Full access to all portals, members, roles, settings, and content.',
    badgeClass: 'bg-ink text-paper border-ink',
  },
  {
    id: 'content_verifier',
    label: 'Content Verifier',
    shortLabel: 'Content Verifier',
    description: 'Reviews and approves blogs and event updates before they go live.',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  {
    id: 'document_verifier',
    label: 'Document Verifier',
    shortLabel: 'Doc Verifier',
    description: 'Accesses event folders to upload, download, and manage event files.',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
  },
  {
    id: 'blog_creator',
    label: 'Blog Creator',
    shortLabel: 'Blog Creator',
    description: 'Creates new blog posts and edits their own published articles.',
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
  },
  {
    id: 'event_manager',
    label: 'Event Manager',
    shortLabel: 'Event Manager',
    description: 'Creates events and edits event details, schedules, and media.',
    badgeClass: 'bg-purple-50 text-purple-800 border-purple-200',
  },
  {
    id: 'people_representative',
    label: 'People Representative',
    shortLabel: 'People Rep',
    description: 'Uploads pre-event photos to created events.',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
];

export type RlAdminTabId =
  | 'events'
  | 'suggestions'
  | 'blogs'
  | 'content-verify'
  | 'doc-verify'
  | 'cer-ver'
  | 'team'
  | 'subscribers'
  | 'settings';

export const RL_ADMIN_TABS: { id: RlAdminTabId; label: string }[] = [
  { id: 'events', label: 'Events' },
  { id: 'suggestions', label: 'Suggestions' },
  { id: 'blogs', label: 'Blogs' },
  { id: 'content-verify', label: 'Content Verify' },
  { id: 'doc-verify', label: 'Doc Folders' },
  { id: 'cer-ver', label: 'cer-ver' },
  { id: 'team', label: 'Team & Roles' },
  { id: 'subscribers', label: 'Subscribers' },
  { id: 'settings', label: 'Settings' },
];

export function getAllowedTabsForRoles(tags: string[] = []): RlAdminTabId[] {
  if (tags.includes('super_admin')) {
    return RL_ADMIN_TABS.map((t) => t.id);
  }

  const allowed = new Set<RlAdminTabId>();

  if (tags.includes('event_manager')) {
    allowed.add('events');
    allowed.add('suggestions');
  }
  if (tags.includes('people_representative')) {
    allowed.add('events');
  }
  if (tags.includes('blog_creator')) {
    allowed.add('blogs');
  }
  if (tags.includes('content_verifier')) {
    allowed.add('content-verify');
    allowed.add('blogs');
    allowed.add('events');
  }
  if (tags.includes('document_verifier')) {
    allowed.add('doc-verify');
  }

  return RL_ADMIN_TABS.map((t) => t.id).filter((id) => allowed.has(id));
}

export function getRoleDefinition(id: string): RoleDefinition | undefined {
  return ROLE_DEFINITIONS.find((r) => r.id === id);
}
