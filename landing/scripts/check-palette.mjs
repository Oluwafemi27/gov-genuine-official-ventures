/**
 * Enforces the GOV role-shade rules at build time.
 *
 *   npm run check:palette
 *
 * 1. The six role shades must be the six palette values assigned in the
 *    documented order: quetzal, iridescent, tropical, turquoise, crimson,
 *    forest.
 * 2. No two roles may share a shade.
 * 3. No component or data file may hardcode a role shade as a literal. Role
 *    colours must come from `roleTokens(role)` in `src/lib/palette.ts`, which
 *    is what stops a role colour from leaking onto another role's surface.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const srcDir = join(root, 'src');

const EXPECTED_ORDER = [
  'quetzal',
  'iridescent',
  'tropical',
  'turquoise',
  'crimson',
  'forest',
];

/** Files allowed to contain a role shade literal. */
const ALLOWED_LITERAL_FILES = new Set([join('lib', 'palette.ts')]);

/** @param {string} dir @returns {string[]} */
function walk(dir) {
  /** @type {string[]} */
  const files = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) files.push(...walk(full));
    else if (/\.(ts|tsx|css)$/.test(entry)) files.push(full);
  }
  return files;
}

const failures = [];

// --- 1. Read the palette -----------------------------------------------------
const paletteSource = readFileSync(join(srcDir, 'lib', 'palette.ts'), 'utf8');

/** @type {Map<string, string>} */
const palette = new Map();
const paletteBlock = paletteSource.match(/export const PALETTE = \{([\s\S]*?)\} as const/);
if (!paletteBlock) {
  failures.push('Could not locate the PALETTE object in src/lib/palette.ts.');
} else {
  for (const match of paletteBlock[1].matchAll(/(\w+):\s*'(#[0-9A-Fa-f]{6})'/g)) {
    palette.set(match[1], match[2].toUpperCase());
  }
}

if (palette.size !== 8) {
  failures.push(`Expected 8 palette colours, found ${palette.size}.`);
}

// --- 2. Read the role shade sequence ------------------------------------------
const sequenceBlock = paletteSource.match(
  /export const ROLE_SHADE_SEQUENCE = \[([\s\S]*?)\] as const/,
);
if (!sequenceBlock) {
  failures.push('Could not locate ROLE_SHADE_SEQUENCE in src/lib/palette.ts.');
} else {
  const names = [...sequenceBlock[1].matchAll(/PALETTE\.(\w+)/g)].map((m) => m[1]);

  if (names.length !== EXPECTED_ORDER.length) {
    failures.push(
      `ROLE_SHADE_SEQUENCE has ${names.length} entries, expected ${EXPECTED_ORDER.length}.`,
    );
  }

  names.forEach((name, index) => {
    const expected = EXPECTED_ORDER[index];
    if (expected && name !== expected) {
      failures.push(
        `Role shade ${index + 1} is "${name}", expected "${expected}". ` +
          'Role shades must follow the GOV palette order.',
      );
    }
    if (!palette.has(name)) {
      failures.push(`Role shade "${name}" is not part of the GOV palette.`);
    }
  });

  const values = names.map((name) => palette.get(name));
  const duplicates = values.filter((value, index) => values.indexOf(value) !== index);
  if (duplicates.length > 0) {
    failures.push(
      `Role shades are shared. These colours are used by more than one role: ${[
        ...new Set(duplicates),
      ].join(', ')}.`,
    );
  }
}

// --- 3. Every role in the data layer must have a shade ------------------------
const rolesSource = readFileSync(join(srcDir, 'data', 'roles.ts'), 'utf8');
const roleIds = [...rolesSource.matchAll(/^\s*id:\s*'(\w+)',/gm)].map((m) => m[1]);
const expectedRoleIds = EXPECTED_ORDER.length;
if (roleIds.length !== expectedRoleIds) {
  failures.push(
    `src/data/roles.ts defines ${roleIds.length} roles, expected ${expectedRoleIds}.`,
  );
}
if (new Set(roleIds).size !== roleIds.length) {
  failures.push('src/data/roles.ts contains duplicate role ids.');
}

// --- 4. No hardcoded role shades outside the token map ------------------------
const roleHexes = new Set(
  EXPECTED_ORDER.map((name) => palette.get(name)).filter((value) => Boolean(value)),
);

for (const file of walk(srcDir)) {
  const rel = relative(srcDir, file);
  if (ALLOWED_LITERAL_FILES.has(rel)) continue;

  const source = readFileSync(file, 'utf8').toLowerCase();
  for (const hex of roleHexes) {
    if (source.includes(hex.toLowerCase())) {
      failures.push(
        `src/${rel} hardcodes the role shade ${hex}. ` +
          'Reference PALETTE.* or roleTokens(role) from src/lib/palette.ts so role colours stay exclusive.',
      );
    }
  }
}

// --- Report -------------------------------------------------------------------
if (failures.length > 0) {
  console.error('Palette check failed:\n');
  for (const failure of failures) console.error(`  x ${failure}`);
  console.error('');
  process.exit(1);
}

console.log('Palette check passed.');
console.log(`  palette colours : ${palette.size}`);
console.log(`  roles           : ${roleIds.length} (${roleIds.join(', ')})`);
console.log('  role shades     : unique, in palette order');
console.log('  no role shade is hardcoded outside src/lib/palette.ts');
