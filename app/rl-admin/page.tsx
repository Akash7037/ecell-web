'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AdminDashboard, type RlMemberSession } from '@/components/admin/AdminDashboard';
import { getAllowedTabsForRoles } from '@/lib/roles';
import { Loader2Icon } from 'lucide-react';

export default function RlAdminPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<RlMemberSession | null>(null);

  useEffect(() => {
    fetch('/api/rl-auth')
      .then((res) => res.json())
      .then((data) => {
        if (!data?.authenticated || !data?.member) {
          router.replace('/rl-admin/login');
          return;
        }
        setSession(data.member);
        setLoading(false);
      })
      .catch(() => {
        router.replace('/rl-admin/login');
      });
  }, [router]);

  const handleLogout = async () => {
    await fetch('/api/rl-auth', { method: 'DELETE' });
    router.replace('/rl-admin/login');
  };

  if (loading || !session) {
    return (
      <div className="min-h-screen bg-paper flex items-center justify-center">
        <div className="flex items-center gap-2 text-xs font-mono text-ink-muted">
          <Loader2Icon size={14} className="animate-spin" />
          Loading your role portal...
        </div>
      </div>
    );
  }

  const allowedTabs = getAllowedTabsForRoles(session.tags);

  return (
    <AdminDashboard
      allowedTabs={allowedTabs}
      memberSession={session}
      onLogout={handleLogout}
    />
  );
}
