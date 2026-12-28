'use client';

import { useState, useEffect, useRef } from 'react';
import {
  AwardIcon,
  UploadIcon,
  DownloadIcon,
  Trash2Icon,
  Loader2Icon,
  CheckCircle2Icon,
  SearchIcon,
  ExternalLinkIcon,
  FileSpreadsheetIcon,
} from 'lucide-react';

interface EventOption {
  id: string;
  name: string;
  date: string;
  isConcluded?: boolean;
}

interface CertificateRecord {
  code: string;
  verifyUrl: string;
  eventCode: string;
  eventId: string;
  eventName: string;
  eventDate: string;
  participantName: string;
  classAndYear: string;
  batchId: string;
  createdAt: string;
  rawRow?: Record<string, string>;
}

/** RFC-4180 compliant CSV parser (handles quoted commas & newlines) */
function parseCsvText(text: string): { headers: string[]; rows: Record<string, string>[] } {
  const clean = text.replace(/^\uFEFF/, ''); // strip UTF-8 BOM
  const matrix: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field.trim());
        field = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(field.trim());
        if (row.some((cell) => cell !== '')) matrix.push(row);
        row = [];
        field = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(field.trim());
        if (row.some((cell) => cell !== '')) matrix.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell !== '')) matrix.push(row);
  }

  if (matrix.length === 0) return { headers: [], rows: [] };

  const headers = matrix[0].map((h, idx) => h || `Column_${idx + 1}`);
  const rows = matrix.slice(1).map((r) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = r[idx] ?? '';
    });
    return obj;
  });

  return { headers, rows };
}

