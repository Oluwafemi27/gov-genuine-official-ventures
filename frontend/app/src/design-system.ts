/**
 * The GOV app design system.
 *
 * The app itself is a hand-written vanilla-JS SPA. This module is the typed
 * layer that the new UI is built from: the token scale, the role colour layer,
 * the human-face registry and the role banner that opens every role's pages.
 *
 * Everything here is derived from the one palette the product owns
 * (`frontend/landing/src/lib/palette.ts`), so the app and the marketing site
 * cannot drift apart and no role can borrow another role's shade.
 */

import { readableOn, type Hex } from '../../landing/src/lib/color';
import { ROLE_SHADE_NAMES, ROLE_SHADES, roleTokens, type RoleId } from '../../landing/src/lib/palette';

/* ------------------------------------------------------------------ tokens */

/**
 * The scales the new components are built on.
 *
 * They are written onto the document as custom properties so the stylesheet
 * can stay in one language with the rest of the app.
 */
export const TOKENS = {
  space: { xs: '4px', sm: '8px', md: '12px', lg: '18px', xl: '28px' },
  radius: { sm: '10px', md: '14px', lg: '18px', xl: '22px', pill: '99px' },
  motion: { fast: '140ms', base: '220ms', slow: '420ms', ease: 'cubic-bezier(.2,.7,.2,1)' },
  elevation: {
    1: '0 1px 2px rgba(15,61,46,.07)',
    2: '0 10px 26px -14px rgba(15,61,46,.32)',
    3: '0 22px 48px -22px rgba(9,43,37,.44)',
  },
} as const;

/** Write the scale onto the document so the stylesheet can read it. */
export function applyTokens(): void {
  const root = document.documentElement;
  const write = (name: string, value: string) => root.style.setProperty(name, value);

  for (const [key, value] of Object.entries(TOKENS.space)) write(`--ds-space-${key}`, value);
  for (const [key, value] of Object.entries(TOKENS.radius)) write(`--ds-radius-${key}`, value);
  for (const [key, value] of Object.entries(TOKENS.motion)) write(`--ds-motion-${key}`, value);
  for (const [key, value] of Object.entries(TOKENS.elevation)) write(`--ds-elevation-${key}`, value);

  // The brand palette, exposed to the stylesheet so a component can reach the
  // exact shade instead of a near-match.
  const brand: Record<string, Hex> = {
    quetzal: ROLE_SHADES.owner,
    iridescent: ROLE_SHADES.teacher,
    tropical: ROLE_SHADES.bursar,
    turquoise: ROLE_SHADES.student,
    crimson: ROLE_SHADES.parent,
    forest: ROLE_SHADES.visitor,
  };
  for (const [key, value] of Object.entries(brand)) write(`--brand-${key}`, value);
}

/* ------------------------------------------------------------------- faces */

/**
 * Where the app's own image files live.
 *
 * The app is served from the site root, so the media folder is a sibling of
 * the app scripts. The path is derived from the document location rather than
 * hard-coded, so a school site served from a sub-folder still resolves.
 */
const MEDIA_BASE = (() => {
  const path = window.location.pathname;
  const cut = path.lastIndexOf('/');
  return cut <= 0 ? '/' : path.slice(0, cut + 1);
})();

export const media = (file: string): string => `${MEDIA_BASE}media/${file}`;

export interface Face {
  /** File name inside the media folder. */
  readonly file: string;
  /** What the photograph shows, for the documentation manifest. */
  readonly subject: string;
}

/**
 * One photograph per role.
 *
 * These are illustrative portraits: they stand for the role a person is
 * signed in as, never for a named record. A real teacher or pupil always
 * keeps their own uploaded picture, or their initials.
 */
export const ROLE_FACES: Record<RoleId, Face> = {
  owner: { file: 'owner-320.jpg', subject: 'the school proprietor' },
  teacher: { file: 'teacher-320.jpg', subject: 'a class teacher' },
  bursar: { file: 'bursar-320.jpg', subject: 'the bursar' },
  student: { file: 'student-320.jpg', subject: 'a pupil' },
  parent: { file: 'parent-320.jpg', subject: 'a parent or guardian' },
  visitor: { file: 'visitor-320.jpg', subject: 'a visitor to the school' },
};

/**
 * The people around each role.
 *
 * These sit beside the role portrait as a small community strip. They are
 * decorative, so they carry no names and no alt text.
 */
export const ROLE_COMMUNITY: Record<RoleId, readonly string[]> = {
  owner: ['staff-1-320.jpg', 'staff-2-320.jpg', 'staff-3-320.jpg', 'staff-4-320.jpg'],
  teacher: ['staff-1-320.jpg', 'staff-2-320.jpg', 'staff-3-320.jpg', 'pupil-1-320.jpg'],
  bursar: ['staff-2-320.jpg', 'staff-3-320.jpg', 'staff-4-320.jpg'],
  student: ['pupil-1-320.jpg', 'pupil-2-320.jpg', 'pupil-3-320.jpg', 'pupil-4-320.jpg'],
  parent: ['pupil-2-320.jpg', 'pupil-5-320.jpg', 'staff-1-320.jpg'],
  visitor: ['staff-1-320.jpg', 'pupil-1-320.jpg', 'pupil-2-320.jpg'],
};

