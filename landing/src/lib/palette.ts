import {
  alpha,
  darken,
  darkenToContrast,
  lighten,
  lightenToLuminance,
  readableOn,
  type Hex,
} from './color';

/**
 * The GOV palette — the single source of truth for colour on this site.
 *
 * These eight values are fixed. Nothing else may introduce a brand colour.
 */
export const PALETTE = {
  /** Quetzal Emerald */
  quetzal: '#087F55',
  /** Iridescent Green */
  iridescent: '#16A879',
  /** Tropical Teal */
  tropical: '#087E83',
  /** Brilliant Turquoise */
  turquoise: '#36C6C5',
  /** Crimson Red */
  crimson: '#B92E3A',
  /** Forest Shadow */
  forest: '#123D32',
  /** Golden Olive */
  olive: '#A5A34A',
  /** Deep Jungle */
  jungle: '#092B25',
} as const satisfies Record<string, Hex>;

export type PaletteName = keyof typeof PALETTE;

/**
 * The roles of a school, in the order their shades are assigned.
 *
 * The order is deliberate and mirrors the palette sequence: the school owner
 * leads, then the teacher, the bursar, the student, the parent, and finally
 * the public visitor.
 */
export const ROLE_IDS = [
  'owner',
  'teacher',
  'bursar',
  'student',
  'parent',
  'visitor',
] as const;

export type RoleId = (typeof ROLE_IDS)[number];

/**
 * Role shades, assigned strictly in palette order.
 *
 * Each role owns exactly one shade and no two roles share one. The
 * `NoDuplicates` check below fails the type-check if that ever changes.
 */
export const ROLE_SHADE_SEQUENCE = [
  PALETTE.quetzal,
  PALETTE.iridescent,
  PALETTE.tropical,
  PALETTE.turquoise,
  PALETTE.crimson,
  PALETTE.forest,
] as const satisfies readonly Hex[];

/** Finds a repeated member of a tuple type. */
type Duplicates<
  T extends readonly unknown[],
  Seen extends readonly unknown[] = [],
> = T extends readonly [infer Head, ...infer Tail]
  ? Head extends Seen[number]
    ? Head
    : Duplicates<Tail, [...Seen, Head]>
  : never;

/** Resolves to `true` only when the tuple has no repeated members. */
export type NoDuplicates<T extends readonly unknown[]> = Duplicates<T> extends never
  ? true
  : never;

/**
 * Compile-time guard: this line fails to type-check if two roles are ever
 * assigned the same shade.
 */
export const ROLE_SHADES_ARE_UNIQUE: NoDuplicates<typeof ROLE_SHADE_SEQUENCE> = true;

export const ROLE_SHADES: Record<RoleId, Hex> = {
  owner: ROLE_SHADE_SEQUENCE[0],
  teacher: ROLE_SHADE_SEQUENCE[1],
  bursar: ROLE_SHADE_SEQUENCE[2],
  student: ROLE_SHADE_SEQUENCE[3],
  parent: ROLE_SHADE_SEQUENCE[4],
  visitor: ROLE_SHADE_SEQUENCE[5],
};

/** The palette name behind each role shade. */
export const ROLE_SHADE_NAMES: Record<RoleId, string> = {
  owner: 'Quetzal Emerald',
  teacher: 'Iridescent Green',
  bursar: 'Tropical Teal',
  student: 'Brilliant Turquoise',
  parent: 'Crimson Red',
  visitor: 'Forest Shadow',
};

/** Role shades in assignment order, for the role rail. */
export const ROLE_SHADE_ORDER: readonly Hex[] = ROLE_SHADE_SEQUENCE;

export interface RoleTokens {
  /** The exact palette value owned by the role. */
  readonly base: Hex;
  /** A lighter step of the same hue - safe for washes and gradients. */
  readonly tint: Hex;
  /** A deeper step of the same hue - safe for shadows and footers. */
  readonly deep: Hex;
  /** A legible foreground for text sitting on `base`. */
  readonly on: Hex;
  /**
   * The role hue lightened just enough to read as a small mark on the dark
   * role card. For most roles this is the shade itself; for very dark shades
   * such as Forest Shadow it is a lighter step of the same hue.
   */
  readonly mark: Hex;
  /**
   * The role hue darkened just enough to read as text on a light surface.
   */
  readonly onLight: Hex;
  /** `rgb()` form of the base with alpha, for Tailwind arbitrary values. */
  readonly rgb: string;
}

/**
 * The luminance a role mark needs against the Deep Jungle role card, which
 * gives a contrast ratio of at least 3:1.
 */
const MARK_TARGET_LUMINANCE = 0.16;

/**
 * Build the full token set for a role.
 *
 * Every value is derived from the role's own hue, which is what keeps the
 * six role surfaces from sharing a gradient.
 */
export const roleTokens = (role: RoleId): RoleTokens => {
  const base = ROLE_SHADES[role];
  return {
    base,
    tint: lighten(base, 0.22),
    deep: darken(base, 0.42),
    on: readableOn(base),
    mark: lightenToLuminance(base, MARK_TARGET_LUMINANCE),
    onLight: darkenToContrast(base, '#ffffff', 4.5),
    rgb: alpha(base, 1),
  };
};

/**
 * A role-scoped CSS gradient. `from`/`to` are steps of the role's own hue.
 */
export const roleGradient = (role: RoleId, from: 'base' | 'tint', to: 'deep' | 'base') => {
  const t = roleTokens(role);
  return `linear-gradient(135deg, ${t[from]} 0%, ${t[to]} 100%)`;
};
