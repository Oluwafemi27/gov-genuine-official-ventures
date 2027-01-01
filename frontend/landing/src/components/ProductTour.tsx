import type { ReactNode } from 'react';
import { Reveal } from '@/components/Reveal';
import { PALETTE } from '@/lib/palette';

interface FrameProps {
  readonly url: string;
  readonly caption: string;
  readonly children: ReactNode;
}

/** A browser chrome frame so the mockups read as real product screens. */
function Frame({ url, caption, children }: FrameProps) {
  return (
    <figure className="group">
      <div className="overflow-hidden rounded-2xl border border-white/10 bg-ink-900 shadow-lift transition-transform duration-500 ease-out-expo group-hover:-translate-y-1.5">
        <div className="flex items-center gap-2 border-b border-white/10 bg-ink-800 px-4 py-3">
          <span className="h-2.5 w-2.5 rounded-full bg-white/20" />
          <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
          <span className="h-2.5 w-2.5 rounded-full bg-white/10" />
          <span className="ml-2 flex-1 truncate rounded-md bg-white/[0.06] px-3 py-1 text-[0.66rem] font-medium text-white/45">
            {url}
          </span>
        </div>
        {children}
      </div>
      <figcaption className="mt-4 font-display text-base font-semibold text-white/80">
        {caption}
      </figcaption>
    </figure>
  );
}

function Chip({ tone, children }: { readonly tone: string; readonly children: ReactNode }) {
  return (
    <span
      className="inline-flex items-center rounded-full px-2 py-0.5 text-[0.6rem] font-bold uppercase tracking-[0.08em]"
      style={{ color: tone, backgroundColor: `${tone}1a` }}
    >
      {children}
    </span>
  );
}