function escapeCsvCell(val: string): string {
  const str = String(val ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function deriveEventCode(eventName: string): string {
  const words = eventName
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (words.length >= 3) {
    return (words[0][0] + words[1][0] + words[2][0]).slice(0, 3);
  }
  if (words.length === 2) {
    return (words[0].slice(0, 2) + words[1][0]).slice(0, 3);
  }
  if (words.length === 1) {
    return words[0].slice(0, 3).padEnd(3, 'X');
  }
  return 'EVT';
}

function downloadCertsAsCsv(certs: CertificateRecord[], filenamePrefix: string) {
  if (certs.length === 0) return;

  const firstRaw = certs[0].rawRow || {};
  const originalHeaders = Object.keys(firstRaw);
  const headers =
    originalHeaders.length > 0
      ? [...originalHeaders, 'Certificate Code', 'Verification URL']
      : ['Participant Name', 'Class & Year', 'Event Name', 'Event Date', 'Certificate Code', 'Verification URL'];

  const lines = [headers.map(escapeCsvCell).join(',')];

  for (const c of certs) {
    if (originalHeaders.length > 0) {
      const cells = originalHeaders.map((h) => escapeCsvCell(c.rawRow?.[h] ?? ''));
      cells.push(escapeCsvCell(c.code));
      cells.push(escapeCsvCell(c.verifyUrl));
      lines.push(cells.join(','));
    } else {
      lines.push(
        [
          escapeCsvCell(c.participantName),
          escapeCsvCell(c.classAndYear),
          escapeCsvCell(c.eventName),
          escapeCsvCell(c.eventDate),
          escapeCsvCell(c.code),
          escapeCsvCell(c.verifyUrl),
        ].join(',')
      );
    }
  }

  const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filenamePrefix}-verified-certificates.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function CertificateVerifierManager() {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [events, setEvents] = useState<EventOption[]>([]);
  const [certificates, setCertificates] = useState<CertificateRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // CSV Upload State
  const [fileName, setFileName] = useState('');
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [csvRows, setCsvRows] = useState<Record<string, string>[]>([]);
  const [nameCol, setNameCol] = useState('');
  const [classCol, setClassCol] = useState('');

  // Event & Code State
  const [selectedEventId, setSelectedEventId] = useState('');
  const [eventCode, setEventCode] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    Promise.all([
      fetch('/api/events').then((r) => (r.ok ? r.json() : [])),
      fetch('/api/certificates').then((r) => (r.ok ? r.json() : [])),
    ])
      .then(([evData, certData]) => {
        if (Array.isArray(evData)) {
          setEvents(evData);
          if (evData.length > 0) {
            setSelectedEventId(evData[0].id);
            setEventCode(deriveEventCode(evData[0].name));
          }
        }
        if (Array.isArray(certData)) {
          setCertificates(certData);
        }
      })
      .catch(() => setError('Failed to load events or certificates.'))
      .finally(() => setLoading(false));
  }, []);

  const flashNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 4000);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError('');
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const { headers, rows } = parseCsvText(text);
      if (headers.length === 0 || rows.length === 0) {
        setError('CSV file appears empty or invalid.');
        setCsvHeaders([]);
        setCsvRows([]);
        return;
      }

      setCsvHeaders(headers);
      setCsvRows(rows);

      // Auto-detect Name and Class/Year columns
      const detectedName =
        headers.find((h) => /name|participant|student/i.test(h)) || headers[0];
      const detectedClass =
        headers.find((h) => /class|year|dept|department|section|branch/i.test(h)) ||
        headers[1] ||
        headers[0];

      setNameCol(detectedName);
      setClassCol(detectedClass);
    };
    reader.readAsText(file);
  };

  const handleEventChange = (id: string) => {
    setSelectedEventId(id);
    const ev = events.find((e) => e.id === id);
    if (ev) {
      setEventCode(deriveEventCode(ev.name));
    }
  };

  const handleGenerate = async () => {
    setError('');
    if (csvRows.length === 0) {
      setError('Please upload a CSV file first.');
      return;
    }
    const ev = events.find((e) => e.id === selectedEventId);
    if (!ev) {
      setError('Please select an event.');
      return;
    }
    if (!eventCode.trim()) {
      setError('Please enter a 3-letter event code (e.g. EXP).');
      return;
    }

    setGenerating(true);
    try {
      const payloadRows = csvRows.map((rawRow) => ({
        participantName: rawRow[nameCol] || '',
        classAndYear: rawRow[classCol] || '',
        rawRow,
      }));

      const res = await fetch('/api/certificates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventId: ev.id,
          eventName: ev.name,
          eventDate: ev.date,
          eventCode: eventCode.trim().toUpperCase(),
          rows: payloadRows,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to generate certificates.');
        return;
      }

      const generated: CertificateRecord[] = data.certificates || [];
      setCertificates((prev) => [...generated, ...prev]);

      // Download separate enriched CSV
      downloadCertsAsCsv(generated, `${eventCode.trim().toUpperCase()}-${ev.id}`);
      flashNotice(`Generated ${generated.length} verified certificates & downloaded CSV!`);

      // Reset upload state
      setCsvHeaders([]);
      setCsvRows([]);
      setFileName('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch {
      setError('Network error while generating certificates.');
    } finally {
      setGenerating(false);
    }
  };

  const handleDeleteBatch = async (batchId: string) => {
    if (!confirm('Delete all certificates in this batch? Verification links for this batch will stop working.')) {
      return;
    }
    try {
      const res = await fetch(`/api/certificates?batchId=${encodeURIComponent(batchId)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setCertificates((prev) => prev.filter((c) => c.batchId !== batchId));
        flashNotice('Batch deleted');
      }
    } catch {
      setError('Failed to delete batch.');
    }
  };

  // Group certificates by batchId
  const batchesMap = new Map<string, CertificateRecord[]>();
  for (const cert of certificates) {
    const list = batchesMap.get(cert.batchId) || [];
    list.push(cert);
    batchesMap.set(cert.batchId, list);
  }
  const batches = Array.from(batchesMap.entries());

  const filteredCerts = searchQuery.trim()
    ? certificates.filter((c) => {
        const q = searchQuery.toLowerCase();
        return (
          c.code.toLowerCase().includes(q) ||
          c.participantName.toLowerCase().includes(q) ||
          c.classAndYear.toLowerCase().includes(q) ||
          c.eventName.toLowerCase().includes(q)
        );
      })
    : [];

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-headline text-xl font-bold text-ink flex items-center gap-2">
            <AwardIcon size={18} className="text-vermilion" />
            Certificate Validation (cer-ver)
          </h2>
          <p className="text-xs text-ink-muted mt-1">
            Upload a participant CSV, select an event, and generate unique verification URLs stored in the database.
          </p>
        </div>

        {notice && (
          <span className="flex items-center gap-1.5 text-xs text-emerald-700 font-mono bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-sm">
            <CheckCircle2Icon size={14} />
            {notice}
          </span>
        )}
      </div>

      {/* Generator Card */}
      <div className="border border-paper-muted rounded-sm bg-paper-dim p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Step 1: Upload CSV */}
          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5">
              1. Upload Participant CSV
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileChange}
              className="hidden"
              id="cer-ver-csv-upload"
            />
            <label
              htmlFor="cer-ver-csv-upload"
              className="flex items-center justify-center gap-2 w-full border border-dashed border-ink/30 bg-paper hover:border-ink rounded-sm px-4 py-2.5 text-xs font-medium text-ink cursor-pointer transition-colors"
            >
              <UploadIcon size={14} />
              <span className="truncate">{fileName || 'Choose CSV file...'}</span>
            </label>
          </div>

          {/* Step 2: Select Event */}
          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5">
              2. Select Event
            </label>
            <select
              value={selectedEventId}
              onChange={(e) => handleEventChange(e.target.value)}
              className="w-full border border-paper-muted bg-paper rounded-sm px-3 py-2.5 text-xs text-ink focus:outline-none focus:border-ink"
            >
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.name} ({ev.date})
                </option>
              ))}
            </select>
          </div>

          {/* Step 3: Event Code (xxx) */}
          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5">
              3. Event Code (xxx)
            </label>
            <input
              type="text"
              maxLength={3}
              value={eventCode}
              onChange={(e) =>
                setEventCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
              }
              placeholder="e.g. EXP"
              className="w-full border border-paper-muted bg-paper rounded-sm px-3 py-2 text-xs font-mono uppercase text-ink focus:outline-none focus:border-ink"
            />
            <p className="text-[10px] text-ink-light font-mono mt-1">
              URL format: /scan?code={eventCode || 'XXX'}0001
            </p>
          </div>
        </div>

        {/* Column Mapping & Preview when CSV is loaded */}
        {csvRows.length > 0 && (
          <div className="pt-4 border-t border-paper-muted space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-ink-muted mb-1">
                  Name Column
                </label>
                <select
                  value={nameCol}
                  onChange={(e) => setNameCol(e.target.value)}
                  className="w-full border border-paper-muted bg-paper rounded-sm px-3 py-2 text-xs text-ink"
                >
                  {csvHeaders.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-ink-muted mb-1">
                  Class &amp; Year Column
                </label>
                <select
                  value={classCol}
                  onChange={(e) => setClassCol(e.target.value)}
                  className="w-full border border-paper-muted bg-paper rounded-sm px-3 py-2 text-xs text-ink"
                >
                  {csvHeaders.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Preview Table (first 4 rows) */}
            <div className="border border-paper-muted rounded-sm bg-paper overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-paper-light border-b border-paper-muted font-mono text-[11px] text-ink-muted">
                  <tr>
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">Name ({nameCol})</th>
                    <th className="px-3 py-2">Class &amp; Year ({classCol})</th>
                    <th className="px-3 py-2">Preview Code</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-paper-muted/60">
                  {csvRows.slice(0, 4).map((r, idx) => (
                    <tr key={idx}>
                      <td className="px-3 py-2 font-mono text-ink-light">{idx + 1}</td>
                      <td className="px-3 py-2 font-medium text-ink">{r[nameCol] || '—'}</td>
                      <td className="px-3 py-2 text-ink-muted">{r[classCol] || '—'}</td>
                      <td className="px-3 py-2 font-mono text-vermilion">
                        {(eventCode || 'XXX').padEnd(3, 'X')}
                        {String(idx + 1).padStart(4, '0')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {csvRows.length > 4 && (
                <p className="px-3 py-1.5 text-[11px] font-mono text-ink-light bg-paper-light border-t border-paper-muted">
                  + {csvRows.length - 4} more rows in CSV ({csvRows.length} total)
                </p>
              )}
            </div>

            <div className="flex items-center justify-end">
              <button
                type="button"
                onClick={handleGenerate}
                disabled={generating}
                className="flex items-center gap-2 bg-ink text-paper text-xs font-semibold px-5 py-2.5 rounded-sm hover:bg-ink/85 transition-colors disabled:opacity-50"
              >
                {generating ? (
                  <Loader2Icon size={14} className="animate-spin" />
                ) : (
                  <DownloadIcon size={14} />
                )}
                {generating
                  ? 'Saving & Generating CSV...'
                  : `Generate ${csvRows.length} Certificates & Download CSV`}
              </button>
            </div>
          </div>
        )}

        {error && <p className="text-xs text-vermilion font-medium">{error}</p>}
      </div>

      {/* Quick Search Issued Certificates */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="font-headline text-base font-bold text-ink">
            Issued Certificate Batches ({batches.length}) · {certificates.length} Total
          </h3>
          <div className="relative w-full sm:w-64">
            <SearchIcon size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-light" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search code or name..."
              className="w-full border border-paper-muted bg-paper rounded-sm pl-8 pr-3 py-1.5 text-xs text-ink focus:outline-none focus:border-ink"
            />
          </div>
        </div>

        {/* Search Results */}
        {searchQuery.trim() && (
          <div className="border border-paper-muted rounded-sm bg-paper divide-y divide-paper-muted">
            {filteredCerts.length === 0 ? (
              <p className="p-4 text-xs text-ink-muted">No certificates matching "{searchQuery}".</p>
            ) : (
              filteredCerts.slice(0, 15).map((c) => (
                <div key={c.code} className="p-3 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <span className="font-mono font-bold text-vermilion mr-2">{c.code}</span>
                    <span className="font-semibold text-ink">{c.participantName}</span>
                    <span className="text-ink-muted ml-2">({c.classAndYear})</span>
                    <p className="text-[11px] text-ink-light font-mono mt-0.5">{c.eventName}</p>
                  </div>
                  <a
                    href={`/scan?code=${encodeURIComponent(c.code)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-mono text-ink-muted hover:text-ink shrink-0"
                  >
                    View <ExternalLinkIcon size={11} />
                  </a>
                </div>
              ))
            )}
          </div>
        )}

        {/* Batches List */}
        {loading ? (
          <div className="py-10 flex items-center justify-center gap-2 text-xs text-ink-light">
            <Loader2Icon size={14} className="animate-spin" /> Loading certificate registry...
          </div>
        ) : batches.length === 0 ? (
          <div className="py-10 text-center border border-dashed border-paper-muted rounded-sm text-xs text-ink-muted">
            No certificate batches generated yet. Upload a CSV above to create your first batch.
          </div>
        ) : (
          <div className="divide-y divide-paper-muted border border-paper-muted rounded-sm bg-paper">
            {batches.map(([batchId, list]) => {
              const first = list[0];
              return (
                <div
                  key={batchId}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3">
                    <FileSpreadsheetIcon size={18} className="text-vermilion mt-0.5 shrink-0" />
                    <div>
                      <p className="text-sm font-semibold text-ink">{first.eventName}</p>
                      <p className="text-xs font-mono text-ink-muted mt-0.5">
                        Code: <strong className="text-ink">{first.eventCode}</strong> · {list.length}{' '}
                        certificate{list.length !== 1 ? 's' : ''} ({list[list.length - 1].code} –{' '}
                        {list[0].code}) · {new Date(first.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => downloadCertsAsCsv(list, `${first.eventCode}-batch`)}
                      className="inline-flex items-center gap-1.5 border border-paper-muted bg-paper-light hover:border-ink text-ink text-xs font-medium px-3 py-1.5 rounded-sm transition-colors"
                    >
                      <DownloadIcon size={12} />
                      Download CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteBatch(batchId)}
                      title="Delete batch"
                      className="p-1.5 text-ink-muted hover:text-vermilion hover:bg-vermilion/10 rounded-sm transition-colors"
                    >
                      <Trash2Icon size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
