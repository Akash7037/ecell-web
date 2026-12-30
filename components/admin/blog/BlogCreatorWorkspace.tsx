'use client';

import { useState, useEffect, useRef } from 'react';
import {
  BookOpenIcon,
  PlusIcon,
  EyeIcon,
  Loader2Icon,
  CheckCircle2Icon,
  AlertCircleIcon,
  ArrowLeftIcon,
  CodeIcon,
  Image as ImageIcon,
  UploadIcon,
  FileTextIcon,
  SparklesIcon,
  XIcon,
  UsersIcon,
  BoldIcon,
  ItalicIcon,
  UnderlineIcon,
  ListIcon,
  ListOrderedIcon,
  Link2Icon,
  Heading2Icon,
  Heading3Icon,
  TypeIcon,
  AlignLeftIcon,
  PanelTopIcon,
  PanelBottomIcon,
} from 'lucide-react';
import { NotificationBell } from './NotificationBell';
import {
  STATUS_CLASSES,
  STATUS_LABELS,
  type BlogMemberProfile,
  type BlogSubmission,
} from './types';

interface BlogCreatorWorkspaceProps {
  memberSession: {
    id: string;
    name: string;
    role: string;
    avatarUrl?: string;
    tags: string[];
  } | null | undefined;
}

type View = 'dashboard' | 'my-blogs' | 'compare' | 'editor' | 'submitted';

interface ComparisonResult {
  isDuplicate: boolean;
  matchTitle?: string | null;
  message: string;
  comparisonToken?: string;
  provider?: string;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function plainTextToHtml(text: string): string {
  const normalized = text.replace(/\r\n?/g, '\n');
  return normalized
    .split(/\n{2,}/)
    .map((paragraph) => `<p>${escapeHtml(paragraph).replace(/\n/g, '<br />')}</p>`)
    .join('\n');
}

function htmlToPlainText(html: string): string {
  if (typeof document === 'undefined') {
    return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  }
  const container = document.createElement('div');
  container.innerHTML = html;
  const blockTags = new Set([
    'P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
    'LI', 'BLOCKQUOTE', 'HEADER', 'FOOTER', 'TR', 'BR',
  ]);
  let out = '';
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      out += node.textContent || '';
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const element = node as HTMLElement;
    const tag = element.tagName;
    if (tag === 'BR') {
      out += '\n';
      return;
    }
    const isBlock = blockTags.has(tag);
    if (isBlock && out && !out.endsWith('\n')) out += '\n';
    element.childNodes.forEach(walk);
    if (isBlock && !out.endsWith('\n')) out += '\n';
  };
  container.childNodes.forEach(walk);
  return out.replace(/\n{3,}/g, '\n\n').replace(/[ \t]+\n/g, '\n').trim();
}

function htmlWithAttachedImages(html: string, images: string[]): string {
  const extra = images
    .filter((url) => !html.includes(`src="${url}"`))
    .map((url) => `<img src="${url}" alt="Blog image" />`);
  return extra.length ? `${html}\n${extra.join('\n')}` : html;
}

