/**
 * Path helpers.
 *
 * The landing site is published twice from one build: at a domain root and
 * under a sub-path (`/landing/`) on the Azure static site. Every asset and
 * cross-link therefore has to be resolved relative to the page, never
 * hard-coded to an absolute path.
 */

/** Vite's base for this build - './' for relative, '/' for an absolute base. */
const BASE = import.meta.env.BASE_URL;

/** Resolve a bundled asset (in `public/`) against the current page. */
export const asset = (path: string): string => {
  const clean = path.replace(/^\/+/, '');
  return `${BASE.replace(/\/+$/, '')}/${clean}`;
};

/**
 * Where the GOV app itself lives. The app owns the origin root, because
 * public school links are shared as `origin/?school=<id>#student`.
 *
 * Override with VITE_GOV_APP_URL when the app is hosted elsewhere.
 */
const APP_URL = (import.meta.env.VITE_GOV_APP_URL ?? '/').replace(/\/+$/, '');

/** A link into the GOV app, e.g. `appLink('login')` -> `/#login`. */
export const appLink = (hash: string): string => `${APP_URL}/#${hash}`;
