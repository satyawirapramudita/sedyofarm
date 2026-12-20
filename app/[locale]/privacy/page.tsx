import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import SiteHeader from '@/components/site-header';
import SiteFooter from '@/components/site-footer';

/**
 * Public Privacy Notice page (/id/privacy).
 * Simplified single-document layout with back-to-home navigation on the top left.
 */
export default async function Privacy({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;

  return (
    <>
      <SiteHeader locale={locale} />
      <main className="bg-ivory">
        <section className="page-band">
          <div className="container">
            <Link
              href={`/${locale}`}
              className="inline-flex items-center gap-1.5 text-xs font-extrabold text-forest-800 hover:text-forest-900 mb-5"
            >
              <ArrowLeft size={14} /> Kembali ke Halaman Utama
            </Link>
            <div className="eyebrow">PRIVASI &amp; TRANSPARANSI</div>
            <h1 className="h1 text-forest-900 mt-2">Pemberitahuan Privasi</h1>
            <p className="text-muted mt-3 max-w-2xl text-sm sm:text-base">
              Informasi mengenai pengelolaan data pada website sedyofarm (Aksara Peduli FKH UGM).
            </p>
          </div>
        </section>

        <section className="section">
          <div className="container max-w-3xl">
            <article className="card p-6 sm:p-10 space-y-5 text-sm sm:text-[15px] leading-relaxed text-muted">
              <p>
                <strong className="text-forest-900">Tanpa pembayaran daring.</strong> Website sedyofarm
                berfungsi sebagai etalase informasi dan katalog produk. Website ini tidak mengumpulkan data kartu
                pembayaran, nomor rekening bank, maupun memproses transaksi pembayaran, checkout, dan pengiriman barang
                secara langsung.
              </p>

              <p>
                <strong className="text-forest-900">Tautan eksternal.</strong> Interaksi klik menuju layanan eksternal
                seperti WhatsApp, Shopee, atau Tokopedia dapat dicatat sebagai statistik anonim untuk keperluan evaluasi
                program pemberdayaan. Seluruh komunikasi dan transaksi selanjutnya berlangsung langsung pada platform
                eksternal tersebut.
              </p>

              <p>
                <strong className="text-forest-900">Data peternak dan pemilik ternak.</strong> Identitas dan nomor
                kontak penanggung jawab ternak hanya digunakan setelah memperoleh persetujuan dan verifikasi dalam
                program. Nomor kontak tidak ditampilkan secara terbuka pada daftar publik dan hanya diteruskan melalui
                tautan penghubung resmi saat calon pembeli menekan tombol hubungi.
              </p>

              <p>
                <strong className="text-forest-900">Data analitik dan keamanan.</strong> Untuk menjaga keandalan dan
                keamanan sistem, website mencatat statistik kunjungan halaman, kanal tautan keluar secara agregat, serta
                log audit aktivitas administrator. Pengelolaan data mengikuti kebijakan privasi yang disetujui oleh
                pengelola program Aksara Peduli FKH UGM.
              </p>

              <p className="pt-4 border-t border-line text-xs text-muted/90">
                Pemberitahuan ini merupakan dokumen transparansi penggunaan data untuk implementasi sedyofarm dan dapat
                diperbarui sewaktu-waktu oleh penanggung jawab program.
              </p>
            </article>
          </div>
        </section>
      </main>
      <SiteFooter locale={locale} />
    </>
  );
}
