import {ArrowRight} from 'lucide-react';

const EXAMPLES = [
  {
    alias: 'menu-kopisusu',
    title: 'Jualan di WhatsApp',
    text: 'Katalog PDF atau format pesanan jadi satu alamat rapi yang jelas asalnya.',
  },
  {
    alias: 'toko-keramik',
    title: 'Bio Instagram dan TikTok',
    text: 'Hemat tempat, dan pembeli masih bisa mengetik ulang alamatnya.',
  },
  {
    alias: 'daftar-seminar26',
    title: 'Pendaftaran acara',
    text: 'Tautan Google Forms tidak lagi terpotong di grup.',
  },
  {
    alias: 'materi-rapat',
    title: 'Slide dan poster',
    text: 'Peserta tinggal memindai QR, atau mengetik alamatnya dari layar.',
  },
] as const;

export function Examples({onSelectAlias}: {onSelectAlias: (alias: string) => void}) {
  return (
    <ul className="p-2 sm:p-3">
      {EXAMPLES.map((item) => (
        <li key={item.alias}>
          <button
            type="button"
            onClick={() => onSelectAlias(item.alias)}
            aria-label={`Pakai alias ${item.alias} untuk ${item.title}`}
            className="group flex w-full cursor-pointer items-center gap-4 rounded-[20px] p-4 text-left transition-colors hover:bg-cream sm:p-5"
          >
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-soft">{item.title}</span>
              <span className="mt-1 block font-display text-xl leading-tight font-bold tracking-[-0.015em] break-words sm:text-[1.75rem]">
                <span className="text-soft/70">rks.biz.id/</span>
                {item.alias}
              </span>
              <span className="mt-1.5 block max-w-[52ch] text-[0.95rem] leading-relaxed text-soft">
                {item.text}
              </span>
            </span>
            <span
              aria-hidden="true"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-cream transition-colors group-hover:bg-ink group-hover:text-white"
            >
              <ArrowRight className="h-5 w-5" />
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
