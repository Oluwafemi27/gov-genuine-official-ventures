import { Reveal } from '@/components/Reveal';
import { ROLES } from '@/data/roles';
import { ROLE_SHADE_NAMES, PALETTE, roleTokens } from '@/lib/palette';

/**
 * The role rail.
 *
 * Each role is rendered with exactly one palette shade, assigned in palette
 * order. The gradient on a card only ever steps through that role's own hue,
 * so no two role surfaces share a colour.
 */
export function Roles() {
  return (
    <section id="roles" className="on-dark relative overflow-hidden bg-jungle py-14 sm:py-24 lg:py-32">
      {/* Ambient depth */}
      <div
        className="pointer-events-none absolute -left-40 top-20 h-[36rem] w-[36rem] rounded-full opacity-[0.16] blur-[110px]"
        style={{ background: `radial-gradient(circle, ${PALETTE.quetzal}, transparent 70%)` }}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -right-40 bottom-10 h-[32rem] w-[32rem] rounded-full opacity-[0.13] blur-[110px]"
        style={{ background: `radial-gradient(circle, ${PALETTE.tropical}, transparent 70%)` }}
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-shell px-5 sm:px-8">
        <div className="max-w-3xl">
          <Reveal>
            <span className="inline-flex items-center gap-2 text-[0.7rem] font-bold uppercase tracking-[0.2em] text-olive">
              <span className="h-px w-8 bg-olive/40" />
              Six roles, six workspaces
            </span>
            <h2 className="mt-5 font-display text-display-md font-bold text-white">
              Everyone in the school sees their own part of GOV.
            </h2>
          </Reveal>
          <Reveal delay={90}>
            <p className="mt-6 text-lg leading-relaxed text-white/60">
              A teacher should not see the fee ledger. A parent should not see the school’s
              accounts. Every role gets a workspace built for it — and its own colour, assigned
              in the GOV palette order.
            </p>
          </Reveal>
        </div>

        {/* Palette order legend */}
        <Reveal delay={140}>
          <ol className="mt-12 flex flex-wrap items-center gap-x-2 gap-y-3 border-y border-white/10 py-5">
            {ROLES.map((role, index) => {
              const tokens = roleTokens(role.id);
              return (
                <li key={role.id} className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: tokens.mark }}
                    aria-hidden="true"
                  />
                  <span className="text-xs font-semibold uppercase tracking-[0.12em] text-white/55">
                    {role.name}
                  </span>
                  <span className="sr-only">uses {ROLE_SHADE_NAMES[role.id]}</span>
                  {index < ROLES.length - 1 ? (
                    <span className="ml-1 text-white/20" aria-hidden="true">
                      →
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ol>
        </Reveal>

        {/* Role cards */}
        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {ROLES.map((role, index) => {
            const tokens = roleTokens(role.id);

            return (
              <Reveal key={role.id} delay={(index % 3) * 90}>
                <article
                  className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-white/10 bg-white/[0.035] p-7 transition-all duration-500 ease-out-expo hover:-translate-y-1.5"
                  style={{ ['--role' as string]: tokens.base }}
                  onMouseEnter={(event) => {
                    event.currentTarget.style.borderColor = `${tokens.base}66`;
                    event.currentTarget.style.boxShadow = `0 28px 60px -28px ${tokens.base}80`;
                  }}
                  onMouseLeave={(event) => {
                    event.currentTarget.style.borderColor = '';
                    event.currentTarget.style.boxShadow = '';
                  }}
                >
                  {/* Role-only gradient wash */}
                  <div
                    className="pointer-events-none absolute inset-x-0 top-0 h-32 opacity-45 transition-opacity duration-500 group-hover:opacity-70"
                    style={{
                      background: `linear-gradient(180deg, ${tokens.base}59 0%, transparent 100%)`,
                    }}
                    aria-hidden="true"
                  />

                  <div className="relative flex items-start justify-between gap-4">
                    <div
                      className="relative h-20 w-20 shrink-0 overflow-hidden rounded-full p-[3px]"
                      style={{ background: `linear-gradient(140deg, ${tokens.tint}, ${tokens.deep})` }}
                    >
                      <img
                        src={role.portrait}
                        alt={role.portraitAlt}
                        className="h-full w-full rounded-full object-cover"
                        loading="lazy"
                        width={720}
                        height={720}
                      />
                    </div>

                    <span className="mt-1 font-mono text-xs font-semibold tabular-nums text-white/25">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                  </div>

                  <div className="relative mt-6">
                    <p className="text-[0.68rem] font-bold uppercase tracking-[0.18em] text-white/35">
                      {role.kicker}
                    </p>
                    <h3 className="mt-2 font-display text-2xl font-semibold text-white">
                      {role.name}
                    </h3>

                    <span
                      className="mt-3 inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[0.68rem] font-bold uppercase tracking-[0.14em]"
                      style={{
                        color: tokens.on,
                        backgroundColor: tokens.base,
                      }}
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: tokens.on }}
                        aria-hidden="true"
                      />
                      {ROLE_SHADE_NAMES[role.id]}
                    </span>

                    <p className="mt-4 font-display text-lg font-medium leading-snug text-white/85">
                      {role.tagline}
                    </p>
                  </div>

                  <ul className="relative mt-6 space-y-3 border-t border-white/10 pt-6">
                    {role.capabilities.map((capability) => (
                      <li key={capability} className="flex items-start gap-3 text-sm text-white/55">
                        <span
                          className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full"
                          style={{ backgroundColor: tokens.mark }}
                          aria-hidden="true"
                        />
                        {capability}
                      </li>
                    ))}
                  </ul>

                  <div className="relative mt-auto pt-6">
                    <span
                      className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em]"
                      style={{ color: tokens.mark }}
                    >
                      {role.stage}
                      <svg
                        viewBox="0 0 20 20"
                        className="h-3.5 w-3.5 transition-transform duration-300 ease-out-expo group-hover:translate-x-1"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M4 10h12M11 5l5 5-5 5" />
                      </svg>
                    </span>
                  </div>
                </article>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
