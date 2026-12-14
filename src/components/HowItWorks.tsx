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
    title: 'Atur alias, sandi, atau UTM',
    description:
      'Biarkan sistem membuat kode acak 5 karakter yang ringkas, atau tambahkan alias, masa berlaku, kata sandi, dan parameter UTM sesuai kebutuhan.',
    sample: 'rks.biz.id/menu-kopisusu',
  },
  {
    number: '03',
    title: 'Salin link atau unduh QR',
    description:
      'Bagikan langsung ke WhatsApp, bio media sosial, dan chat pelanggan, atau unduh QR PNG/SVG beresolusi tinggi untuk slide maupun poster.',
    sample: 'PNG & SVG siap cetak',
  },
] as const;

export function HowItWorks() {
  return (
    <section id="cara-kerja" className="scroll-mt-20 border-t border-white/10 py-16 sm:py-24">
      <div className="mx-auto max-w-5xl px-5 sm:px-8">
        <div className="max-w-2xl text-left" data-rks-reveal>
          <EyebrowPill label="Cara Kerja" className="mb-4 justify-start" />
          <h2 className="font-display text-3xl font-bold tracking-[-0.02em] text-white sm:text-4xl sm:leading-[1.15]">
            Tiga langkah singkat, siap tempel atau cetak
          </h2>
          <p className="mt-3 text-base leading-relaxed text-zinc-400">
            Dari tautan panjang sampai alamat pendek dan kode QR dalam hitungan detik, tanpa daftar
            akun.
          </p>
        </div>

        <ol className="mt-10 divide-y divide-white/10 border-y border-white/10">
          {STEPS.map((step, index) => (
            <li
              key={step.number}
              data-rks-reveal
              style={{'--reveal-delay': `${index * 60}ms`} as CSSProperties}
              className="grid grid-cols-1 gap-4 py-7 sm:grid-cols-[72px_1fr] sm:items-baseline sm:gap-8 sm:py-8 lg:grid-cols-[72px_240px_1fr_auto]"
            >
              <span className="font-mono text-2xl font-semibold tabular-nums text-indigo-400">
                {step.number}
              </span>
              <h3 className="font-display text-lg font-semibold leading-snug text-white sm:text-xl">
                {step.title}
              </h3>
              <p className="text-sm leading-relaxed text-zinc-400 sm:text-base">
                {step.description}
              </p>
              <span className="inline-flex w-fit items-center rounded-full border border-white/15 bg-white/5 px-3 py-1 font-mono text-xs text-zinc-300 lg:justify-self-end">
                {step.sample}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
