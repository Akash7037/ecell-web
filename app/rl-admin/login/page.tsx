'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Loader2Icon, LockIcon, UserCheckIcon } from 'lucide-react';

interface MemberOption {
  id: string;
  name: string;
  role: string;
}

export default function RlAdminLoginPage() {
  const router = useRouter();
  const [members, setMembers] = useState<MemberOption[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(true);
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetch('/api/members')
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (Array.isArray(data)) {
          setMembers(data);
          if (data.length > 0) {
            setSelectedMemberId(data[0].id);
          }
        }
      })
      .catch(() => setError('Failed to load team members.'))
      .finally(() => setLoadingMembers(false));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const res = await fetch('/api/rl-auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memberId: selectedMemberId, pin }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Invalid credentials');
        setSubmitting(false);
        return;
      }

      router.push('/rl-admin');
    } catch {
      setError('An error occurred while signing in.');
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-paper flex items-center justify-center px-6">
      <div className="w-full max-w-sm">
        <div className="mb-8">
          <p className="font-mono text-[10px] tracking-widest uppercase text-ink-light mb-2">
            E-Cell VSBCETC
          </p>
          <h1 className="font-headline text-2xl font-bold text-ink">
            Member Portal Login
          </h1>
          <p className="text-xs text-ink-muted mt-1">
            Select your name and enter your PIN to access your role portals.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="rl-member-select"
              className="block text-xs font-medium text-ink-muted mb-1.5 flex items-center gap-1.5"
            >
              <UserCheckIcon size={12} />
              Team Member
            </label>
            {loadingMembers ? (
              <div className="w-full border border-paper-muted bg-paper-light rounded-sm px-3.5 py-2.5 text-xs text-ink-muted flex items-center gap-2">
                <Loader2Icon size={13} className="animate-spin" />
                Loading members from database...
              </div>
            ) : (
              <select
                id="rl-member-select"
                value={selectedMemberId}
                onChange={(e) => {
                  setSelectedMemberId(e.target.value);
                  setError('');
                }}
                required
                className="w-full border border-paper-muted bg-paper rounded-sm px-3.5 py-2.5 text-sm text-ink focus:outline-none focus:border-ink transition-colors"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.role})
                  </option>
                ))}
              </select>
            )}
          </div>

          <div>
            <label
              htmlFor="rl-member-pin"
              className="block text-xs font-medium text-ink-muted mb-1.5 flex items-center gap-1.5"
            >
              <LockIcon size={12} />
              Portal PIN
            </label>
            <input
              id="rl-member-pin"
              type="password"
              value={pin}
              onChange={(e) => {
                setPin(e.target.value);
                setError('');
              }}
              placeholder="Enter your PIN"
              required
              className="w-full border border-paper-muted bg-paper rounded-sm px-3.5 py-2.5 text-sm text-ink focus:outline-none focus:border-ink transition-colors"
            />
          </div>

          {error && <p className="text-xs text-vermilion">{error}</p>}

          <button
            type="submit"
            disabled={submitting || loadingMembers || !selectedMemberId}
            className="w-full bg-ink text-paper-DEFAULT text-sm font-semibold py-2.5 rounded-sm hover:bg-ink/80 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {submitting && <Loader2Icon size={14} className="animate-spin" />}
            {submitting ? 'Signing in...' : 'Sign in to Portal'}
          </button>
        </form>

        <p className="mt-8 text-xs text-ink-light">
          <Link href="/" className="hover:text-ink transition-colors">
            ← Back to site
          </Link>
        </p>
      </div>
    </div>
  );
}
