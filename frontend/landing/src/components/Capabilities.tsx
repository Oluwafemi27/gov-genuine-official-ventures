import { Icon } from '@/components/icons/Icon';
import { Reveal } from '@/components/Reveal';
import { CAPABILITIES } from '@/data/features';

export function Capabilities() {
  return (
    <section id="capabilities" className="relative bg-white py-14 sm:py-24 lg:py-32">
      <div className="mx-auto max-w-shell px-5 sm:px-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <Reveal>
              <span className="inline-flex items-center gap-2 text-[0.7rem] font-bold uppercase tracking-[0.2em] text-quetzal">
                <span className="h-px w-8 bg-quetzal/40" />
                Capabilities
              </span>
              <h2 className="mt-5 font-display text-display-md font-bold text-ink-900">
                The work a school already does, done properly.
              </h2>
            </Reveal>
          </div>
          <Reveal delay={90}>
            <p className="max-w-md text-base leading-relaxed text-ink-500">
              Nothing here is a placeholder. Each of these is a shipped part of GOV, running on
              tenant-isolated records with versioned writes and signed, publishable output.
            </p>
          </Reveal>
        </div>

        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {CAPABILITIES.map((capability, index) => (
            <Reveal key={capability.title} delay={(index % 3) * 80}>
              <article className="group h-full rounded-2xl border border-ink-200 bg-white p-7 transition-all duration-500 ease-out-expo hover:-translate-y-1 hover:border-quetzal/30 hover:shadow-lift">
                <span className="grid h-14 w-14 place-items-center rounded-xl bg-ink-50 text-quetzal transition-colors duration-500 group-hover:bg-quetzal group-hover:text-white">
                  <Icon name={capability.icon} size={26} />
                </span>
                <h3 className="mt-6 font-display text-xl font-semibold text-ink-900">
                  {capability.title}
                </h3>
                <p className="mt-3 text-[0.95rem] leading-relaxed text-ink-500">{capability.body}</p>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
