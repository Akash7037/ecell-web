import type { Metadata } from 'next';
import Navbar from '@/components/layout/Navbar';
import Footer from '@/components/layout/Footer';
import ScanClient from './ScanClient';
import { getCertificateByCode } from '@/lib/dataStoreServer';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Verify Certificate | E-Cell VSBCETC',
  description: 'Verify the authenticity of official E-Cell VSBCETC event certificates.',
};

interface ScanPageProps {
  searchParams?: {
    code?: string;
  };
}

export default async function ScanPage({ searchParams }: ScanPageProps) {
  const rawCode = typeof searchParams?.code === 'string' ? searchParams.code.trim() : '';
  const certificate = rawCode ? await getCertificateByCode(rawCode) : null;
  const notFound = Boolean(rawCode && !certificate);

  return (
    <>
      <Navbar />
      <main className="min-h-screen bg-[#F3F2EE]">
        <ScanClient
          initialCode={rawCode.toUpperCase()}
          initialCertificate={certificate}
          initialNotFound={notFound}
        />
      </main>
      <Footer />
    </>
  );
}
