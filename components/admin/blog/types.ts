export type BlogSubmissionStatus =
  | 'draft'
  | 'pending_verification'
  | 'approved'
  | 'rejected'
  | 'published';

export interface BlogMemberProfile {
  id: string;
  name: string;
  role: string;
  avatarUrl: string;
  bio: string;
  tags: string[];
}

export interface BlogSubmission {
  id: string;
  authorId: string;
  bloggerName: string;
  title: string;
  shortDescription: string;
  contentHtml: string;
  images: string[];
  status: BlogSubmissionStatus;
  comparisonToken?: string | null;
  verifierId?: string | null;
  verificationDate?: string | null;
  rejectionReason?: string | null;
  publishedAt?: string | null;
  publishedSlug?: string | null;
  submittedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MemberNotification {
  id: string;
  memberId: string;
  type: 'submission' | 'approved' | 'rejected' | 'published';
  title: string;
  message: string;
  submissionId: string | null;
  isRead: boolean;
  createdAt: string;
}

export const STATUS_LABELS: Record<BlogSubmissionStatus, string> = {
  draft: 'Draft',
  pending_verification: 'Pending Verification',
  approved: 'Approved',
  rejected: 'Rejected',
  published: 'Published',
};

export const STATUS_CLASSES: Record<BlogSubmissionStatus, string> = {
  draft: 'bg-paper-light text-ink-muted border-paper-muted',
  pending_verification: 'bg-amber-50 text-amber-800 border-amber-200',
  approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  rejected: 'bg-red-50 text-red-700 border-red-200',
  published: 'bg-sky-50 text-sky-700 border-sky-200',
};
