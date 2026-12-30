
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

// E-Cell team definitions
export type TeamId = 'team-1' | 'team-2' | 'team-3' | 'team-4';

export interface TeamDefinition {
  id: TeamId;
  label: string;
}

export const TEAM_DEFINITIONS: TeamDefinition[] = [
  { id: 'team-1', label: 'Team 1' },
  { id: 'team-2', label: 'Team 2' },
  { id: 'team-3', label: 'Team 3' },
  { id: 'team-4', label: 'Team 4' },
];

export function isTeamId(value: string): value is TeamId {
  return TEAM_DEFINITIONS.some((team) => team.id === value);
}

export function getTeamDefinition(
  id: string
): TeamDefinition | undefined {
  return TEAM_DEFINITIONS.find((team) => team.id === id);
}

export const ROLE_DEFINITIONS: RoleDefinition[] = [
  {
    id: 'super_admin',
    label: 'Super Admin',
    shortLabel: 'Super Admin',
    description:
      'Full access to all portals, members, roles, settings, and content.',
    badgeClass: 'bg-ink text-paper border-ink',
  },
  {
    id: 'content_verifier',
    label: 'Content Verifier',
    shortLabel: 'Content Verifier',
    description:
      'Reviews and approves blogs and event updates before they go live.',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  {
    id: 'document_verifier',
    label: 'Document Verifier',
    shortLabel: 'Doc Verifier',
    description:
      'Accesses event folders to upload, download, and manage event files.',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
  },
  {
    id: 'blog_creator',
    label: 'Blog Creator',
    shortLabel: 'Blog Creator',
    description:
      'Creates new blog posts and edits their own published articles.',
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
  },
  {
    id: 'event_manager',
    label: 'Event Manager',
    shortLabel: 'Event Manager',
    description:
      'Creates events and edits event details, schedules, and media.',
    badgeClass: 'bg-purple-50 text-purple-800 border-purple-200',
  },
  {
    id: 'people_representative',
    label: 'People Representative',
    shortLabel: 'People Rep',
    description:
      'Uploads pre-event photos to created events.',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
];

export type RlAdminTabId =
  | 'events'
  | 'suggestions'
  | 'blogs'
  | 'blog-verify'
  | 'content-verify'
  | 'doc-verify'
  | 'cer-ver'
  | 'team'
  | 'subscribers'
  | 'settings';

export const RL_ADMIN_TABS: {
  id: RlAdminTabId;
  label: string;
}[] = [
  { id: 'events', label: 'Events' },
  { id: 'suggestions', label: 'Suggestions' },
  { id: 'blogs', label: 'Blogs' },
  { id: 'blog-verify', label: 'Blog Verification' },
  { id: 'content-verify', label: 'Content Verify' },
  { id: 'doc-verify', label: 'Doc Folders' },
  { id: 'cer-ver', label: 'cer-ver' },
  { id: 'team', label: 'Team & Roles' },
  { id: 'subscribers', label: 'Subscribers' },
  { id: 'settings', label: 'Settings' },
];

export function canVerifyBlogRoles(tags: string[] = []): boolean {
  return (
    tags.includes('super_admin') ||
    tags.includes('content_verifier') ||
    tags.includes('event_manager') ||
    tags.includes('document_verifier')
  );
}

export function canCreateBlogRoles(tags: string[] = []): boolean {
  return (
    tags.includes('super_admin') ||
    tags.includes('blog_creator') ||
    tags.includes('content_verifier')
  );
}

export function getAllowedTabsForRoles(
  tags: string[] = []
): RlAdminTabId[] {
  if (tags.includes('super_admin')) {
    return RL_ADMIN_TABS.map((t) => t.id);
  }

  const allowed = new Set<RlAdminTabId>();

  if (tags.includes('event_manager')) {
    allowed.add('events');
    allowed.add('suggestions');
    allowed.add('blog-verify');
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
    allowed.add('blog-verify');
  }

  if (tags.includes('document_verifier')) {
    allowed.add('doc-verify');
    allowed.add('blog-verify');
  }

  return RL_ADMIN_TABS
    .map((t) => t.id)
    .filter((id) => allowed.has(id));
}

export function getRoleDefinition(
  id: string
): RoleDefinition | undefined {
  return ROLE_DEFINITIONS.find((r) => r.id === id);
}

// Check whether a member has a particular role.
export function hasRole(
  tags: string[] = [],
  role: RoleTag
): boolean {
  return tags.includes(role);
}

// Super Admin can access every team's events.
// Other members can access only events belonging to their own team.
export function canAccessTeamEvent(
  memberTeamId: string | null | undefined,
  eventTeamId: string | null | undefined,
  tags: string[] = []
): boolean {
  if (hasRole(tags, 'super_admin')) {
    return true;
  }

  if (!memberTeamId || !eventTeamId) {
    return false;
  }

  return memberTeamId === eventTeamId;
}

// Team Leads have the same event permissions as other team members.
// Team ownership, rather than the member's designation, controls access.
export function canManageTeamEvent(
  memberTeamId: string | null | undefined,
  eventTeamId: string | null | undefined,
  tags: string[] = []
): boolean {
  return canAccessTeamEvent(memberTeamId, eventTeamId, tags);
}
