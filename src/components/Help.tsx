import {Plus} from 'lucide-react';

const STEPS = [
  {title: 'Tempel link', text: 'Alamat panjang apa pun yang diawali http:// atau https://.'},
  {title: 'Atur bila perlu', text: 'Pilih alias sendiri, masa berlaku, atau kata sandi. Boleh dilewati.'},
  {title: 'Bagikan', text: 'Salin link pendeknya, atau unduh QR untuk poster dan stiker.'},
] as const;

/** Isinya sama dengan FAQPage di index.html; ubah keduanya bersamaan. */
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

export function Help() {
  return (
    <div className="p-2 sm:p-3">
      <ol className="grid gap-1 sm:grid-cols-3">
        {STEPS.map((step, index) => (
          <li key={step.title} className="flex gap-4 p-4 sm:block">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sun font-display text-xl font-extrabold">
              {index + 1}
            </span>
            <div>
              <h3 className="font-display text-xl font-bold tracking-[-0.015em] sm:mt-4">
                {step.title}
              </h3>
              <p className="mt-1 text-[0.95rem] leading-relaxed text-soft">{step.text}</p>
            </div>
          </li>
        ))}
      </ol>

      <div className="mt-2 border-t border-line pt-2">
        {FAQ_ITEMS.map((item) => (
          <details key={item.question} name="faq" className="group rounded-[20px] open:bg-cream">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-[20px] px-4 py-3 text-lg leading-snug font-semibold hover:bg-cream">
              {item.question}
              <Plus
                aria-hidden="true"
                className="h-5 w-5 shrink-0 transition-transform group-open:rotate-45"
              />
            </summary>
            <p className="max-w-[65ch] px-4 pb-5 leading-relaxed text-soft">{item.answer}</p>
          </details>
        ))}
      </div>
    </div>
  );
}
