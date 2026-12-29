import { useEffect, useState } from 'react';
import { NAV_LINKS } from '@/data/site';
import { PALETTE } from '@/lib/palette';
import { appLink } from '@/lib/paths';

/** The GOV monogram - a seal built from the palette, not a generic mark. */
export function BrandMark({ className = 'h-9 w-9' }: { readonly className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} role="img" aria-label="GOV">
      <title>GOV</title>
      <defs>
        <linearGradient id="gov-mark" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={PALETTE.quetzal} />
          <stop offset="52%" stopColor={PALETTE.tropical} />
          <stop offset="100%" stopColor={PALETTE.jungle} />
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="40" height="40" rx="11" fill="url(#gov-mark)" />
      <path
        d="M25.6 13.4a8 8 0 1 0 0 13.2v-5.2h-8.2v3.2h4.8v.9a4.4 4.4 0 1 1-4.4-4.4c1.2 0 2.3.5 3.1 1.3z"
        fill="#ffffff"
      />
      <circle cx="31.5" cy="8.5" r="3.4" fill={PALETTE.olive} />
    </svg>
  );
}

export function Wordmark({ className = '' }: { readonly className?: string }) {
  return (
    <span className={`flex items-baseline gap-2 ${className}`}>
      <span className="font-display text-2xl font-bold tracking-tight text-white">GOV</span>
      <span className="hidden text-[0.62rem] font-semibold uppercase tracking-[0.24em] text-white/45 sm:inline">
        Genuine Official Ventures
      </span>
    </span>
  );
}

interface NavProps {
  readonly onOpenContact: () => void;
}

export function Nav({ onOpenContact }: NavProps) {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-white focus:px-5 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-jungle"
      >
        Skip to content
      </a>

      <header
        className={`on-dark fixed inset-x-0 top-0 z-50 transition-all duration-500 ease-out-expo ${
          scrolled
            ? 'border-b border-white/10 bg-jungle/85 backdrop-blur-xl'
            : 'border-b border-transparent bg-transparent'
        }`}
      >
        <nav
          aria-label="Main"
          className="mx-auto flex h-[72px] max-w-shell items-center justify-between px-5 sm:px-8"
        >
          <a href="#hero" className="flex items-center gap-3" onClick={() => setOpen(false)}>
            <BrandMark />
            <Wordmark />
          </a>

          <ul className="hidden items-center gap-5 xl:gap-8 lg:flex">
            {NAV_LINKS.map((link) => (
              <li key={link.href}>
                <a
                  href={link.href}
                  className="group relative text-sm font-medium text-white/70 transition-colors hover:text-white"
                >
                  {link.label}
                  <span className="absolute -bottom-1.5 left-0 h-px w-0 bg-olive transition-all duration-300 ease-out-expo group-hover:w-full" />
                </a>
              </li>
            ))}
          </ul>

          <div className="flex items-center gap-3">
            <a
              href={appLink('login')}
            className="inline-flex items-center rounded-full border border-white/15 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-white/10 sm:border-0 sm:px-0 sm:py-0 sm:text-white/70 sm:hover:bg-transparent sm:hover:text-white"
            >
              Log in
            </a>
            <button
              type="button"
              onClick={onOpenContact}
              className="hidden rounded-full bg-quetzal px-5 py-2.5 text-sm font-semibold text-white shadow-glow transition-all duration-300 ease-out-expo hover:-translate-y-0.5 hover:bg-iridescent sm:inline-flex"
            >
              Launch your school
            </button>

            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-label={open ? 'Close menu' : 'Open menu'}
              aria-expanded={open}
              className="grid h-11 w-11 place-items-center rounded-full border border-white/15 text-white transition-colors hover:bg-white/10 lg:hidden"
            >
              <span className="relative block h-4 w-5">
                <span
                  className={`absolute left-0 h-[1.5px] w-5 bg-current transition-all duration-300 ease-out-expo ${
                    open ? 'top-1/2 rotate-45' : 'top-0'
                  }`}
                />
                <span
                  className={`absolute left-0 top-1/2 h-[1.5px] w-5 -translate-y-1/2 bg-current transition-all duration-300 ${
                    open ? 'opacity-0' : 'opacity-100'
                  }`}
                />
                <span
                  className={`absolute left-0 h-[1.5px] w-5 bg-current transition-all duration-300 ease-out-expo ${
                    open ? 'top-1/2 -rotate-45' : 'top-[15px]'
                  }`}
                />
              </span>
            </button>
          </div>
        </nav>
      </header>

      {/* Mobile drawer */}
      <div
        className={`fixed inset-0 z-40 lg:hidden ${open ? '' : 'pointer-events-none'}`}
        aria-hidden={!open}
      >
        <div
          className={`absolute inset-0 bg-jungle/95 backdrop-blur-xl transition-opacity duration-400 ${
            open ? 'opacity-100' : 'opacity-0'
          }`}
          onClick={() => setOpen(false)}
        />
        <div
          className={`absolute inset-x-0 top-0 px-5 pb-10 pt-24 transition-all duration-500 ease-out-expo ${
            open ? 'translate-y-0 opacity-100' : '-translate-y-6 opacity-0'
          }`}
        >
          <ul className="flex flex-col gap-1">
            {NAV_LINKS.map((link, index) => (
              <li key={link.href}>
                <a
                  href={link.href}
                  onClick={() => setOpen(false)}
                  className="flex items-baseline gap-4 border-b border-white/10 py-3 font-display text-2xl font-semibold text-white/90 transition-colors hover:text-white"
                  style={{ transitionDelay: `${index * 40}ms` }}
                >
                  <span className="font-sans text-xs font-semibold tabular-nums text-olive/80">
                    0{index + 1}
                  </span>
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onOpenContact();
            }}
            className="mt-8 w-full rounded-full bg-quetzal px-6 py-4 text-sm font-semibold text-white"
          >
            Launch your school
          </button>
          <div className="mt-4 flex items-center justify-center gap-6">
            <a
              href={appLink('login')}
              onClick={() => setOpen(false)}
              className="text-sm font-semibold text-white/70 transition-colors hover:text-white"
            >
              Log in
            </a>
            <a
              href={appLink('login')}
              onClick={() => setOpen(false)}
              className="text-sm font-semibold text-white/70 transition-colors hover:text-white"
            >
              Join free
            </a>
          </div>
        </div>
      </div>
    </>
  );
}
