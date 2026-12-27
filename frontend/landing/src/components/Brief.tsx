import { Counter } from '@/components/Counter';
import { Reveal } from '@/components/Reveal';
import { STATS } from '@/data/features';
import { asset } from '@/lib/paths';

export function Brief() {
  return (
    <section id="platform" className="relative bg-ink-50 py-14 sm:py-24 lg:py-32">
      <div className="mx-auto max-w-shell px-5 sm:px-8">
        <div className="grid gap-14 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-center lg:gap-20">
          {/* Portrait */}
          <Reveal>
            <div className="relative">
              <div
                className="absolute -inset-3 -z-10 rounded-[2rem] bg-gradient-to-br from-quetzal/12 via-transparent to-turquoise/12"
                aria-hidden="true"
              />
              <div className="overflow-hidden rounded-[1.5rem] shadow-lift">
                <img
                  src={asset('images/editorial-owner.jpg')}
                  alt="A Nigerian school proprietor in a suit and traditional headwrap"
                  className="h-full w-full object-cover"
                  loading="lazy"
                  width={1200}
                  height={1400}
                />
              </div>

              <div className="absolute -bottom-6 -right-4 max-w-[15rem] rounded-2xl border border-white/60 bg-white/90 p-5 shadow-card backdrop-blur sm:-right-8">
                <p className="font-display text-2xl sm:text-3xl font-bold text-quetzal">
                  <Counter value={100} suffix="%" />
                </p>
                <p className="mt-1.5 text-xs font-semibold leading-snug text-ink-600">
                  of published results are approved and signed by the school owner
                </p>
              </div>
            </div>
          </Reveal>

          {/* Copy */}
          <div>
            <Reveal>
              <span className="inline-flex items-center gap-2 text-[0.7rem] font-bold uppercase tracking-[0.2em] text-quetzal">
                <span className="h-px w-8 bg-quetzal/40" />
                The platform
              </span>
              <h2 className="mt-5 font-display text-display-md font-bold text-ink-900">
                One record of truth for the whole school.
              </h2>
            </Reveal>

            <Reveal delay={90}>
              <p className="mt-6 text-lg leading-relaxed text-ink-600">
                Most Nigerian schools still run on a stack of hardback registers, shared
                spreadsheets, WhatsApp groups and printed result slips. GOV replaces all of it
                with a single server-backed record that every role sees the right part of.
              </p>
            </Reveal>

            <Reveal delay={150}>
              <p className="mt-5 leading-relaxed text-ink-500">
                A teacher enters scores for the class they own. The owner reviews them and signs
                with their signature and school stamp. Parents pull the published report from the
                student portal or a result checker. Every step leaves a trail, and every school’s
                data stays isolated from every other school’s.
              </p>
            </Reveal>

            <Reveal delay={210}>
              <ul className="mt-9 space-y-4">
                {[
                  'Registers, scores and fees in one place — not three',
                  'Role-scoped access, enforced on the server',
                  'Signed, stamped transcripts you can print or export',
                ].map((point) => (
                  <li key={point} className="flex items-start gap-3.5">
                    <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-quetzal/12 text-quetzal">
                      <svg
                        viewBox="0 0 16 16"
                        className="h-3.5 w-3.5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M3 8.5l3.2 3.2L13 4.8" />
                      </svg>
                    </span>
                    <span className="text-ink-700">{point}</span>
                  </li>
                ))}
              </ul>
            </Reveal>
          </div>
        </div>

        {/* Counters */}
        <div className="mt-24 grid gap-px overflow-hidden rounded-2xl border border-ink-200 bg-ink-200 sm:grid-cols-3">
          {STATS.map((stat, index) => (
            <Reveal key={stat.label} delay={index * 80}>
              <div className="h-full bg-white p-8 transition-colors duration-500 hover:bg-ink-50">
                <p className="font-display text-4xl sm:text-5xl font-bold text-jungle">
                  <Counter value={stat.value} suffix={stat.suffix} />
                </p>
                <p className="mt-3 font-display text-lg font-semibold text-ink-800">{stat.label}</p>
                <p className="mt-2 text-sm leading-relaxed text-ink-500">{stat.detail}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
