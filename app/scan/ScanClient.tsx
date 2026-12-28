'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ShieldAlertIcon,
  SearchIcon,
  CalendarIcon,
  GraduationCapIcon,
  AwardIcon,
  Loader2Icon,
  ArrowLeftIcon,
} from 'lucide-react';
import type { StoredCertificate } from '@/lib/dataStoreServer';

interface ScanClientProps {
  initialCode?: string;
  initialCertificate?: StoredCertificate | null;
  initialNotFound?: boolean;
}

export default function ScanClient({
  initialCode = '',
  initialCertificate = null,
  initialNotFound = false,
}: ScanClientProps) {
  const router = useRouter();
  const cardRef = useRef<HTMLDivElement>(null);
  const [codeInput, setCodeInput] = useState(initialCode);
  const [certificate, setCertificate] = useState<StoredCertificate | null>(initialCertificate);
  const [notFound, setNotFound] = useState(initialNotFound);
  const [loading, setLoading] = useState(false);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = codeInput.trim().toUpperCase();
    if (!cleaned) return;

    setLoading(true);
    setNotFound(false);

    try {
      const res = await fetch(`/api/certificates?code=${encodeURIComponent(cleaned)}`);
      if (res.ok) {
        const data = await res.json();
        if (data?.valid && data?.certificate) {
          setCertificate(data.certificate);
          setNotFound(false);
          router.replace(`/scan?code=${encodeURIComponent(cleaned)}`, { scroll: false });
          return;
        }
      }
      setCertificate(null);
      setNotFound(true);
      router.replace(`/scan?code=${encodeURIComponent(cleaned)}`, { scroll: false });
    } catch {
      setCertificate(null);
      setNotFound(true);
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setCertificate(null);
    setNotFound(false);
    setCodeInput('');
    router.replace('/scan', { scroll: false });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const rect = el.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    const rotateY = (x - 0.5) * 6;
    const rotateX = (0.5 - y) * 6;

    el.style.setProperty('--rx', `${rotateX.toFixed(2)}deg`);
    el.style.setProperty('--ry', `${rotateY.toFixed(2)}deg`);
    el.style.setProperty('--mx', `${(x * 100).toFixed(2)}%`);
    el.style.setProperty('--my', `${(y * 100).toFixed(2)}%`);
    el.style.setProperty('--shine', '1');
  };

  const handlePointerLeave = () => {
    const el = cardRef.current;
    if (!el) return;
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
    el.style.setProperty('--mx', '50%');
    el.style.setProperty('--my', '50%');
    el.style.setProperty('--shine', '0');
  };

  return (
    <div className="relative min-h-[calc(100vh-140px)] overflow-hidden px-6 pb-16 pt-28 sm:pt-32">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-16 mx-auto h-72 max-w-3xl rounded-full bg-[radial-gradient(ellipse_at_center,rgba(194,65,12,0.08),rgba(250,249,246,0)_70%)] blur-2xl"
      />
      <div className="relative mx-auto flex w-full max-w-5xl justify-center">
        <div className="w-full max-w-xl [perspective:1000px]">
          <div
            ref={cardRef}
            onPointerMove={handlePointerMove}
            onPointerLeave={handlePointerLeave}
            onPointerUp={handlePointerLeave}
            onPointerCancel={handlePointerLeave}
            className="group relative rounded-2xl border border-white/80 bg-white/88 p-6 shadow-[0_10px_32px_rgba(28,25,23,0.10)] backdrop-blur-sm transition-transform duration-200 ease-out will-change-transform sm:p-8"
            style={{
              transform: 'rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg))',
              transformStyle: 'preserve-3d',
            }}
          >
            {/* subtle shine */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-2xl transition-opacity duration-200"
              style={{
                opacity: 'var(--shine, 0)',
                background:
                  'radial-gradient(420px circle at var(--mx, 50%) var(--my, 50%), rgba(255,255,255,0.72), rgba(255,255,255,0.18) 28%, rgba(255,255,255,0) 62%)',
              }}
            />
            {/* soft edge highlight */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-2xl ring-1 ring-inset ring-white/50"
            />

            <div className="relative">
              <div className="mb-6 text-center">
                <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-ink-light">
                  E-Cell VSBCETC <span className="text-vermilion">/</span> Official Registry
                </p>
                <h1 className="mt-3 font-headline text-2xl font-bold tracking-tight text-ink sm:text-3xl">
                  Certificate Verification
                </h1>
              </div>

              {/* 1. VERIFIED STATE */}
              {certificate && (
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-paper-muted pb-5">
                    <div>
                      <p
                        role="status"
                        aria-atomic="true"
                        className="text-sm font-semibold text-emerald-700"
                      >
                        Verified authentic certificate
                      </p>
                    </div>
                    <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                      ID {certificate.code}
                    </span>
                  </div>

                  <div className="pt-6">
                    <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink-light">
                      Awarded to
                    </p>
                    <h2 className="mt-2 font-headline text-2xl font-bold leading-tight tracking-tight text-ink sm:text-3xl">
                      {certificate.participantName}
                    </h2>
                  </div>

                  <dl className="mt-6 grid grid-cols-1 gap-5 border-t border-paper-muted pt-6 sm:grid-cols-2">
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-paper-dim/80 text-ink-muted">
                        <GraduationCapIcon size={15} />
                      </span>
                      <div className="min-w-0">
                        <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-light">
                          Class &amp; Year
                        </dt>
                        <dd className="mt-1 text-sm font-medium text-ink break-words">
                          {certificate.classAndYear || 'Verified participant'}
                        </dd>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-paper-dim/80 text-ink-muted">
                        <CalendarIcon size={15} />
                      </span>
                      <div className="min-w-0">
                        <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-light">
                          Date of participation
                        </dt>
                        <dd className="mt-1 text-sm font-medium text-ink">
                          {certificate.eventDate || 'Recorded event'}
                        </dd>
                      </div>
                    </div>

                    <div className="flex items-start gap-3 border-t border-paper-muted pt-5 sm:col-span-2">
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-paper-dim/80 text-ink-muted">
                        <AwardIcon size={15} />
                      </span>
                      <div className="min-w-0">
                        <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-light">
                          Event / Program
                        </dt>
                        <dd className="mt-1 text-base font-semibold text-ink">
                          {certificate.eventName}
                        </dd>
                      </div>
                    </div>
                  </dl>

                  <div className="mt-6 flex justify-end border-t border-paper-muted pt-5">
                    <button
                      type="button"
                      onClick={handleReset}
                      className="inline-flex items-center gap-2 text-sm font-medium text-ink-muted transition-colors hover:text-ink"
                    >
                      <ArrowLeftIcon size={14} />
                      Verify another code
                    </button>
                  </div>
                </div>
              )}

              {/* 2. NOT FOUND STATE */}
              {!certificate && notFound && (
                <div className="mb-6 rounded-lg border border-red-200/80 bg-red-50/40 px-4 py-4">
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-red-600 ring-1 ring-red-200/70">
                      <ShieldAlertIcon size={16} />
                    </span>
                    <div>
                      <p role="status" aria-atomic="true" className="text-sm font-semibold text-red-800">
                        Certificate not found
                      </p>
                      <p className="mt-1 text-sm leading-6 text-red-900/75">
                        No record matched{' '}
                        <strong className="font-mono text-red-900">{codeInput.toUpperCase()}</strong>.
                        Check the code and try again.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* 3. LOOKUP FORM */}
              {!certificate && (
                <div>
                  <form onSubmit={handleLookup} className="space-y-4">
                    <div>
                      <label
                        htmlFor="scan-code-input"
                        className="block text-sm font-medium text-ink"
                      >
                        Certificate code
                      </label>
                      <div className="relative mt-2">
                        <SearchIcon
                          size={16}
                          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-light"
                        />
                        <input
                          id="scan-code-input"
                          type="text"
                          value={codeInput}
                          onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                          placeholder="e.g. EXP0001"
                          required
                          autoComplete="off"
                          spellCheck={false}
                          className="w-full rounded-md border border-paper-muted bg-paper/50 py-3 pl-10 pr-4 font-mono text-sm uppercase tracking-[0.14em] text-ink placeholder:normal-case placeholder:tracking-normal placeholder:text-ink-light/80 transition-colors focus:border-ink/40 focus:bg-white/80 focus:outline-none focus:ring-2 focus:ring-vermilion/10"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading || !codeInput.trim()}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-ink px-4 py-3 text-sm font-semibold text-paper transition-colors hover:bg-ink/90 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {loading && <Loader2Icon size={15} className="animate-spin" />}
                      {loading ? 'Verifying...' : 'Verify certificate'}
                    </button>
                  </form>

                  <p className="mt-5 text-center text-xs leading-5 text-ink-light">
                    Tip: codes look like <span className="font-mono text-ink-muted">EXP0001</span>.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
