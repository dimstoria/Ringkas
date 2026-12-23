import {X} from 'lucide-react';
import {useEffect, useRef, type ReactNode} from 'react';

interface InfoPanelProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/** Isi tetap ada di DOM saat tertutup supaya tetap terbaca mesin pencari. */
export function InfoPanel({open, title, onClose, children}: InfoPanelProps) {
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    scrollRef.current?.scrollTo({top: 0});
    closeBtnRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      // Pop-up QR di atas panel menutup dirinya sendiri lebih dulu.
      if (document.querySelectorAll('[role="dialog"]:not([hidden])').length > 1) return;
      onCloseRef.current();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      hidden={!open}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/50 backdrop-blur-sm sm:items-center sm:p-6"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="rks-result-enter relative flex max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:max-h-full sm:rounded-3xl"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-zinc-200 py-2 pr-3 pl-5 sm:pl-8">
          <p aria-hidden="true" className="text-sm font-semibold text-zinc-700">
            {title}
          </p>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label={`Tutup ${title}`}
            className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-zinc-700 transition hover:bg-zinc-100 hover:text-zinc-950"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <div ref={scrollRef} className="overflow-y-auto overscroll-contain">
          {children}
        </div>
      </div>
    </div>
  );
}
