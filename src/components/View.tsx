import {useEffect, useRef, type ReactNode} from 'react';

/** Letak tampilan sesaat sebelum ditinggalkan, supaya ia memudar di tempatnya semula. */
export interface LeavingBox {
  top: number;
  left: number;
  width: number;
}

interface ViewProps {
  active: boolean;
  /** Terisi selama tampilan ini sedang memudar keluar. */
  leaving: LeavingBox | null;
  onLeft: () => void;
  title: ReactNode;
  lead?: ReactNode;
  /** Judul halaman utama; tampil paling besar. */
  main?: boolean;
  children: ReactNode;
}

/** Isi tetap ada di DOM saat tidak tampil supaya tetap terbaca mesin pencari. */
export function View({active, leaving, onLeft, title, lead, main = false, children}: ViewProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const wasActiveRef = useRef(active);

  useEffect(() => {
    // Hanya saat berpindah tampilan, bukan saat halaman pertama kali dibuka.
    if (active && !wasActiveRef.current) headingRef.current?.focus({preventScroll: true});
    wasActiveRef.current = active;
  }, [active]);

  const Heading = main ? 'h1' : 'h2';
  return (
    <section
      hidden={!active && !leaving}
      inert={!active}
      style={leaving ? {top: leaving.top, left: leaving.left, width: leaving.width} : undefined}
      onAnimationEnd={(event) => {
        if (leaving && event.target === event.currentTarget) onLeft();
      }}
      className={`rks-view ${main ? 'is-main' : ''} ${leaving ? 'is-leaving' : ''}`}
    >
      <Heading
        ref={headingRef}
        tabIndex={-1}
        className={`font-display font-extrabold text-balance text-ink focus:outline-none ${
          main
            ? 'text-[2.85rem] leading-[0.98] tracking-[-0.035em] sm:text-7xl lg:text-[clamp(3.6rem,6.2vw,7rem)]'
            : 'text-4xl leading-none tracking-[-0.03em] sm:text-5xl lg:text-6xl'
        }`}
      >
        {title}
      </Heading>
      {lead ? (
        <p className="mt-3 max-w-[46ch] text-base leading-relaxed text-ink/80 lg:mt-5 lg:text-lg">
          {lead}
        </p>
      ) : null}
      <div data-cat-spot aria-hidden="true" className="rks-spot-perch" />
      <div className="rounded-[28px] bg-white lg:mt-8">{children}</div>
    </section>
  );
}
