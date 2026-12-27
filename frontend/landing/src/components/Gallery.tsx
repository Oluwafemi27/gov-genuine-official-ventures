import { Reveal } from '@/components/Reveal';
import { GALLERY } from '@/data/site';

export function Gallery() {
  // A 4 x 3 editorial mosaic with no holes: 2x2 + 1 + 1 + 1x2 + 1x2 + 2x1 = 12 cells.
  const spans = [
    'lg:col-span-2 lg:row-span-2',
    'lg:col-span-1 lg:row-span-1',
    'lg:col-span-1 lg:row-span-1',
    'lg:col-span-1 lg:row-span-2',
    'lg:col-span-1 lg:row-span-2',
    'lg:col-span-2 lg:row-span-1',
  ] as const;

  return (
    <section id="gallery" className="bg-white py-14 sm:py-24 lg:py-32">
      <div className="mx-auto max-w-shell px-5 sm:px-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <Reveal>
              <span className="inline-flex items-center gap-2 text-[0.7rem] font-bold uppercase tracking-[0.2em] text-quetzal">
                <span className="h-px w-8 bg-quetzal/40" />
                In the classroom
              </span>
              <h2 className="mt-5 font-display text-display-md font-bold text-ink-900">
                Built for the school as it really runs.
              </h2>
            </Reveal>
          </div>
          <Reveal delay={90}>
            <p className="max-w-md text-base leading-relaxed text-ink-500">
              Registers, term sheets, staff rooms, gates and parents in the queue — the parts of
              school life that a management platform has to respect.
            </p>
          </Reveal>
        </div>

        <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:auto-rows-[11rem] lg:grid-cols-4">
          {GALLERY.map((item, index) => (
            <Reveal
              key={item.src}
              delay={(index % 4) * 70}
              className={`h-full ${spans[index] ?? 'lg:col-span-1 lg:row-span-1'}`}
            >
              <figure className="group relative h-full overflow-hidden rounded-2xl bg-ink-100">
                <img
                  src={item.src}
                  alt={item.alt}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-[900ms] ease-out-expo group-hover:scale-105"
                />
                <div
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-jungle/85 via-jungle/10 to-transparent opacity-70 transition-opacity duration-500 group-hover:opacity-95"
                  aria-hidden="true"
                />
                <figcaption className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-5">
                  <span className="font-display text-lg font-semibold text-white">
                    {item.caption}
                  </span>
                  <span className="text-[0.62rem] text-white/45 opacity-0 transition-opacity duration-500 group-hover:opacity-100">
                    {item.credit}
                  </span>
                </figcaption>
              </figure>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
