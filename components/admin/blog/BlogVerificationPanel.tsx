'use client';

import { useState, useEffect } from 'react';
import {
  ShieldCheckIcon,
  EyeIcon,
  CheckCircle2Icon,
  XCircleIcon,
  Loader2Icon,
  AlertCircleIcon,
  XIcon,
  FileTextIcon,
} from 'lucide-react';
import {
  STATUS_CLASSES,
  STATUS_LABELS,
  type BlogSubmission,
} from './types';

type Filter = 'pending_verification' | 'approved' | 'published' | 'rejected' | 'all';

export function BlogVerificationPanel() {
  const [submissions, setSubmissions] = useState<BlogSubmission[]>([]);
  const [filter, setFilter] = useState<Filter>('pending_verification');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [viewing, setViewing] = useState<BlogSubmission | null>(null);
  const [rejecting, setRejecting] = useState<BlogSubmission | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/blog-module/submissions?scope=verification');
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Unable to load blog verification queue.');
        return;
      }
      setSubmissions(data.submissions || []);
    } catch {
      setError('Network error while loading submissions.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const flashNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 5000);
  };

  const handlePublish = async (submission: BlogSubmission) => {
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch(`/api/blog-module/submissions/${submission.id}/publish`, {
        method: 'POST',
      });
      let data: any = null;
      try {
        data = await res.json();
      } catch {
        setError('Publishing failed: the server returned an unexpected response.');
        return;
      }
      if (!res.ok || !data.success) {
        setError(data.error || 'Failed to publish blog.');
        return;
      }
      const updated: BlogSubmission = data.submission;
      setSubmissions((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      setViewing(null);
      flashNotice('Blog published to the public portal; author notified.');
    } catch {
      setError('Network error while publishing blog.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReview = async (submission: BlogSubmission, action: 'approve' | 'reject', reason?: string) => {
    setSubmitting(true);
    setError('');
    try {
      const res = await fetch(`/api/blog-module/submissions/${submission.id}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...(action === 'reject' ? { rejectionReason: reason } : {}) }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || 'Failed to review submission.');
        return;
      }
      const updated: BlogSubmission = data.submission;
      setSubmissions((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      setViewing(null);
      setRejecting(null);
      setRejectionReason('');
      flashNotice(
        action === 'approve'
          ? 'Blog approved and author notified.'
          : 'Blog rejected with reason; author notified.'
      );
    } catch {
      setError('Network error while reviewing submission.');
    } finally {
      setSubmitting(false);
    }
  };

  const visible = filter === 'all'
    ? submissions
    : submissions.filter((s) => s.status === filter);
  const pendingCount = submissions.filter((s) => s.status === 'pending_verification').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-paper-muted pb-5">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-amber-50 flex items-center justify-center text-amber-700">
            <ShieldCheckIcon size={16} />
          </div>
          <div>
            <h2 className="font-headline text-xl font-bold text-ink">Blog Verification</h2>
            <p className="font-mono text-[10px] uppercase tracking-widest text-ink-light">
              {pendingCount} pending submission{pendingCount !== 1 ? 's' : ''}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 bg-paper border border-paper-muted p-0.5 rounded text-xs">
          {(['pending_verification', 'approved', 'published', 'rejected', 'all'] as Filter[]).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`px-2.5 py-1 rounded font-mono text-[11px] ${
                filter === f ? 'bg-ink text-paper font-semibold' : 'text-ink-muted hover:text-ink'
              }`}
            >
              {f === 'pending_verification'
                ? 'Pending'
                : f === 'all'
                ? 'All'
                : STATUS_LABELS[f]}
            </button>
          ))}
        </div>
      </div>

      {notice && (
        <p className="flex items-center gap-1.5 text-xs text-emerald-700 font-mono bg-emerald-50 border border-emerald-200 rounded-sm px-3 py-2">
          <CheckCircle2Icon size={14} /> {notice}
        </p>
      )}
      {error && (
        <p className="flex items-center gap-1.5 text-xs text-vermilion font-mono bg-vermilion/5 border border-vermilion/20 rounded-sm px-3 py-2">
          <AlertCircleIcon size={14} /> {error}
        </p>
      )}

      {loading ? (
        <div className="py-14 text-center text-xs text-ink-muted font-mono">
          <Loader2Icon size={16} className="animate-spin inline-block mr-2" />
          Loading verification queue...
        </div>
      ) : visible.length === 0 ? (
        <div className="py-14 text-center border border-dashed border-paper-muted rounded-sm bg-paper-light/40">
          <FileTextIcon className="mx-auto h-8 w-8 text-ink-light mb-3" />
          <p className="text-sm text-ink-muted font-mono">No blog submissions in this view.</p>
        </div>
      ) : (
        <div className="divide-y divide-paper-muted border border-paper-muted rounded-sm bg-paper">
          {visible.map((s) => (
            <div key={s.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 mb-1.5">
                  <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${STATUS_CLASSES[s.status]}`}>
                    {STATUS_LABELS[s.status]}
                  </span>
                  <span className="font-mono text-[11px] text-ink-light">
                    {new Date(s.submittedAt || s.createdAt).toLocaleDateString()}
                  </span>
                </div>
                <h4 className="font-headline text-base font-bold text-ink">{s.title}</h4>
                <p className="text-xs text-ink-muted mt-0.5 line-clamp-2">{s.shortDescription}</p>
                <p className="font-mono text-[11px] text-ink-light mt-1">
                  By <strong className="text-ink font-semibold">{s.bloggerName}</strong>
                </p>
                {s.status === 'rejected' && s.rejectionReason && (
                  <p className="text-[11px] text-red-800 mt-1">Reason: {s.rejectionReason}</p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setViewing(s)}
                  className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-mono border border-paper-muted rounded hover:bg-paper-light text-ink"
                >
                  <EyeIcon size={12} /> View Blog
                </button>
                {s.status === 'pending_verification' && (
                  <>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleReview(s, 'approve')}
                      className="flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-emerald-700 text-white rounded-sm hover:bg-emerald-800 disabled:opacity-50"
                    >
                      <CheckCircle2Icon size={12} /> Approve
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => {
                        setRejecting(s);
                        setRejectionReason('');
                      }}
                      className="flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-vermilion text-white rounded-sm hover:bg-vermilion/90 disabled:opacity-50"
                    >
                      <XCircleIcon size={12} /> Reject
                    </button>
                  </>
                )}
                {s.status === 'approved' && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handlePublish(s)}
                    className="flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-sky-700 text-white rounded-sm hover:bg-sky-800 disabled:opacity-50"
                  >
                    <CheckCircle2Icon size={12} /> Publish to Public Portal
                  </button>
                )}
                {s.status === 'published' && s.publishedSlug && (
                  <a
                    href={`/blog/${s.publishedSlug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-mono border border-sky-200 bg-sky-50 text-sky-700 rounded-sm hover:bg-sky-100"
                  >
                    <EyeIcon size={12} /> View Public Blog
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* View Full Blog Modal */}
      {viewing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/60 backdrop-blur-xs">
          <div className="bg-paper border border-paper-muted rounded-sm max-w-3xl w-full max-h-[88vh] flex flex-col shadow-xl">
            <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-paper-muted">
              <div className="min-w-0">
                <p className="font-mono text-[10px] uppercase tracking-widest text-ink-light">
                  Blog Submission · {STATUS_LABELS[viewing.status]}
                </p>
                <h3 className="font-headline text-lg font-bold text-ink mt-0.5">{viewing.title}</h3>
                <p className="text-xs text-ink-muted mt-1">
                  By <strong>{viewing.bloggerName}</strong> ·{' '}
                  {new Date(viewing.submittedAt || viewing.createdAt).toLocaleDateString()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewing(null)}
                className="text-ink-light hover:text-ink p-1"
                aria-label="Close"
              >
                <XIcon size={18} />
              </button>
            </div>

            <div className="overflow-y-auto px-6 py-5">
              <p className="text-sm text-ink-muted leading-relaxed mb-6 border-b border-paper-muted pb-4">
                {viewing.shortDescription}
              </p>
              <div className="blog-prose" dangerouslySetInnerHTML={{ __html: viewing.contentHtml }} />
              {viewing.images.length > 0 && (
                <div className="mt-8 pt-5 border-t border-paper-muted">
                  <p className="font-mono text-[10px] uppercase tracking-widest text-ink-light mb-3">
                    Attached Images
                  </p>
                  <div className="flex flex-wrap gap-3">
                    {viewing.images.map((url, i) => (
                      <img
                        key={`${url}-${i}`}
                        src={url}
                        alt={`Submission image ${i + 1}`}
                        className="w-28 h-28 object-cover rounded-sm border border-paper-muted bg-paper-light"
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>

            {viewing.status === 'approved' && (
              <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-paper-muted">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handlePublish(viewing)}
                  className="flex items-center gap-1.5 bg-sky-700 text-white px-5 py-2 text-xs font-semibold rounded-sm disabled:opacity-50"
                >
                  <CheckCircle2Icon size={13} /> Publish to Public Portal
                </button>
              </div>
            )}

            {viewing.status === 'pending_verification' && (
              <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-paper-muted">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setRejecting(viewing);
                    setRejectionReason('');
                    setViewing(null);
                  }}
                  className="flex items-center gap-1.5 px-4 py-2 border border-vermilion text-vermilion text-xs font-semibold rounded-sm disabled:opacity-50"
                >
                  <XCircleIcon size={13} /> Reject
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleReview(viewing, 'approve')}
                  className="flex items-center gap-1.5 bg-emerald-700 text-white px-5 py-2 text-xs font-semibold rounded-sm disabled:opacity-50"
                >
                  <CheckCircle2Icon size={13} /> Approve
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Rejection Dialog */}
      {rejecting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/60 backdrop-blur-xs">
          <div className="bg-paper border border-paper-muted rounded-sm max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-headline text-lg font-bold text-ink">Reject Blog Submission</h3>
              <button
                type="button"
                onClick={() => setRejecting(null)}
                className="text-ink-light hover:text-ink"
                aria-label="Close"
              >
                <XIcon size={16} />
              </button>
            </div>
            <p className="text-xs text-ink-muted mb-4">
              Provide a clear reason. The author will be notified and can see this reason in their
              personal dashboard.
            </p>
            <textarea
              rows={4}
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="Enter the rejection reason..."
              className="w-full border border-paper-muted bg-paper rounded-sm px-3 py-2 text-xs text-ink focus:outline-none focus:border-ink"
            />
            <div className="flex items-center justify-end gap-2.5 mt-4 pt-3 border-t border-paper-muted">
              <button
                type="button"
                onClick={() => setRejecting(null)}
                className="px-4 py-2 border border-paper-muted text-xs font-semibold text-ink-muted hover:text-ink rounded-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting || !rejectionReason.trim()}
                onClick={() => handleReview(rejecting, 'reject', rejectionReason.trim())}
                className="flex items-center gap-1.5 bg-vermilion text-white px-5 py-2 text-xs font-semibold rounded-sm disabled:opacity-50"
              >
                {submitting && <Loader2Icon size={12} className="animate-spin" />}
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