/* ------------------------------------------------------------------ banner */

export interface BannerCopy {
  /** Small caps label above the title. */
  readonly kicker: string;
  /** The line that says what this role does here. */
  readonly title: string;
  /** Supporting line, including the role's shade so the page teaches it. */
  readonly sub: string;
}

/**
 * The banner's own identity.
 *
 * Every role has one. The sign-in page has one of its own, because it is
 * where somebody who is not yet signed in meets the product.
 */
export type BannerId = RoleId | 'account';

export const BANNER_COPY: Record<BannerId, BannerCopy> = {
  owner: {
    kicker: 'School owner',
    title: 'Run the school, not the paperwork',
    sub: 'Classes, teachers, fees and signed results in one place. Your shade is Quetzal Emerald.',
  },
  teacher: {
    kicker: 'Class teacher',
    title: 'Record the class, teach the class',
    sub: 'Scores, conduct and term reports for the class assigned to you. Your shade is Iridescent Green.',
  },
  bursar: {
    kicker: 'Bursar',
    title: 'Every naira accounted for',
    sub: 'Invoices, payments and fee follow-up for your school. Your shade is Tropical Teal.',
  },
  student: {
    kicker: 'Student portal',
    title: 'Your results, in one place',
    sub: 'Check your scores, your fees and your report card. Your shade is Brilliant Turquoise.',
  },
  parent: {
    kicker: 'Parent or guardian',
    title: 'Check your child’s result',
    sub: 'Look up a result the school has published and signed. Your shade is Crimson Red.',
  },
  visitor: {
    kicker: 'Visitor',
    title: 'Find a verified GOV school',
    sub: 'Browse schools near you, or sign in to your account. Your shade is Forest Shadow.',
  },
  account: {
    kicker: 'GOV account',
    title: 'Sign in to your school',
    sub: 'Your results, your fees and your school website in one place. Your shade is Forest Shadow.',
  },
};

/**
 * The pages that open with the role banner.
 *
 * A role gets one signature page: its home. Every other page keeps the
 * lighter role treatment - the colour layer and the tinted rail - so the
 * banner stays an event rather than wallpaper.
 *
 * A school's own public website is not on this list: that page belongs to
 * the school, and it carries its own masthead.
 */
export const BANNER_ROUTES: Record<string, BannerId> = {
  dashboard: 'owner',
  business: 'owner',
  kyc: 'owner',
  signature: 'owner',
  welcome: 'owner',
  tdash: 'teacher',
  join: 'teacher',
  bursar: 'bursar',
  student: 'student',
  portal: 'parent',
  'school-result': 'parent',
  login: 'account',
};

/** The legible foreground for a role's own shade. */
export const roleForeground = (role: RoleId): Hex => readableOn(roleTokens(role).base);

/** The role's shade, for a component that needs the raw brand value. */
export const roleShade = (role: RoleId): Hex => ROLE_SHADES[role];

/** The name of the palette shade a role owns. */
export const roleShadeName = (role: RoleId): string => ROLE_SHADE_NAMES[role];

const escapeHtml = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * The role banner.
 *
 * The photograph is decorative: the role is named in the text next to it, so
 * the image carries no alt text and no name that could be mistaken for a
 * record.
 */
export function banner(route: string): string {
  const id = BANNER_ROUTES[route];
  if (!id) return '';

  const copy = BANNER_COPY[id];
  // The sign-in page belongs to the visitor: nobody is signed in there yet.
  const role: RoleId = id === 'account' ? 'visitor' : id;
  const face = ROLE_FACES[role];
  const people = ROLE_COMMUNITY[role]
    .map(
      (file) =>
        `<img class="gb-people-img" src="${media(file)}" alt="" aria-hidden="true" width="320" height="320" loading="lazy" decoding="async">`,
    )
    .join('');

  return (
    `<section class="gb" data-role="${role}" aria-labelledby="gb-title">` +
    `<img class="gb-face" src="${media(face.file)}" alt="" aria-hidden="true" width="320" height="320" decoding="async">` +
    `<div class="gb-text">` +
    `<span class="gb-kicker">${escapeHtml(copy.kicker)}</span>` +
    `<b class="gb-title" id="gb-title">${escapeHtml(copy.title)}</b>` +
    `<span class="gb-sub">${escapeHtml(copy.sub)}</span>` +
    `</div>` +
    `<div class="gb-people" aria-hidden="true">${people}</div>` +
    `</section>`
  );
}

/* ------------------------------------------------------------------- public */

declare global {
  interface Window {
    GOVDesign: Readonly<{
      banner: (route: string) => string;
      media: (file: string) => string;
      roleShade: (role: RoleId) => Hex;
      roleShadeName: (role: RoleId) => string;
      roleForeground: (role: RoleId) => Hex;
    }>;
  }
}

applyTokens();

window.GOVDesign = Object.freeze({
  banner,
  media,
  roleShade,
  roleShadeName,
  roleForeground,
});
