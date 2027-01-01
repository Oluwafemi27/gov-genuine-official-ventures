/**
 * The icon registry the app reads at runtime.
 *
 * The glyph data itself is generated into `icons.ts` from the vendored Simple
 * Icons files. This module is the bridge: it puts the renderer on the window so
 * the hand-written pages - the public website, the website editor, the student
 * portal - can draw a brand mark without knowing where it came from.
 *
 * A brand glyph is only ever drawn where a brand is genuinely shown: the
 * school's own WhatsApp number, its Instagram page, its Facebook page, the
 * maps and calendar links. Generic sections keep the app's own line icons.
 */
import { ICONS, renderIcon, type IconName } from './icons';

export interface IconRegistry {
  /** Draws a brand glyph as inline SVG. */
  readonly render: (name: IconName, size?: number, className?: string) => string;
  /** Every brand mark available, by name. */
  readonly names: readonly IconName[];
  /** The brand name behind a glyph, for a label or an aria description. */
  readonly title: (name: IconName) => string;
}

declare global {
  interface Window {
    GOVIcons: Readonly<IconRegistry>;
  }
}

const names = Object.keys(ICONS) as IconName[];

window.GOVIcons = Object.freeze({
  render: renderIcon,
  names: names.slice(),
  title: (name: IconName): string => ICONS[name].title,
});
