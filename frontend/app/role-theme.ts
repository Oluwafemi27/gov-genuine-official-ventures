import { contrastRatio, lighten, readableOn, type Hex } from '../landing/src/lib/color';
import { ROLE_SHADES, roleTokens, type RoleId } from '../landing/src/lib/palette';

type SessionRole = Extract<RoleId, 'owner' | 'teacher'> | null;

declare global {
  interface Window {
    GOVRoleTheme: Readonly<{
      apply: (role: RoleId | null) => void;
      forRoute: (route: string, sessionRole: SessionRole) => RoleId;
      /** The role's own gradient, used by the role layer and the role banner. */
      gradient: (role: RoleId) => string;
    }>;
  }
}

const DARK_SURFACE: Hex = '#17221C';
const MIN_CONTRAST = 4.5;
const root = document.documentElement;
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

let activeRole: RoleId | null = null;

function accentForDarkSurface(base: Hex): Hex {
  let accent = base;
  for (let step = 0; step < 32 && contrastRatio(accent, DARK_SURFACE) < MIN_CONTRAST; step += 1) {
    accent = lighten(accent, 0.06);
  }
  if (contrastRatio(accent, DARK_SURFACE) < MIN_CONTRAST) {
    throw new Error(`Could not create a readable dark-mode accent for ${base}.`);
  }
  return accent;
}

function isDarkMode(): boolean {
  if (root.dataset.theme === 'dark') return true;
  if (root.dataset.theme === 'light') return false;
  return darkQuery.matches;
}

function clearRoleTheme(): void {
  root.removeAttribute('data-role');
  document.body.removeAttribute('data-role');
  for (const property of [
    '--role-base',
    '--role-accent',
    '--role-action',
    '--role-deep',
    '--role-tint',
    '--role-on',
    '--role-layer',
    '--gr',
    '--grs',
  ]) {
    root.style.removeProperty(property);
  }
}

/**
 * The role's own colour as a translucent wash over the page.
 *
 * Every stop is derived from the one shade the role owns, so a teacher's layer
 * can never pick up a shade that belongs to another role. The alpha is low on
 * purpose: the panels stay white and the layer only carries the identity.
 */
function roleLayer(tokens: ReturnType<typeof roleTokens>, dark: boolean): string {
  const lead = dark ? 30 : 22;
  const fade = dark ? 16 : 10;
  return (
    `radial-gradient(120% 82% at 6% -14%, color-mix(in srgb, ${tokens.base} ${lead}%, transparent) 0%, transparent 60%), ` +
    `linear-gradient(180deg, color-mix(in srgb, ${tokens.base} ${fade}%, transparent) 0%, transparent 44%)`
  );
}

function refreshRoleTheme(): void {
  if (!activeRole) {
    clearRoleTheme();
    return;
  }

  const tokens = roleTokens(activeRole);
  const dark = isDarkMode();
  const accent = dark ? accentForDarkSurface(tokens.base) : tokens.onLight;

  root.dataset.role = activeRole;
  document.body.dataset.role = activeRole;
  root.style.setProperty('--role-base', ROLE_SHADES[activeRole]);
  root.style.setProperty('--role-accent', accent);
  root.style.setProperty('--role-action', tokens.onLight);
  root.style.setProperty('--role-deep', tokens.deep);
  root.style.setProperty('--role-tint', tokens.tint);
  // The foreground that is guaranteed legible on top of --role-action.
  root.style.setProperty('--role-on', readableOn(tokens.onLight));
  root.style.setProperty('--role-layer', roleLayer(tokens, dark));
  root.style.setProperty('--gr', accent);
  // --grs is a soft surface, not a colour in its own right. It has to stay a
  // pale wash so pills, hovered rows and outline buttons keep their contrast.
  root.style.setProperty('--grs', `color-mix(in srgb, ${tokens.base} ${dark ? 16 : 10}%, var(--card))`);
}

function applyRoleTheme(role: RoleId | null): void {
  activeRole = role;
  refreshRoleTheme();
}

function roleForRoute(route: string, sessionRole: SessionRole): RoleId {
  if (route === 'bursar') return 'bursar';
  if (route === 'student') return 'student';
  if (route === 'portal' || route === 'school-result') return 'parent';
  if (['business', 'kyc', 'signature', 'welcome'].includes(route)) return 'owner';
  if (route === 'join') return 'teacher';
  return sessionRole ?? 'visitor';
}

/**
 * The role's signature gradient.
 *
 * It runs from the role's deep step through the role's own shade, so the
 * banner reads as that role's colour and no other.
 */
function gradientFor(role: RoleId): string {
  const tokens = roleTokens(role);
  return `linear-gradient(135deg, ${tokens.deep} 0%, ${tokens.base} 58%, ${tokens.deep} 100%)`;
}

window.GOVRoleTheme = Object.freeze({ apply: applyRoleTheme, forRoute: roleForRoute, gradient: gradientFor });
darkQuery.addEventListener('change', refreshRoleTheme);
new MutationObserver(refreshRoleTheme).observe(root, {
  attributes: true,
  attributeFilter: ['data-theme'],
});
