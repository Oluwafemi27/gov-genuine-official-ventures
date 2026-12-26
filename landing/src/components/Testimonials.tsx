import { Reveal } from '@/components/Reveal';
import { TESTIMONIALS } from '@/data/site';
import { roleTokens } from '@/lib/palette';

export function Testimonials() {
  return (
    <section id="voices" className="bg-ink-50 py-14 sm:py-24 lg:py-32">
      <div className="mx-auto max-w-shell px-5 sm:px-8">
        <div className="max-w-2xl">
          <Reveal>
            <span className="inline-flex items-center gap-2 text-[0.7rem] font-bold uppercase tracking-[0.2em] text-quetzal">
              <span className="h-px w-8 bg-quetzal/40" />
              In their words
            </span>
            <h2 className="mt-5 font-display text-display-md font-bold text-ink-900">
              Three voices from around one school.
            </h2>
            <p className="mt-5 text-sm text-ink-400">
              Sample quotes, shown to illustrate the three perspectives that decide whether a
              result platform works.
            </p>
          </Reveal>
        </div>

        <div className="mt-14 grid gap-6 lg:grid-cols-3">
          {TESTIMONIALS.map((testimonial, index) => {
            const tokens = roleTokens(testimonial.role);

            return (
              <Reveal key={testimonial.name} delay={index * 90}>
                <figure
                  className="relative flex h-full flex-col rounded-2xl border border-ink-200 bg-white p-7 shadow-card transition-all duration-500 ease-out-expo hover:-translate-y-1"
                  style={{ ['--quote-tone' as string]: tokens.base }}
                >
                  <span
                    className="absolute inset-x-7 top-0 h-[3px] rounded-b-full"
                    style={{ backgroundColor: tokens.base }}
                    aria-hidden="true"
                  />

                  <svg
                    viewBox="0 0 32 24"
                    className="h-7 w-9 opacity-25"
                    fill="currentColor"
                    style={{ color: tokens.onLight }}
                    aria-hidden="true"
                  >
                    <path d="M0 24V13.7C0 5.9 4.1 1 12.2 0v5.1C7.9 5.8 5.6 8.4 5.6 12.3h6.6V24H0zm19.8 0V13.7C19.8 5.9 23.9 1 32 0v5.1c-4.3.7-6.6 3.3-6.6 7.2H32V24H19.8z" />
                  </svg>

                  <blockquote className="mt-5 flex-1 leading-relaxed text-ink-700">
                    {testimonial.quote}
                  </blockquote>

                  <figcaption className="mt-7 flex items-center gap-4 border-t border-ink-100 pt-6">
                    <span
                      className="h-14 w-14 shrink-0 overflow-hidden rounded-full p-[2.5px]"
                      style={{ backgroundColor: tokens.base }}
                    >
                      <img
                        src={testimonial.avatar}
                        alt={testimonial.avatarAlt}
                        loading="lazy"
                        className="h-full w-full rounded-full object-cover"
                        width={640}
                        height={640}
                      />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-display text-base font-semibold text-ink-900">
                        {testimonial.name}
                      </span>
                      <span className="block truncate text-xs text-ink-400">
                        {testimonial.position} · {testimonial.school}
                      </span>
                    </span>
                  </figcaption>
                </figure>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
