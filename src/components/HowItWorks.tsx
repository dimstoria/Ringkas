import type {CSSProperties} from 'react';
import {EyebrowPill} from './EyebrowPill.js';

const STEPS = [
  {
    number: '01',
    title: 'Tempel tautan tujuan',
    description:
      'Masukkan alamat web panjang dari katalog PDF, formulir pendaftaran, toko online, atau dokumen kerja yang diawali http:// atau https://.',
    sample: 'docs.google.com/forms/d/e/1FAIpQL...',
  },
  {
    number: '02',
    title: 'Tulis alias bila perlu',
    description:
      'Biarkan sistem membuat kode acak 5 karakter yang ringkas, atau ketik alias 3 sampai 32 karakter agar pelanggan langsung paham isi tautannya.',
    sample: 'rks.biz.id/menu-kopisusu',
  },
  {
    number: '03',
    title: 'Salin link atau unduh QR',
    description:
      'Bagikan langsung ke WhatsApp, bio media sosial, dan chat pelanggan, atau unduh QR PNG beresolusi tinggi untuk slide, stiker meja, maupun poster.',
    sample: 'PNG 512 / 1024 / 2048 px',
  },
] as const;

export function HowItWorks() {
  return (
    <section id="cara-kerja" className="scroll-mt-20 border-t border-zinc-200/80 bg-white/75 py-16 backdrop-blur-[2px] sm:py-24">
      <div className="mx-auto max-w-5xl px-5 sm:px-8">
        <div className="max-w-2xl text-left" data-rks-reveal>
          <EyebrowPill label="Cara Kerja" className="mb-4 justify-start" />
          <h2 className="font-display text-3xl font-bold tracking-[-0.02em] text-zinc-950 sm:text-4xl sm:leading-[1.15]">
            Tiga langkah singkat, siap tempel atau cetak
          </h2>
          <p className="mt-3 text-base leading-relaxed text-zinc-600">
            Dari tautan panjang sampai alamat pendek dan kode QR dalam hitungan detik, tanpa daftar
            akun.
          </p>
        </div>

        <ol className="mt-10 divide-y divide-zinc-200 border-y border-zinc-200">
          {STEPS.map((step, index) => (
            <li
              key={step.number}
              data-rks-reveal
              style={{'--reveal-delay': `${index * 60}ms`} as CSSProperties}
              className="grid grid-cols-1 gap-4 py-7 sm:grid-cols-[72px_1fr] sm:items-baseline sm:gap-8 sm:py-8 lg:grid-cols-[72px_240px_1fr_auto]"
            >
              <span className="font-mono text-2xl font-semibold tabular-nums text-zinc-400">
                {step.number}
              </span>
              <h3 className="font-display text-lg font-semibold leading-snug text-zinc-950 sm:text-xl">
                {step.title}
              </h3>
              <p className="text-sm leading-relaxed text-zinc-600 sm:text-base">
                {step.description}
              </p>
              <span className="inline-flex w-fit items-center rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1 font-mono text-xs text-zinc-700 lg:justify-self-end">
                {step.sample}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
