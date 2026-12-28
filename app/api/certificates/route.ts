import { NextRequest, NextResponse } from 'next/server';
import { randomBytes } from 'crypto';
import {
  getStoredCertificates,
  getCertificateByCode,
  saveCertificateBatch,
  deleteCertificateBatch,
  type StoredCertificate,
} from '@/lib/dataStoreServer';

export const dynamic = 'force-dynamic';

const VERIFY_BASE_URL = 'https://ecell-vsbcetc.vercel.app/scan?code=';

// GET /api/certificates?code=XXXZZZZ OR GET /api/certificates (all)
export async function GET(request: NextRequest) {
  try {
    const code = request.nextUrl.searchParams.get('code');

    if (code !== null) {
      const cert = await getCertificateByCode(code);
      if (!cert) {
        return NextResponse.json(
          { valid: false, error: 'Certificate not found or invalid code.' },
          { status: 404 }
        );
      }
      return NextResponse.json({ valid: true, certificate: cert }, { status: 200 });
    }

    const all = await getStoredCertificates();
    return NextResponse.json(all, { status: 200 });
  } catch (error) {
    console.error('GET /api/certificates error:', error);
    return NextResponse.json({ error: 'Failed to fetch certificates' }, { status: 500 });
  }
}

// POST /api/certificates — generate & store a batch of certificates from CSV rows
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { eventId, eventName, eventDate, eventCode, rows } = body;

    if (!eventId || !eventName || !eventCode || !Array.isArray(rows) || rows.length === 0) {
      return NextResponse.json(
        { error: 'Event, event code, and at least one CSV row are required.' },
        { status: 400 }
      );
    }

    // Normalize xxx to 3 uppercase alphanumeric characters
    const cleanCode = String(eventCode)
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 3)
      .padEnd(3, 'X');

    const existing = await getStoredCertificates();
    let maxSeq = 0;
    for (const c of existing) {
      if (c.code.toUpperCase().startsWith(cleanCode)) {
        const suffix = c.code.slice(cleanCode.length);
        const num = parseInt(suffix, 10);
        if (!isNaN(num) && num > maxSeq) {
          maxSeq = num;
        }
      }
    }

    const batchId = `batch-${Date.now()}-${randomBytes(3).toString('hex')}`;
    const createdAt = new Date().toISOString();

    const newCerts: StoredCertificate[] = rows.map((row: any, idx: number) => {
      const seq = maxSeq + idx + 1;
      const zzzz = String(seq).padStart(4, '0');
      const code = `${cleanCode}${zzzz}`;
      return {
        code,
        verifyUrl: `${VERIFY_BASE_URL}${code}`,
        eventCode: cleanCode,
        eventId: String(eventId),
        eventName: String(eventName),
        eventDate: String(eventDate || ''),
        participantName: String(row.participantName || '').trim(),
        classAndYear: String(row.classAndYear || '').trim(),
        batchId,
        createdAt,
        rawRow: row.rawRow && typeof row.rawRow === 'object' ? row.rawRow : undefined,
      };
    });

    const saved = await saveCertificateBatch(newCerts);
    return NextResponse.json({ batchId, certificates: saved }, { status: 201 });
  } catch (error) {
    console.error('POST /api/certificates error:', error);
    return NextResponse.json({ error: 'Failed to generate certificates' }, { status: 500 });
  }
}

// DELETE /api/certificates?batchId=...
export async function DELETE(request: NextRequest) {
  try {
    const batchId = request.nextUrl.searchParams.get('batchId');
    if (!batchId) {
      return NextResponse.json({ error: 'batchId is required' }, { status: 400 });
    }

    await deleteCertificateBatch(batchId);
    return NextResponse.json({ success: true, deletedBatchId: batchId }, { status: 200 });
  } catch (error) {
    console.error('DELETE /api/certificates error:', error);
    return NextResponse.json({ error: 'Failed to delete batch' }, { status: 500 });
  }
}
