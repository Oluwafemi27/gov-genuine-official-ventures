import { BrandMark } from '@/components/Nav';
import { Icon } from '@/components/icons/Icon';
import { FOOTER_COLUMNS, PHOTO_CREDITS, SOCIALS } from '@/data/site';
import { appLink } from '@/lib/paths';

export function Footer() {
  return (
    <footer className="on-dark relative border-t border-white/10 bg-jungle pt-16">
      <div className="mx-auto max-w-shell px-5 sm:px-8">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))] lg:gap-8">
          {/* Brand */}
          <div>
            <div className="flex items-center gap-3">
              <BrandMark className="h-10 w-10" />
              <span className="font-display text-xl font-bold text-white">GOV</span>
            </div>
            <p className="mt-2 text-[0.62rem] font-semibold uppercase tracking-[0.22em] text-white/35">
              Genuine Official Ventures
            </p>
            <p className="mt-6 max-w-sm text-sm leading-relaxed text-white/50">
              The school-management and verified-result platform for Nigerian schools. One
              record, six roles, and a result any parent can check.
            </p>

            <div className="mt-7 flex flex-wrap gap-2.5">
              {SOCIALS.map((social) => (
                <a
                  key={social.icon}
                  href={social.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={social.label}
                  title={social.label}
                  className="grid h-10 w-10 place-items-center rounded-full border border-white/12 text-white/55 transition-all duration-300 hover:-translate-y-0.5 hover:border-quetzal/60 hover:bg-quetzal/15 hover:text-white"
                >
                  <Icon name={social.icon} size={17} />
                </a>
              ))}
            </div>

            <div className="mt-7 flex items-center gap-5 text-sm">
              <a
                href={appLink('login')}
                className="font-semibold text-white/70 transition-colors hover:text-white"
              >
                Log in
              </a>
              <a
                href={appLink('login')}
                className="font-semibold text-white/70 transition-colors hover:text-white"
              >
                Join free
              </a>
            </div>
          </div>

          {/* Link columns */}
          {FOOTER_COLUMNS.map((column) => (
            <div key={column.heading}>
              <h3 className="text-[0.68rem] font-bold uppercase tracking-[0.18em] text-white/40">
                {column.heading}
              </h3>
              <ul className="mt-5 space-y-3">
                {column.links.map((link) => (
                  <li key={`${column.heading}-${link.label}`}>
                    <a
                      href={link.href}
                      className="text-sm text-white/55 transition-colors hover:text-white"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Legal strip */}
        <div className="mt-16 flex flex-col gap-6 border-t border-white/10 py-8 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-xs text-white/35">
              © {new Date().getFullYear()} Genuine Official Ventures. GOV and Genuine Official
              Ventures are trademarks of Genuine Official Ventures.
            </p>
            <p className="mt-2 text-xs text-white/35">
              Designed and coded by{' '}
              <span className="font-semibold tracking-wide text-white/70">Divine Derrick</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            {['Privacy notice', 'Terms of use', 'Data protection', 'Security'].map((item) => (
              <a
                key={item}
                href="#contact"
                className="text-xs font-medium text-white/40 transition-colors hover:text-white"
              >
                {item}
              </a>
            ))}
          </div>
        </div>

        <p className="border-t border-white/5 py-6 text-[0.68rem] leading-relaxed text-white/25">
          Photography from Pexels: {PHOTO_CREDITS.join(', ')}. Icons from Simple Icons (CC0 1.0).
          GOV handles school records under the Nigeria Data Protection Act 2023.
        </p>
      </div>
    </footer>
  );
}
