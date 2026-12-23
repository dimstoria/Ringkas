import {Plus} from 'lucide-react';
import {useState} from 'react';
import {EyebrowPill} from './EyebrowPill.js';

const FAQ_ITEMS = [
  {
    question: 'Apakah Ringkas benar-benar gratis dan tanpa daftar akun?',
    answer:
      'Ya. Kamu bisa langsung membuat link pendek dan mengunduh kode QR tanpa registrasi, tanpa biaya langganan, serta tanpa kuota harian untuk pemakaian wajar.',
  },
  {
    question: 'Apakah link yang sudah dibuat bisa kedaluwarsa?',
    answer:
      'Secara bawaan tidak. Link tetap aktif selama layanan Ringkas berjalan, kecuali kamu memilih masa berlaku 1 jam, 24 jam, 7 hari, atau 30 hari saat membuatnya. Link juga bisa ditangguhkan bila dilaporkan sebagai penyalahgunaan.',
  },
  {
    question: 'Apa aturan membuat nama alias sendiri?',
    answer:
      'Gunakan 3 sampai 32 karakter yang terdiri dari huruf (a-z, A-Z), angka (0-9), tanda hubung (-), atau garis bawah (_) tanpa spasi. Alias otomatis disamakan menjadi huruf kecil dan langsung aktif selama belum dipakai orang lain.',
  },
  {
    question: 'Bisakah saya mengedit tujuan link atau menghapus link yang telanjur dibuat?',
    answer:
      'Belum bisa. Karena Ringkas tidak memakai sistem login demi menjaga kepraktisan dan privasi, tidak ada akun pemilik untuk mengubah link yang sudah tersimpan di server. Pastikan URL tujuan dan ejaan alias sudah tepat sebelum menekan tombol.',
  },
  {
    question: 'Data apa saja yang disimpan oleh Ringkas?',
    answer:
      'Server menyimpan kode pendek, URL tujuan, waktu pembuatan, dan jumlah klik, ditambah masa berlaku serta hash kata sandi bila kamu memakainya. Untuk mencegah spam, server juga menyimpan hash alamat IP, bukan alamat IP aslinya. Laporan penyalahgunaan disimpan bersama hash IP pelapornya. Riwayat link di halaman ini hanya tersimpan di browser perangkatmu.',
  },
] as const;

export function FaqSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  function toggleItem(index: number) {
    setOpenIndex((prev) => (prev === index ? null : index));
  }

  return (
    <section id="faq" className="scroll-mt-20 border-t border-zinc-200/80 bg-white/75 py-16 backdrop-blur-[2px] sm:py-24">
      <div className="mx-auto max-w-5xl px-5 sm:px-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[0.38fr_0.62fr] lg:gap-12">
          <div data-rks-reveal>
            <EyebrowPill label="Info & Privasi" className="mb-4 justify-start" />
            <h2 className="font-display text-3xl font-bold tracking-[-0.02em] text-zinc-950 sm:text-4xl sm:leading-[1.15]">
              Pertanyaan Umum
            </h2>
            <p className="mt-3 text-base leading-relaxed text-zinc-600">
              Jawaban jujur seputar cara kerja, aturan alias, dan penyimpanan data di Ringkas.
            </p>
          </div>

          <div
            data-rks-reveal
            className="divide-y divide-zinc-200 overflow-hidden rounded-[18px] border border-zinc-200 bg-white"
          >
            {FAQ_ITEMS.map((item, index) => {
              const isOpen = openIndex === index;
              const panelId = `faq-panel-${index}`;
              const buttonId = `faq-button-${index}`;

              return (
                <div
                  key={item.question}
                  className={`rks-faq-item px-5 sm:px-6 ${isOpen ? 'is-open' : ''}`}
                >
                  <h3>
                    <button
                      id={buttonId}
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => toggleItem(index)}
                      className="flex min-h-12 w-full cursor-pointer items-start justify-between gap-4 py-5 text-left text-base font-medium text-zinc-950 transition-colors hover:text-zinc-600"
                    >
                      <span>{item.question}</span>
                      <Plus
                        aria-hidden="true"
                        className="rks-faq-icon mt-1 h-4 w-4 shrink-0 text-zinc-600"
                      />
                    </button>
                  </h3>
                  <div
                    id={panelId}
                    role="region"
                    aria-labelledby={buttonId}
                    aria-hidden={!isOpen}
                    className={`rks-collapse ${isOpen ? 'is-open' : ''}`}
                  >
                    <div className="rks-collapse-inner">
                      <div className="pb-5 pr-8 text-sm leading-relaxed text-zinc-600 sm:text-base">
                        {item.answer}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
