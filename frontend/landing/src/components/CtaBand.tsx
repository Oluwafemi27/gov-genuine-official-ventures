import { useState, type FormEvent } from 'react';
import { Icon } from '@/components/icons/Icon';
import { Reveal } from '@/components/Reveal';
import { TRUST_RAIL } from '@/data/features';
import { PALETTE } from '@/lib/palette';

const SUPPORT_WHATSAPP = (import.meta.env.VITE_SUPPORT_WHATSAPP || '2347030991845').replace(/\D/g, '');

interface CtaBandProps {
  readonly focusSignal: number;
}

export function CtaBand({ focusSignal }: CtaBandProps) {
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!SUPPORT_WHATSAPP) return;
    const form = new FormData(event.currentTarget);
    const message = [
      'New school callback request',
      `School: ${String(form.get('school') ?? '').trim()}`,
      `Work email: ${String(form.get('email') ?? '').trim()}`,
      `Phone: ${String(form.get('phone') ?? '').trim()}`,
    ].join('\n');
    window.location.assign(
      `https://wa.me/${SUPPORT_WHATSAPP}?${new URLSearchParams({ text: message })}`,
    );
  };

  return (
    <section id="contact" className="on-dark relative overflow-hidden bg-jungle py-14 sm:py-24 lg:py-32">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-rule-emerald opacity-70"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-40 left-1/2 h-[40rem] w-[60rem] -translate-x-1/2 rounded-full opacity-[0.18] blur-[120px]"
        style={{ background: `radial-gradient(circle, ${PALETTE.quetzal}, transparent 68%)` }}
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-shell px-5 sm:px-8">
        <div className="grid gap-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] lg:gap-20">
          <div>
            <Reveal>
              <span className="inline-flex items-center gap-2 text-[0.7rem] font-bold uppercase tracking-[0.2em] text-olive">
                <span className="h-px w-8 bg-olive/40" />
                Get started
              </span>
              <h2 className="mt-5 font-display text-display-md font-bold text-white">
                Put your school on GOV.
              </h2>
              <p className="mt-6 max-w-xl text-lg leading-relaxed text-white/60">
                Tell us about the school and we will set up your workspace, walk your teachers
                through score entry, and publish your first public page.
              </p>
            </Reveal>

            <Reveal delay={90}>
              <ul className="mt-10 grid gap-4 sm:grid-cols-2">
                {[
                  'Owner and teacher onboarding included',
                  'CAC and school verification support',
                  'Public website published on your domain',
                  'Parent SMS and result lookups switched on',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-3 text-sm text-white/70">
                    <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-olive/15 text-olive">
                      <svg
                        viewBox="0 0 16 16"
                        className="h-3 w-3"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M3 8.5l3.2 3.2L13 4.8" />
                      </svg>
                    </span>
                    {item}
                  </li>
                ))}
              </ul>
            </Reveal>

            <Reveal delay={140}>
              <div id="security" className="mt-14 border-t border-white/10 pt-8">
                <p className="text-[0.68rem] font-bold uppercase tracking-[0.18em] text-white/35">
                  Secure by design
                </p>
                <div className="mt-5 grid gap-5 sm:grid-cols-2">
                  {TRUST_RAIL.map((item) => (
                    <div key={item.label} className="flex items-start gap-3">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/[0.06] text-olive">
                        <Icon name={item.icon} size={18} />
                      </span>
                      <span>
                        <span className="block text-sm font-semibold text-white/85">
                          {item.label}
                        </span>
                        <span className="mt-0.5 block text-xs leading-relaxed text-white/45">
                          {item.detail}
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </Reveal>
          </div>

          {/* Form */}
          <Reveal delay={120}>
            <div className="rounded-3xl border border-white/12 bg-white/[0.05] p-7 backdrop-blur-sm sm:p-9">
              {submitted ? (
                <div className="flex min-h-[26rem] flex-col items-center justify-center text-center">
                  <span className="grid h-16 w-16 place-items-center rounded-full bg-quetzal/20 text-quetzal">
                    <svg
                      viewBox="0 0 24 24"
                      className="h-8 w-8"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M4 12.5l5.2 5.2L20 6.9" />
                    </svg>
                  </span>
                  <h3 className="mt-6 font-display text-2xl font-semibold text-white">
                    We have your details.
                  </h3>
                  <p className="mt-3 max-w-sm text-sm leading-relaxed text-white/55">
                    A member of the GOV team will reach out on the number you gave us to set up
                    your school workspace.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSubmitted(false)}
                    className="mt-8 rounded-full border border-white/20 px-6 py-3 text-sm font-semibold text-white/80 transition-colors hover:bg-white/5"
                  >
                    Send another request
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-5" key={focusSignal}>
                  <div>
                    <h3 className="font-display text-2xl font-semibold text-white">
                      Start your school
                    </h3>
                    <p className="mt-2 text-sm text-white/45">
                      No card, no commitment. We will call you first.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="school"
                      className="block text-xs font-semibold uppercase tracking-[0.12em] text-white/50"
                    >
                      School name
                    </label>
                    <input
                      id="school"
                      name="school"
                      type="text"
                      required
                      autoComplete="organization"
                      placeholder="Bright Horizon Academy"
                      className="mt-2 w-full rounded-xl border border-white/15 bg-white/[0.06] px-4 py-3.5 text-sm text-white placeholder:text-white/25 outline-none transition-colors focus:border-turquoise/70 focus:bg-white/[0.09]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="email"
                      className="block text-xs font-semibold uppercase tracking-[0.12em] text-white/50"
                    >
                      Work email
                    </label>
                    <input
                      id="email"
                      name="email"
                      type="email"
                      required
                      autoComplete="email"
                      placeholder="proprietor@school.ng"
                      className="mt-2 w-full rounded-xl border border-white/15 bg-white/[0.06] px-4 py-3.5 text-sm text-white placeholder:text-white/25 outline-none transition-colors focus:border-turquoise/70 focus:bg-white/[0.09]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="phone"
                      className="block text-xs font-semibold uppercase tracking-[0.12em] text-white/50"
                    >
                      Phone number
                    </label>
                    <input
                      id="phone"
                      name="phone"
                      type="tel"
                      required
                      autoComplete="tel"
                      placeholder="0803 000 0000"
                      className="mt-2 w-full rounded-xl border border-white/15 bg-white/[0.06] px-4 py-3.5 text-sm text-white placeholder:text-white/25 outline-none transition-colors focus:border-turquoise/70 focus:bg-white/[0.09]"
                    />
                  </div>

                  <button
                    type="submit"
                    className="group inline-flex w-full items-center justify-center gap-2.5 rounded-full bg-quetzal px-7 py-4 text-sm font-semibold text-white shadow-glow transition-all duration-300 ease-out-expo hover:-translate-y-0.5 hover:bg-iridescent"
                  >
                    Continue to WhatsApp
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

                  <p className="text-center text-[0.7rem] leading-relaxed text-white/35">
                    We handle your details under the Nigeria Data Protection Act. School records
                    stay yours.
                  </p>
                </form>
              )}
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