/** Owner dashboard: classes, teachers and unpublished results at a glance. */
function OwnerDashboard() {
  const stats: readonly (readonly [string, string])[] = [
    ['248', 'Pupils'],
    ['12', 'Classes'],
    ['9', 'Teachers'],
  ];

  const classes: readonly (readonly [string, string, string, string])[] = [
    ['JSS 2 Gold', 'First Term', 'Submitted', PALETTE.tropical],
    ['SSS 1 Science', 'First Term', 'Approved', PALETTE.quetzal],
    ['SSS 2 Arts', 'Second Term', 'Draft', PALETTE.olive],
  ];

  return (
    <Frame url="privateschools.tech/dashboard" caption="Owner dashboard">
      <div className="flex bg-white">
        <aside className="hidden w-[8.5rem] shrink-0 border-r border-ink-100 p-3 sm:block">
          <div className="flex items-center gap-1.5">
            <span className="grid h-5 w-5 place-items-center rounded bg-quetzal text-[0.55rem] font-bold text-white">
              G
            </span>
            <span className="text-[0.66rem] font-bold text-ink-800">GOV</span>
          </div>
          <div className="mt-4 space-y-1.5">
            {['Dashboard', 'Classes', 'Team', 'Alerts', 'Website'].map((item, i) => (
              <p
                key={item}
                className={`rounded px-2 py-1 text-[0.62rem] font-semibold ${
                  i === 0 ? 'bg-ink-50 text-quetzal' : 'text-ink-400'
                }`}
              >
                {item}
              </p>
            ))}
          </div>
        </aside>

        <div className="flex-1 p-4">
          <div className="flex items-center justify-between">
            <p className="text-[0.62rem] font-bold uppercase tracking-[0.12em] text-ink-400">
              Owner overview
            </p>
            <span className="rounded-full bg-quetzal px-2 py-0.5 text-[0.58rem] font-bold uppercase text-white">
              GOV Verified
            </span>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2">
            {stats.map(([value, label]) => (
              <div key={label} className="rounded-lg border border-ink-100 px-2.5 py-2">
                <p className="text-base font-bold leading-none text-ink-900">{value}</p>
                <p className="mt-1 text-[0.58rem] font-semibold text-ink-400">{label}</p>
              </div>
            ))}
          </div>

          <div className="mt-3 overflow-hidden rounded-lg border border-ink-100">
            {classes.map(([name, term, status, tone]) => (
              <div
                key={name}
                className="flex items-center justify-between border-b border-ink-100 px-2.5 py-2 last:border-b-0"
              >
                <div>
                  <p className="text-[0.66rem] font-bold text-ink-800">{name}</p>
                  <p className="text-[0.56rem] text-ink-400">{term}</p>
                </div>
                <Chip tone={tone}>{status}</Chip>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Frame>
  );
}

/** Teacher score sheet: the screen the class teacher actually works in. */
function TeacherScoreSheet() {
  const rows: readonly (readonly [string, string, string, string])[] = [
    ['Chiamaka O.', '28', '54', '82'],
    ['Ibrahim S.', '24', '49', '73'],
    ['Amaka E.', '27', '58', '85'],
    ['Yusuf A.', '22', '45', '67'],
  ];

  return (
    <Frame url="privateschools.tech/class/jss-2-gold" caption="Teacher score sheet">
      <div className="bg-white p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[0.72rem] font-bold text-ink-900">JSS 2 Gold · Mathematics</p>
            <p className="text-[0.58rem] text-ink-400">First Term · 28 pupils</p>
          </div>
          <span className="rounded-lg bg-quetzal px-3 py-1.5 text-[0.6rem] font-bold text-white">
            Submit for approval
          </span>
        </div>

        <table className="mt-3 w-full text-left">
          <thead>
            <tr className="border-b border-ink-100 text-[0.55rem] font-bold uppercase tracking-[0.08em] text-ink-400">
              <th className="pb-1.5">Pupil</th>
              <th className="pb-1.5 text-right">CA /30</th>
              <th className="pb-1.5 text-right">Exam /70</th>
              <th className="pb-1.5 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([name, ca, exam, total]) => (
              <tr key={name} className="border-b border-ink-100 last:border-b-0">
                <td className="py-1.5 text-[0.66rem] font-semibold text-ink-800">{name}</td>
                <td className="py-1.5 text-right text-[0.66rem] text-ink-500">{ca}</td>
                <td className="py-1.5 text-right text-[0.66rem] text-ink-500">{exam}</td>
                <td className="py-1.5 text-right text-[0.68rem] font-bold text-quetzal">{total}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Frame>
  );
}

/** Public school website, published from the owner's dashboard. */
function PublicSchoolSite() {
  return (
    <Frame url="privateschools.tech/school/bright-horizon-academy" caption="Public school website">
      <div className="bg-white">
        <div
          className="px-5 py-6"
          style={{ background: `linear-gradient(120deg, ${PALETTE.quetzal}, ${PALETTE.tropical})` }}
        >
          <div className="flex items-center gap-2">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-white/20 text-[0.55rem] font-bold text-white">
              B
            </span>
            <span className="text-[0.66rem] font-bold text-white">Bright Horizon Academy</span>
          </div>
          <div className="mt-4 flex gap-1.5">
            {['About', 'Admissions', 'Fees', 'News'].map((item) => (
              <span
                key={item}
                className="rounded-full bg-white/15 px-2 py-0.5 text-[0.54rem] font-semibold text-white/90"
              >
                {item}
              </span>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 p-4">
          {([
            ['Our mission', 'Every child learns, every family can verify.'],
            ['Admissions', 'Open for JSS 1 and SSS 1 · Term 2'],
            ['Fees', 'Tuition, boarding and uniforms listed'],
          ] as const).map(([title, body]) => (
            <div key={title} className="rounded-lg border border-ink-100 p-2.5">
              <p className="text-[0.62rem] font-bold text-ink-800">{title}</p>
              <p className="mt-1 text-[0.55rem] leading-snug text-ink-400">{body}</p>
            </div>
          ))}
        </div>
      </div>
    </Frame>
  );
}

/** Student portal, signed in with the name and guardian phone on file. */
function StudentPortal() {
  return (
    <Frame url="privateschools.tech/student" caption="Student portal">
      <div className="bg-white p-4">
        <div className="flex items-center gap-3">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-turquoise/20 text-[0.7rem] font-bold text-tropical">
            CO
          </span>
          <div className="flex-1">
            <p className="text-[0.72rem] font-bold text-ink-900">Chiamaka Okafor</p>
            <p className="text-[0.58rem] text-ink-400">JSS 2 Gold · First Term 2026</p>
          </div>
          <Chip tone={PALETTE.quetzal}>Current student</Chip>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2">
          {([
            ['84%', 'Latest average'],
            ['4 / 28', 'Class position'],
            ['58 / 60', 'Days present'],
          ] as const).map(([value, label]) => (
            <div key={label} className="rounded-lg bg-ink-50 px-2.5 py-2">
              <p className="text-base font-bold leading-none text-ink-900">{value}</p>
              <p className="mt-1 text-[0.55rem] font-semibold text-ink-400">{label}</p>
            </div>
          ))}
        </div>

        <div className="mt-3 flex items-center justify-between rounded-lg border border-ink-100 px-2.5 py-2">
          <div>
            <p className="text-[0.64rem] font-bold text-ink-800">First Term report</p>
            <p className="text-[0.55rem] text-ink-400">Signed by the school owner</p>
          </div>
          <Chip tone={PALETTE.tropical}>Published</Chip>
        </div>
      </div>
    </Frame>
  );
}

export function ProductTour() {
  return (
    <section id="product" className="on-dark relative overflow-hidden bg-jungle py-14 sm:py-24 lg:py-32">
      <div
        className="pointer-events-none absolute -left-32 top-1/3 h-[30rem] w-[30rem] rounded-full opacity-[0.14] blur-[110px]"
        style={{ background: `radial-gradient(circle, ${PALETTE.turquoise}, transparent 70%)` }}
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-shell px-5 sm:px-8">
        <div className="max-w-2xl">
          <Reveal>
            <span className="inline-flex items-center gap-2 text-[0.7rem] font-bold uppercase tracking-[0.2em] text-olive">
              <span className="h-px w-8 bg-olive/40" />
              Product tour
            </span>
            <h2 className="mt-5 font-display text-display-md font-bold text-white">
              Four screens that replace the whole back office.
            </h2>
            <p className="mt-6 text-lg leading-relaxed text-white/60">
              The owner’s overview, the teacher’s sheet, the school’s public page and the
              student’s portal. Each one is scoped to the person using it.
            </p>
          </Reveal>
        </div>

        <div className="mt-16 grid gap-x-8 gap-y-12 lg:grid-cols-2">
          <Reveal>
            <OwnerDashboard />
          </Reveal>
          <Reveal delay={90}>
            <TeacherScoreSheet />
          </Reveal>
          <Reveal delay={60}>
            <PublicSchoolSite />
          </Reveal>
          <Reveal delay={150}>
            <StudentPortal />
          </Reveal>
        </div>
      </div>
    </section>
  );
}
