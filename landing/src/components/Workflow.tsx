import { Reveal } from '@/components/Reveal';
import { WORKFLOW } from '@/data/features';
import { ROLE_SHADE_NAMES, roleTokens } from '@/lib/palette';

/**
 * The result flow.
 *
 * Each step belongs to one role, so each step carries only that role's shade.
 * The connector stays neutral so no colour is shared across roles.
 */
export function Workflow() {
  return (
    <section id="workflow" className="relative overflow-hidden bg-ink-50 py-14 sm:py-24 lg:py-32">
      <div className="mx-auto max-w-shell px-5 sm:px-8">
        <div className="max-w-2xl">
          <Reveal>
            <span className="inline-flex items-center gap-2 text-[0.7rem] font-bold uppercase tracking-[0.2em] text-quetzal">
              <span className="h-px w-8 bg-quetzal/40" />
              How a result travels
            </span>
            <h2 className="mt-5 font-display text-display-md font-bold text-ink-900">
              Three steps between a mark and a parent.
            </h2>
            <p className="mt-6 text-lg leading-relaxed text-ink-500">
              The chain is short on purpose. Nothing is published until the school owner has
              reviewed it, and nothing can be quietly edited afterwards.
            </p>
          </Reveal>
        </div>

        <div className="relative mt-16">
          {/* Neutral connector */}
          <div
            className="pointer-events-none absolute left-0 right-0 top-[3.25rem] hidden h-px bg-ink-200 lg:block"
            aria-hidden="true"
          />

          <ol className="grid gap-10 lg:grid-cols-3 lg:gap-8">
            {WORKFLOW.map((step, index) => {
              const tokens = roleTokens(step.role);

              return (
                <Reveal key={step.number} delay={index * 110}>
                  <li className="relative">
                    <div className="flex items-center gap-4">
                      <span
                        className="grid h-[4.25rem] w-[4.25rem] shrink-0 place-items-center rounded-full border-[1.5px] bg-white font-mono text-lg font-bold"
                        style={{
                          color: tokens.onLight,
                          borderColor: `${tokens.base}55`,
                          boxShadow: `0 12px 28px -16px ${tokens.base}`,
                        }}
                      >
                        {step.number}
                      </span>
                      <span
                        className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[0.66rem] font-bold uppercase tracking-[0.14em]"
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
                        {ROLE_SHADE_NAMES[step.role]}
                      </span>
                    </div>

                    <h3 className="mt-7 font-display text-2xl font-semibold text-ink-900">
                      {step.title}
                    </h3>
                    <p className="mt-3.5 leading-relaxed text-ink-500">{step.body}</p>
                  </li>
                </Reveal>
              );
            })}
          </ol>
        </div>
      </div>
    </section>
  );
}
