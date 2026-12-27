import { contrastRatio, lighten, type Hex } from '../landing/src/lib/color';
import { ROLE_SHADES, roleTokens, type RoleId } from '../landing/src/lib/palette';

type SessionRole = Extract<RoleId, 'owner' | 'teacher'> | null;

declare global {
  interface Window {
    GOVRoleTheme: Readonly<{
      apply: (role: RoleId | null) => void;
      forRoute: (route: string, sessionRole: SessionRole) => RoleId;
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
  for (const property of ['--role-base', '--role-accent', '--role-action', '--role-deep', '--gr', '--grs']) {
    root.style.removeProperty(property);
  }
}

function refreshRoleTheme(): void {
  if (!activeRole) {
    clearRoleTheme();
    return;
  }

  const tokens = roleTokens(activeRole);
  const accent = isDarkMode() ? accentForDarkSurface(tokens.base) : tokens.onLight;

  root.dataset.role = activeRole;
  document.body.dataset.role = activeRole;
  root.style.setProperty('--role-base', ROLE_SHADES[activeRole]);
  root.style.setProperty('--role-accent', accent);
  root.style.setProperty('--role-action', tokens.onLight);
  root.style.setProperty('--role-deep', tokens.deep);
  root.style.setProperty('--gr', accent);
  root.style.setProperty('--grs', `color-mix(in srgb, ${tokens.base} 12%, var(--bg))`);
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

window.GOVRoleTheme = Object.freeze({ apply: applyRoleTheme, forRoute: roleForRoute });
darkQuery.addEventListener('change', refreshRoleTheme);
new MutationObserver(refreshRoleTheme).observe(root, {
  attributes: true,
  attributeFilter: ['data-theme'],
});
