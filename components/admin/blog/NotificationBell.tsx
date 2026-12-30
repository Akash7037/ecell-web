'use client';

import { useEffect, useState } from 'react';
import { BellIcon, Loader2Icon, XIcon, CheckCircle2Icon } from 'lucide-react';
import type { MemberNotification } from './types';

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<MemberNotification[]>([]);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/blog-module/notifications');
      if (res.ok) {
        const data = await res.json();
        setNotifications(data.notifications || []);
      }
    } catch {
      // keep last known state
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (next) {
      await load();
      try {
        await fetch('/api/blog-module/notifications', { method: 'PATCH' });
        setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      } catch {}
    }
  };

  const unread = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-label="Blog notifications"
        className="relative flex items-center gap-1.5 px-2.5 py-1.5 border border-paper-muted rounded-sm text-ink-muted hover:text-ink hover:bg-paper-light transition-colors text-xs font-mono"
      >
        <BellIcon size={14} />
        {unread > 0 && (
          <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-vermilion text-white text-[9px] font-bold flex items-center justify-center">
            {unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 z-30 w-80 max-w-[85vw] bg-paper border border-paper-muted rounded-sm shadow-lg">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-paper-muted">
            <span className="text-xs font-semibold text-ink font-mono uppercase tracking-wider">
              Notifications
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-ink-light hover:text-ink"
              aria-label="Close notifications"
            >
              <XIcon size={14} />
            </button>
          </div>
          <div className="max-h-72 overflow-y-auto divide-y divide-paper-muted">
            {loading ? (
              <div className="py-6 text-center text-xs text-ink-muted font-mono">
                <Loader2Icon size={14} className="animate-spin inline-block mr-2" />
                Loading...
              </div>
            ) : notifications.length === 0 ? (
              <div className="py-6 text-center text-xs text-ink-muted font-mono">
                No notifications yet.
              </div>
            ) : (
              notifications.map((n) => (
                <div key={n.id} className="px-4 py-3">
                  <div className="flex items-start gap-2">
                    <CheckCircle2Icon
                      size={14}
                      className={`shrink-0 mt-0.5 ${
                        n.type === 'rejected' ? 'text-vermilion' : 'text-emerald-600'
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-ink">{n.title}</p>
                      <p className="text-[11px] text-ink-muted mt-0.5 leading-relaxed whitespace-pre-wrap">
                        {n.message}
                      </p>
                      <p className="font-mono text-[10px] text-ink-light mt-1">
                        {new Date(n.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
