/**
 * Small colour utilities used to build role-specific gradients.
 *
 * Every role gradient is derived from that role's own palette hue, so a role
 * shade can never bleed into another role's surface.
 */

export type Hex = `#${string}`;

export interface Rgb {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

export const hexToRgb = (hex: string): Rgb => {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const int = Number.parseInt(full, 16);
  return {
    r: (int >> 16) & 255,
    g: (int >> 8) & 255,
    b: int & 255,
  };
};

export const rgbToHex = ({ r, g, b }: Rgb): Hex => {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${[r, g, b]
    .map((v) => clamp(v).toString(16).padStart(2, '0'))
    .join('')}` as Hex;
};

/** Blend `hex` toward `target`. `amount` 0 keeps `hex`, 1 reaches `target`. */
export const mix = (hex: string, target: string, amount: number): Hex => {
  const a = hexToRgb(hex);
  const b = hexToRgb(target);
  const t = Math.max(0, Math.min(1, amount));
  return rgbToHex({
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t,
  });
};

/** Lighten a hue toward white without changing its identity. */
export const lighten = (hex: string, amount: number): Hex => mix(hex, '#ffffff', amount);

/** Darken a hue toward black without changing its identity. */
export const darken = (hex: string, amount: number): Hex => mix(hex, '#000000', amount);

/** WCAG relative luminance, 0 (black) to 1 (white). */
export const luminance = (hex: string): number => {
  const { r, g, b } = hexToRgb(hex);
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
};

/** WCAG contrast ratio between two colours, 1 (identical) to 21. */
export const contrastRatio = (a: string, b: string): number => {
  const la = luminance(a);
  const lb = luminance(b);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
};

/** Deep Jungle is the page ink colour, so it doubles as a legible foreground. */
export const INK: Hex = '#092B25';

/**
 * Pick the more legible foreground for text sitting on `hex`.
 *
 * Compares the real WCAG contrast of white against Deep Jungle and keeps the
 * better of the two, rather than guessing from a luminance threshold.
 */
export const readableOn = (hex: string): Hex => {
  const onWhite = contrastRatio(hex, '#ffffff');
  const onInk = contrastRatio(hex, INK);
  return onWhite >= onInk ? '#ffffff' : INK;
};

/**
 * Darken `hex` until it clears `minRatio` against `background`, keeping the
 * hue intact.
 *
 * Used for role text on the light surfaces, where a bright shade such as
 * Brilliant Turquoise would otherwise be too pale to read.
 */
export const darkenToContrast = (
  hex: Hex,
  background: string,
  minRatio: number,
): Hex => {
  let result: Hex = hex;
  for (let step = 0; step < 32 && contrastRatio(result, background) < minRatio; step += 1) {
    result = darken(result, 0.06);
  }
  return result;
};

/**
 * Lighten `hex` until it reaches a luminance that clears `target` against a
 * dark surface, keeping the hue intact.
 *
 * Used for role marks (dots, small labels) so a very dark role shade such as
 * Forest Shadow still reads on a Deep Jungle card.
 */
export const lightenToLuminance = (hex: Hex, target: number): Hex => {
  let result: Hex = hex;
  for (let step = 0; step < 32 && luminance(result) < target; step += 1) {
    result = lighten(result, 0.06);
  }
  return result;
};

/** `rgb()` / `r g b` string for a colour with alpha, usable in Tailwind arbitrary values. */
export const alpha = (hex: string, a: number): string => {
  const { r, g, b } = hexToRgb(hex);
  return `${r} ${g} ${b} / ${a}`;
};