export function BlogCreatorWorkspace({ memberSession }: BlogCreatorWorkspaceProps) {
  const [profile, setProfile] = useState<BlogMemberProfile | null>(null);
  const [submissions, setSubmissions] = useState<BlogSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<View>('dashboard');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Stage 1: comparison form (only 3 fields)
  const [blogTitle, setBlogTitle] = useState('');
  const [shortDescription, setShortDescription] = useState('');
  const [comparing, setComparing] = useState(false);
  const [comparison, setComparison] = useState<ComparisonResult | null>(null);
  const [comparisonError, setComparisonError] = useState('');

  // Full editor
  const [contentHtml, setContentHtml] = useState('');
  const [plainText, setPlainText] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [writingMode, setWritingMode] = useState<'rich' | 'plain'>('rich');
  const [editorMode, setEditorMode] = useState<'write' | 'preview'>('write');
  const [previewing, setPreviewing] = useState<BlogSubmission | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draftId, setDraftId] = useState<string | null>(null);
  const richRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (writingMode === 'rich' && editorMode === 'write' && richRef.current) {
      if (richRef.current.innerHTML !== contentHtml) {
        richRef.current.innerHTML = contentHtml;
      }
    }
    // Only sync the contentEditable surface when switching modes/views.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [writingMode, editorMode]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const [meRes, subRes] = await Promise.all([
          fetch('/api/blog-module/me'),
          fetch('/api/blog-module/submissions'),
        ]);
        if (meRes.ok && active) {
          const me = await meRes.json();
          setProfile(me.member || null);
        }
        if (subRes.ok && active) {
          const sub = await subRes.json();
          setSubmissions(sub.submissions || []);
        }
      } catch {
        if (active) setError('Unable to load your blog workspace. Please refresh.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, []);

  const displayName = profile?.name || memberSession?.name || '';
  const displayAvatar = profile?.avatarUrl || memberSession?.avatarUrl || '';
  const displayBio = profile?.bio || '';

  const flashNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 5000);
  };

  const invalidateComparison = () => {
    setComparison(null);
    setComparisonError('');
  };

  // Every edit invalidates the previous comparison result.
  const handleTitleChange = (value: string) => {
    setBlogTitle(value);
    invalidateComparison();
  };
  const handleDescriptionChange = (value: string) => {
    setShortDescription(value);
    invalidateComparison();
  };

  const handleCompare = async (e: React.FormEvent) => {
    e.preventDefault();
    invalidateComparison();
    setError('');
    if (!blogTitle.trim() || !shortDescription.trim()) {
      setComparisonError('Please enter both a blog title and a short description.');
      return;
    }
    setComparing(true);
    try {
      const res = await fetch('/api/blog-module/compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: blogTitle.trim(),
          shortDescription: shortDescription.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || data.success === false || typeof data.isDuplicate !== 'boolean') {
        setComparisonError(
          data.error ||
            'AI comparison could not be completed. You cannot continue until a successful comparison.'
        );
        return;
      }
      setComparison({
        isDuplicate: Boolean(data.isDuplicate),
        matchTitle: data.matchTitle || null,
        message: data.message,
        comparisonToken: data.comparisonToken,
        provider: data.provider,
      });
    } catch {
      setComparisonError(
        'AI service unavailable. Your submission has not been verified as duplicate-free; please try again.'
      );
    } finally {
      setComparing(false);
    }
  };

  const handleContinueToWrite = () => {
    if (!comparison || comparison.isDuplicate || !comparison.comparisonToken) return;
    setError('');
    setView('editor');
  };

  const syncRichChanges = () => {
    if (!richRef.current) return;
    const html = richRef.current.innerHTML;
    setContentHtml(html);
    setPlainText(htmlToPlainText(html));
  };

  const execRichCommand = (command: string, value?: string) => {
    richRef.current?.focus();
    document.execCommand(command, false, value);
    syncRichChanges();
  };

  const insertRichMarkup = (markup: string) => {
    if (writingMode === 'rich' && editorMode === 'write' && richRef.current) {
      richRef.current.focus();
      document.execCommand('insertHTML', false, markup);
      syncRichChanges();
    } else {
      setContentHtml((prev) => `${prev}\n${markup}\n`);
    }
  };

  const handleAddLink = () => {
    const url = window.prompt('Enter a link URL (https://...)');
    if (!url || !url.trim()) return;
    execRichCommand('createLink', url.trim());
  };

  const handleImageUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    setError('');
    try {
      const uploaded: string[] = [];
      for (const file of Array.from(files)) {
        const fd = new FormData();
        fd.append('file', file);
        const res = await fetch('/api/upload', { method: 'POST', body: fd });
        const data = await res.json();
        if (!res.ok || !data.url) {
          throw new Error(data.error || `Failed to upload ${file.name}`);
        }
        uploaded.push(data.url);
      }
      setImages((prev) => [...prev, ...uploaded]);
      const markup = uploaded.map((url) => `<img src="${url}" alt="Blog image" />`).join('\n');
      insertRichMarkup(markup);
      flashNotice(`${uploaded.length} image${uploaded.length !== 1 ? 's' : ''} uploaded.`);
    } catch (err: any) {
      setError(err?.message || 'Image upload failed.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAddImageUrl = () => {
    const url = window.prompt('Enter an image URL (https://...)');
    if (!url || !url.trim()) return;
    const clean = url.trim();
    setImages((prev) => [...prev, clean]);
    insertRichMarkup(`<img src="${clean}" alt="Blog image" />`);
  };

  const handlePlainTextChange = (value: string) => {
    setPlainText(value);
    setContentHtml(htmlWithAttachedImages(plainTextToHtml(value), images));
  };

  const switchWritingMode = (mode: 'rich' | 'plain') => {
    if (mode === writingMode) return;
    setWritingMode(mode);
    setEditorMode('write');
  };

  const handleSaveSubmission = async (status: 'draft' | 'pending_verification') => {
    setError('');
    if (!comparison?.comparisonToken) {
      setError('No successful comparison result. Please start a new blog from Upload New Blog.');
      return;
    }
    if (!contentHtml.trim()) {
      setError('Please write your blog content before saving.');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/blog-module/submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(draftId ? { submissionId: draftId } : {}),
          title: blogTitle.trim(),
          shortDescription: shortDescription.trim(),
          contentHtml: contentHtml.trim(),
          images,
          status,
          comparisonToken: comparison.comparisonToken,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || 'Failed to save your blog.');
        return;
      }
      const saved: BlogSubmission = data.submission;
      setSubmissions((prev) => [
        saved,
        ...prev.filter((s) => s.id !== saved.id),
      ]);
      setDraftId(saved.id);

      if (status === 'pending_verification') {
        setView('submitted');
      } else {
        flashNotice('Draft saved.');
      }
    } catch {
      setError('Network error while saving your blog.');
    } finally {
      setSaving(false);
    }
  };

  const startNewBlog = () => {
    setBlogTitle('');
    setShortDescription('');
    setContentHtml('');
    setPlainText('');
    setImages([]);
    setComparison(null);
    setComparisonError('');
    setError('');
    setDraftId(null);
    setWritingMode('rich');
    setEditorMode('write');
    setView('compare');
  };

  const mySubmissions = submissions.filter((s) => s.authorId === (profile?.id || memberSession?.id));

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-paper-muted pb-5">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-vermilion/10 flex items-center justify-center text-vermilion">
            <BookOpenIcon size={16} />
          </div>
          <div>
            <h2 className="font-headline text-xl font-bold text-ink">Blog Posts</h2>
            <p className="font-mono text-[10px] uppercase tracking-widest text-ink-light">
              Blog Creator Portal
            </p>
          </div>
        </div>
        <NotificationBell />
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
          Loading your blog workspace...
        </div>
      ) : view === 'dashboard' ? (
        <div className="border border-paper-muted rounded-sm bg-paper p-6 sm:p-8">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5">
            <div className="w-16 h-16 rounded-full bg-paper-light border border-paper-muted overflow-hidden shrink-0 flex items-center justify-center text-ink-light">
              {displayAvatar ? (
                <img src={displayAvatar} alt={displayName} className="w-full h-full object-cover" />
              ) : (
                <UsersIcon size={26} />
              )}
            </div>
            <div className="min-w-0">
              <p className="font-mono text-[10px] uppercase tracking-widest text-ink-light mb-1">
                Welcome back
              </p>
              <h3 className="font-headline text-2xl font-bold text-ink">{displayName}</h3>
              {profile?.role && <p className="text-xs text-ink-muted mt-0.5">{profile.role}</p>}
              {displayBio && (
                <p className="text-xs text-ink-muted mt-2 max-w-2xl leading-relaxed">{displayBio}</p>
              )}
            </div>
          </div>

          <div className="mt-8 flex flex-wrap gap-3 pt-6 border-t border-paper-muted">
            <button
              type="button"
              onClick={() => setView('my-blogs')}
              className="flex items-center gap-2 bg-paper text-ink border border-paper-muted text-xs font-semibold px-5 py-2.5 rounded-sm hover:bg-paper-light transition-colors"
            >
              <FileTextIcon size={14} /> View Your Blogs
            </button>
            <button
              type="button"
              onClick={startNewBlog}
              className="flex items-center gap-2 bg-[#C2410C] text-white text-xs font-semibold px-5 py-2.5 rounded-sm hover:bg-vermilion/90 transition-colors"
            >
              <PlusIcon size={14} /> Upload New Blog
            </button>
          </div>
        </div>
      ) : view === 'my-blogs' ? (
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => setView('dashboard')}
              className="inline-flex items-center gap-1.5 text-xs font-mono text-ink-muted hover:text-ink"
            >
              <ArrowLeftIcon size={13} /> Back to Dashboard
            </button>
            <button
              type="button"
              onClick={startNewBlog}
              className="flex items-center gap-2 bg-[#C2410C] text-white text-xs font-semibold px-4 py-2 rounded-sm"
            >
              <PlusIcon size={13} /> Upload New Blog
            </button>
          </div>

          <h3 className="font-headline text-xl font-bold text-ink">Your Blogs</h3>

          {mySubmissions.length === 0 ? (
            <div className="py-14 text-center border border-dashed border-paper-muted rounded-sm bg-paper-light/40">
              <BookOpenIcon className="mx-auto h-8 w-8 text-ink-light mb-3" />
              <p className="text-sm text-ink-muted font-mono">
                You haven&apos;t submitted any blogs yet.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-paper-muted border border-paper-muted rounded-sm bg-paper">
              {mySubmissions.map((s) => {
                const canPreview = s.status === 'approved' || s.status === 'published';
                return (
                  <div
                    key={s.id}
                    onClick={() => {
                      if (canPreview) setPreviewing(s);
                    }}
                    className={`p-4 sm:p-5 ${canPreview ? 'cursor-pointer hover:bg-paper-light' : ''}`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 mb-1.5">
                          <span
                            className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${STATUS_CLASSES[s.status]}`}
                          >
                            {STATUS_LABELS[s.status]}
                          </span>
                          <span className="font-mono text-[11px] text-ink-light">
                            {new Date(s.submittedAt || s.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                        <h4 className="font-headline text-base font-bold text-ink">{s.title}</h4>
                        <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                          {s.shortDescription}
                        </p>
                        {s.status === 'rejected' && s.rejectionReason && (
                          <div className="mt-3 p-2.5 bg-red-50 border border-red-200 rounded-sm text-xs text-red-800">
                            <strong className="font-semibold">Rejection reason:</strong>{' '}
                            {s.rejectionReason}
                          </div>
                        )}
                        {s.status === 'approved' && (
                          <p className="mt-2 text-[11px] font-mono text-emerald-700">
                            Approved — click to read your full blog.
                          </p>
                        )}
                        {s.status === 'published' && (
                          <p className="mt-2 text-[11px] font-mono text-sky-700">
                            Published — now live on the public blog portal.
                          </p>
                        )}
                        {canPreview && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setPreviewing(s);
                            }}
                            className="mt-2 inline-flex items-center gap-1.5 text-xs font-mono text-vermilion hover:underline"
                          >
                            <EyeIcon size={12} /> View Full Blog
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : view === 'compare' ? (
        <div className="space-y-5">
          <button
            type="button"
            onClick={() => setView('dashboard')}
            className="inline-flex items-center gap-1.5 text-xs font-mono text-ink-muted hover:text-ink"
          >
            <ArrowLeftIcon size={13} /> Back to Dashboard
          </button>

          <div>
            <h3 className="font-headline text-xl font-bold text-ink">Upload New Blog</h3>
            <p className="text-xs text-ink-muted mt-1">
              First, check whether your topic is already covered by a published blog.
            </p>
          </div>

          <form
            onSubmit={handleCompare}
            className="border border-paper-muted rounded-sm bg-paper p-6 space-y-5 max-w-2xl"
          >
            <div>
              <label className="block text-xs font-semibold text-ink mb-1.5">Blogger Name</label>
              <input
                type="text"
                readOnly
                value={displayName}
                className="w-full border border-paper-muted bg-paper-light rounded-sm px-3 py-2 text-xs text-ink-muted cursor-not-allowed font-medium"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink mb-1.5">
                Blog Title <span className="text-vermilion">*</span>
              </label>
              <input
                type="text"
                value={blogTitle}
                onChange={(e) => handleTitleChange(e.target.value)}
                placeholder="Enter your blog title"
                className="w-full border border-paper-muted bg-paper rounded-sm px-3 py-2 text-xs text-ink focus:outline-none focus:border-ink"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink mb-1.5">
                Short Description <span className="text-vermilion">*</span>
              </label>
              <textarea
                rows={3}
                value={shortDescription}
                onChange={(e) => handleDescriptionChange(e.target.value)}
                placeholder="A brief summary of your blog topic"
                className="w-full border border-paper-muted bg-paper rounded-sm px-3 py-2 text-xs text-ink focus:outline-none focus:border-ink"
              />
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="submit"
                disabled={comparing}
                className="flex items-center gap-2 bg-[#C2410C] text-white text-xs font-semibold px-5 py-2.5 rounded-sm disabled:opacity-50"
              >
                {comparing ? (
                  <Loader2Icon size={14} className="animate-spin" />
                ) : (
                  <SparklesIcon size={14} />
                )}
                {comparing ? 'Comparing with published blogs...' : 'Compare with Existing Blogs'}
              </button>
            </div>
          </form>

          {comparisonError && (
            <div className="flex items-start gap-2 p-4 border border-red-200 bg-red-50 rounded-sm text-xs text-red-800 max-w-2xl">
              <AlertCircleIcon size={15} className="shrink-0 mt-0.5" />
              <span>{comparisonError}</span>
            </div>
          )}

          {comparison && (
            <div
              className={`p-5 rounded-sm border max-w-2xl ${
                comparison.isDuplicate
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-900'
              }`}
            >
              <p className="flex items-start gap-2 text-sm font-semibold">
                {comparison.isDuplicate ? (
                  <AlertCircleIcon size={16} className="shrink-0 mt-0.5" />
                ) : (
                  <CheckCircle2Icon size={16} className="shrink-0 mt-0.5" />
                )}
                {comparison.message}
              </p>
              {comparison.isDuplicate && comparison.matchTitle && (
                <p className="text-xs mt-2 pl-6">
                  Matching published blog: <strong>{comparison.matchTitle}</strong>
                </p>
              )}
              {comparison.isDuplicate && (
                <p className="text-xs mt-2 pl-6 opacity-80">
                  Edit the title or short description above and compare again.
                </p>
              )}
              {!comparison.isDuplicate && comparison.comparisonToken && (
                <button
                  type="button"
                  onClick={handleContinueToWrite}
                  className="mt-4 ml-6 flex items-center gap-2 bg-ink text-paper text-xs font-semibold px-5 py-2.5 rounded-sm"
                >
                  <FileTextIcon size={14} /> Continue to Write Blog
                </button>
              )}
            </div>
          )}
        </div>
      ) : view === 'editor' ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-paper-muted pb-4">
            <button
              type="button"
              onClick={() => setView('compare')}
              className="inline-flex items-center gap-1.5 text-xs font-mono text-ink-muted hover:text-ink"
            >
              <ArrowLeftIcon size={13} /> Back to Topic Check
            </button>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 bg-paper border border-paper-muted p-0.5 rounded text-xs">
                <button
                  type="button"
                  onClick={() => switchWritingMode('rich')}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded ${
                    writingMode === 'rich' ? 'bg-ink text-paper font-semibold' : 'text-ink-muted'
                  }`}
                >
                  <TypeIcon size={12} /> Rich Text
                </button>
                <button
                  type="button"
                  onClick={() => switchWritingMode('plain')}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded ${
                    writingMode === 'plain' ? 'bg-ink text-paper font-semibold' : 'text-ink-muted'
                  }`}
                >
                  <AlignLeftIcon size={12} /> Plain Text
                </button>
              </div>
              <div className="flex items-center gap-1 bg-paper border border-paper-muted p-0.5 rounded text-xs">
                <button
                  type="button"
                  onClick={() => setEditorMode('write')}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded ${
                    editorMode === 'write' ? 'bg-ink text-paper font-semibold' : 'text-ink-muted'
                  }`}
                >
                  <CodeIcon size={12} /> Write
                </button>
                <button
                  type="button"
                  onClick={() => setEditorMode('preview')}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded ${
                    editorMode === 'preview' ? 'bg-ink text-paper font-semibold' : 'text-ink-muted'
                  }`}
                >
                  <EyeIcon size={12} /> Preview
                </button>
              </div>
            </div>
          </div>

          <div className="border border-paper-muted rounded-sm bg-paper p-4">
            <p className="font-mono text-[10px] uppercase tracking-widest text-ink-light mb-1">
              Blog Title
            </p>
            <p className="font-headline text-lg font-bold text-ink">{blogTitle}</p>
            <p className="text-xs text-ink-muted mt-1">{shortDescription}</p>
          </div>

          <div className="border border-paper-muted rounded-sm bg-paper overflow-hidden">
            {editorMode === 'write' && (
              <div className="flex flex-wrap items-center gap-1 px-3 py-2 bg-paper-light border-b border-paper-muted">
                {writingMode === 'rich' ? (
                  <>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => execRichCommand('formatBlock', '<p>')}
                      title="Paragraph"
                      className="p-1.5 text-ink hover:bg-paper border border-transparent hover:border-paper-muted rounded"
                    >
                      <AlignLeftIcon size={13} />
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => execRichCommand('formatBlock', '<h2>')}
                      title="Heading"
                      className="p-1.5 text-ink hover:bg-paper border border-transparent hover:border-paper-muted rounded"
                    >
                      <Heading2Icon size={13} />
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => execRichCommand('formatBlock', '<h3>')}
                      title="Subheading"
                      className="p-1.5 text-ink hover:bg-paper border border-transparent hover:border-paper-muted rounded"
                    >
                      <Heading3Icon size={13} />
                    </button>
                    <span className="mx-1 text-paper-muted">|</span>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => execRichCommand('bold')}
                      title="Bold"
                      className="p-1.5 text-ink hover:bg-paper border border-transparent hover:border-paper-muted rounded"
                    >
                      <BoldIcon size={13} />
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => execRichCommand('italic')}
                      title="Italic"
                      className="p-1.5 text-ink hover:bg-paper border border-transparent hover:border-paper-muted rounded"
                    >
                      <ItalicIcon size={13} />
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => execRichCommand('underline')}
                      title="Underline"
                      className="p-1.5 text-ink hover:bg-paper border border-transparent hover:border-paper-muted rounded"
                    >
                      <UnderlineIcon size={13} />
                    </button>
                    <span className="mx-1 text-paper-muted">|</span>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => execRichCommand('insertUnorderedList')}
                      title="Bulleted list"
                      className="p-1.5 text-ink hover:bg-paper border border-transparent hover:border-paper-muted rounded"
                    >
                      <ListIcon size={13} />
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => execRichCommand('insertOrderedList')}
                      title="Numbered list"
                      className="p-1.5 text-ink hover:bg-paper border border-transparent hover:border-paper-muted rounded"
                    >
                      <ListOrderedIcon size={13} />
                    </button>
                    <span className="mx-1 text-paper-muted">|</span>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => execRichCommand('formatBlock', '<header>')}
                      title="Header block"
                      className="p-1.5 text-ink hover:bg-paper border border-transparent hover:border-paper-muted rounded"
                    >
                      <PanelTopIcon size={13} />
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => execRichCommand('formatBlock', '<footer>')}
                      title="Footer block"
                      className="p-1.5 text-ink hover:bg-paper border border-transparent hover:border-paper-muted rounded"
                    >
                      <PanelBottomIcon size={13} />
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={handleAddLink}
                      title="Insert hyperlink"
                      className="p-1.5 text-ink hover:bg-paper border border-transparent hover:border-paper-muted rounded"
                    >
                      <Link2Icon size={13} />
                    </button>
                    <span className="mx-1 text-paper-muted">|</span>
                  </>
                ) : (
                  <span className="font-mono text-[10px] uppercase text-ink-light mr-2">
                    Plain text — line breaks and paragraphs are preserved
                  </span>
                )}
                <input
                  type="file"
                  ref={fileInputRef}
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  multiple
                  onChange={(e) => handleImageUpload(e.target.files)}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-1 px-2 py-1 text-[11px] font-mono bg-paper border border-paper-muted rounded text-ink hover:border-ink disabled:opacity-50"
                >
                  {uploading ? <Loader2Icon size={11} className="animate-spin" /> : <UploadIcon size={11} />}
                  Upload Images
                </button>
                <button
                  type="button"
                  onClick={handleAddImageUrl}
                  className="flex items-center gap-1 px-2 py-1 text-[11px] font-mono bg-paper border border-paper-muted rounded text-ink hover:border-ink"
                >
                  <ImageIcon size={11} /> Image URL
                </button>
              </div>
            )}

            {editorMode === 'write' && writingMode === 'rich' ? (
              <div
                ref={richRef}
                contentEditable
                suppressContentEditableWarning
                onInput={syncRichChanges}
                onBlur={syncRichChanges}
                data-placeholder="Write your complete blog here with headings, formatting, lists, links and images..."
                className="blog-prose min-h-[380px] max-h-[550px] overflow-y-auto p-6 focus:outline-none"
              />
            ) : editorMode === 'write' ? (
              <div className="p-3">
                <textarea
                  ref={textareaRef}
                  rows={18}
                  value={plainText}
                  onChange={(e) => handlePlainTextChange(e.target.value)}
                  placeholder="Write your blog in plain text. Blank lines create new paragraphs..."
                  className="w-full text-xs text-ink bg-transparent focus:outline-none resize-y leading-relaxed"
                />
              </div>
            ) : (
              <div className="p-6 bg-paper-light max-h-[550px] overflow-y-auto">
                <div className="max-w-2xl mx-auto">
                  <p className="font-mono text-[10px] text-ink-light uppercase tracking-widest mb-4">
                    Preview of your blog
                  </p>
                  <div className="blog-prose" dangerouslySetInnerHTML={{ __html: contentHtml }} />
                </div>
              </div>
            )}
          </div>

          {images.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {images.map((url, i) => (
                <div key={`${url}-${i}`} className="relative w-20 h-20 border border-paper-muted rounded-sm overflow-hidden bg-paper-light">
                  <img src={url} alt={`Uploaded ${i + 1}`} className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => {
                      setImages((prev) => prev.filter((_, idx) => idx !== i));
                      setContentHtml((prev) => prev.replace(`<img src="${url}" alt="Blog image" />`, ''));
                    }}
                    className="absolute top-0 right-0 bg-ink/70 text-white p-0.5"
                    aria-label="Remove image"
                  >
                    <XIcon size={10} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-paper-muted">
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSaveSubmission('draft')}
              className="px-4 py-2 border border-paper-muted text-xs font-semibold text-ink-muted hover:text-ink rounded-sm disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Draft'}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSaveSubmission('pending_verification')}
              className="flex items-center gap-2 bg-[#C2410C] text-white text-xs font-semibold px-5 py-2 rounded-sm disabled:opacity-50"
            >
              {saving && <Loader2Icon size={12} className="animate-spin" />}
              Send for Review
            </button>
          </div>
        </div>
      ) : view === 'submitted' ? (
        <div className="border border-emerald-300 bg-emerald-50/80 rounded-sm p-8 text-center max-w-xl mx-auto">
          <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-4">
            <CheckCircle2Icon size={26} />
          </div>
          <h3 className="font-headline text-xl font-bold text-ink mb-2">Submitted for Review</h3>
          <p className="text-sm text-ink-muted leading-relaxed">
            Your blog has been successfully submitted for verification.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => setView('my-blogs')}
              className="bg-ink text-paper text-xs font-semibold px-5 py-2.5 rounded-sm"
            >
              View Your Blogs
            </button>
            <button
              type="button"
              onClick={startNewBlog}
              className="border border-paper-muted bg-paper text-ink text-xs font-semibold px-4 py-2.5 rounded-sm"
            >
              Upload Another Blog
            </button>
          </div>
        </div>
      ) : null}

      {previewing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/60 backdrop-blur-xs">
          <div className="bg-paper border border-paper-muted rounded-sm max-w-3xl w-full max-h-[88vh] flex flex-col shadow-xl">
            <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-paper-muted">
              <div className="min-w-0">
                <p className="font-mono text-[10px] uppercase tracking-widest text-ink-light">
                  Your Blog · {STATUS_LABELS[previewing.status]}
                </p>
                <h3 className="font-headline text-lg font-bold text-ink mt-0.5">{previewing.title}</h3>
                <p className="text-xs text-ink-muted mt-1">
                  {new Date(previewing.submittedAt || previewing.createdAt).toLocaleDateString()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewing(null)}
                className="text-ink-light hover:text-ink p-1"
                aria-label="Close"
              >
                <XIcon size={18} />
              </button>
            </div>

            <div className="overflow-y-auto px-6 py-5">
              <p className="text-sm text-ink-muted leading-relaxed mb-6 border-b border-paper-muted pb-4">
                {previewing.shortDescription}
              </p>
              <div className="blog-prose" dangerouslySetInnerHTML={{ __html: previewing.contentHtml }} />
              {previewing.images.length > 0 && (
                <div className="mt-8 pt-5 border-t border-paper-muted">
                  <p className="font-mono text-[10px] uppercase tracking-widest text-ink-light mb-3">
                    Attached Images
                  </p>
                  <div className="flex flex-wrap gap-3">
                    {previewing.images.map((url, i) => (
                      <img
                        key={`${url}-${i}`}
                        src={url}
                        alt={`Blog image ${i + 1}`}
                        className="w-28 h-28 object-cover rounded-sm border border-paper-muted bg-paper-light"
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>

            {previewing.status === 'published' && previewing.publishedSlug && (
              <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-paper-muted">
                <a
                  href={`/blog/${previewing.publishedSlug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 bg-sky-700 text-white px-5 py-2 text-xs font-semibold rounded-sm"
                >
                  <EyeIcon size={13} /> View Public Blog
                </a>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
