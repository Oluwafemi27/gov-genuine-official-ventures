import { PALETTE } from '@/lib/palette';
import { appLink, asset } from '@/lib/paths';

interface HeroProps {
  readonly onOpenContact: () => void;
}

/** A CSS-drawn QR mark, matching the verification code GOV prints on results. */
function QrMark({ className = '' }: { readonly className?: string }) {
  return (
    <div
      className={`grid h-16 w-16 shrink-0 grid-cols-7 gap-[2px] rounded-md bg-white p-1.5 ${className}`}
      aria-hidden="true"
    >
      {Array.from({ length: 49 }, (_, i) => {
        const row = Math.floor(i / 7);
        const col = i % 7;
        const finder =
          (row < 2 && col < 2) ||
          (row < 2 && col > 4) ||
          (row > 4 && col < 2);
        const on = finder ? (row === 1 || col === 1 || (row === 0 && col === 0)) : (i * 7) % 3 === 0;
        return (
          <span
            key={i}
            className={`rounded-[1px] ${on ? 'bg-jungle' : 'bg-transparent'}`}
          />
        );
      })}
    </div>
  );
}

export function Hero({ onOpenContact }: HeroProps) {
  return (
    <section
      id="hero"
      className="on-dark relative isolate flex min-h-[100svh] flex-col justify-center overflow-hidden bg-jungle pb-20 pt-32"
    >
      {/* Photograph */}
      <div className="absolute inset-0 -z-20">
        <img
          src={asset('images/hero-classroom.jpg')}
          alt=""
          aria-hidden="true"
          className="h-full w-full object-cover object-center"
        />
      </div>
      <div className="absolute inset-0 -z-10 bg-hero-scrim" aria-hidden="true" />
      <div className="absolute inset-0 -z-10 bg-jungle-fade" aria-hidden="true" />

      {/* Decorative palette rail */}
      <div
        className="absolute inset-x-0 bottom-0 -z-10 h-[3px] bg-rule-emerald opacity-80"
        aria-hidden="true"
      />

      <div className="mx-auto grid w-full max-w-shell gap-10 px-5 sm:px-8 lg:grid-cols-[minmax(0,1fr)_26rem] lg:items-center lg:gap-10">
        {/* Copy */}
        <div className="max-w-2xl">
          <div className="animate-fade-up inline-flex items-center gap-2.5 rounded-full border border-white/15 bg-white/[0.06] px-4 py-2 backdrop-blur-sm">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-turquoise opacity-70" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-turquoise" />
            </span>
            <span className="text-[0.7rem] font-semibold uppercase tracking-[0.18em] text-white/75">
              Verified results for Nigerian schools
            </span>
          </div>

          <h1
            className="animate-fade-up mt-7 font-display text-display-xl font-bold text-white"
            style={{ animationDelay: '90ms' }}
          >
            School records your parents can{' '}
            <span className="bg-gradient-to-r from-quetzal via-iridescent to-turquoise bg-clip-text text-transparent">
              verify
            </span>
            .
          </h1>

          <p
            className="animate-fade-up mt-7 max-w-xl text-lg leading-relaxed text-white/70"
            style={{ animationDelay: '180ms' }}
          >
            GOV is the school-management and verified-result platform for Nigerian schools.
            Teachers submit scores, owners approve and sign them, parents confirm — and every
            school gets a public website of its own.
          </p>

          <div
            className="animate-fade-up mt-10 flex flex-col gap-3 sm:flex-row sm:items-center"
            style={{ animationDelay: '260ms' }}
          >
            <button
              type="button"
              onClick={onOpenContact}
              className="group inline-flex items-center justify-center gap-2.5 rounded-full bg-quetzal px-7 py-4 text-sm font-semibold text-white shadow-glow transition-all duration-300 ease-out-expo hover:-translate-y-0.5 hover:bg-iridescent"
            >
              Start your school website
              <svg
                viewBox="0 0 20 20"
                className="h-4 w-4 transition-transform duration-300 ease-out-expo group-hover:translate-x-1"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M4 10h12M11 5l5 5-5 5" />
              </svg>
            </button>
            <a
              href={appLink('portal')}
              className="inline-flex items-center justify-center gap-2 rounded-full border border-white/20 px-7 py-4 text-sm font-semibold text-white/85 transition-all duration-300 hover:border-white/40 hover:bg-white/5"
            >
              See how a result is published
            </a>
          </div>

          {/* Trust facts */}
          <dl
            className="animate-fade-up mt-10 grid max-w-2xl grid-cols-2 gap-x-6 gap-y-6 border-t border-white/10 pt-8 sm:grid-cols-4"
            style={{ animationDelay: '340ms' }}
          >
            {[
              { term: 'Owner-signed', detail: 'Before any result is published' },
              { term: 'Code + QR', detail: 'On every published report' },
              { term: 'Tenant-isolated', detail: "One school's records, only" },
              { term: 'NDPA', detail: 'Built for Nigerian data law' },
            ].map((fact) => (
              <div key={fact.term}>
                <dt className="font-display text-base font-semibold text-white">{fact.term}</dt>
                <dd className="mt-1 text-xs leading-relaxed text-white/50">{fact.detail}</dd>
              </div>
            ))}
          </dl>
        </div>

        {/* Floating verification card */}
        <div className="animate-scale-up hidden lg:block" style={{ animationDelay: '420ms' }}>
          <div className="relative">
            <div
              className="absolute -inset-6 -z-10 rounded-[2.5rem] opacity-40 blur-2xl"
              style={{ background: `radial-gradient(circle at 50% 40%, ${PALETTE.turquoise}, transparent 68%)` }}
              aria-hidden="true"
            />
            <div className="rounded-[1.75rem] border border-white/15 bg-white/[0.07] p-6 shadow-lift backdrop-blur-xl">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 rounded-full bg-quetzal/25 px-3 py-1.5 text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-turquoise">
                  <svg
                    viewBox="0 0 16 16"
                    className="h-3.5 w-3.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M3 8.5l3.2 3.2L13 4.8" />
                  </svg>
                  GOV verified
                </span>
                <span className="text-[0.68rem] font-semibold uppercase tracking-[0.16em] text-white/40">
                  First Term · 2026
                </span>
              </div>

              <h3 className="mt-5 font-display text-2xl font-semibold text-white">
                Bright Horizon Academy
              </h3>
              <p className="mt-1 text-sm text-white/50">Lagos · Verified school · JSS 2 Gold</p>

              <dl className="mt-5 space-y-0 border-y border-white/10">
                {[
                  ['Student', 'Chiamaka O.'],
                  ['Average', '84%'],
                  ['Position', '4 / 28'],
                  ['Days present', '58 / 60'],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="flex items-center justify-between border-b border-white/5 py-2.5 last:border-b-0"
                  >
                    <dt className="text-xs uppercase tracking-[0.12em] text-white/40">{label}</dt>
                    <dd className="text-sm font-semibold text-white/90">{value}</dd>
                  </div>
                ))}
              </dl>

              <div className="mt-5 flex items-center gap-4">
                <QrMark />
                <div>
                  <p className="text-[0.68rem] uppercase tracking-[0.14em] text-white/40">
                    Verification code
                  </p>
                  <p className="mt-1 font-mono text-base font-semibold tracking-wider text-white">
                    GOV-4471-2K9X
                  </p>
                  <p className="mt-1.5 text-xs text-white/45">
                    Signed and stamped by the school owner
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
