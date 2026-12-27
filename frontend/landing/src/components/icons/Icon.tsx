import { ICONS, type IconName } from './registry';

export interface IconProps {
  readonly name: IconName;
  /** Extra classes. */
  readonly className?: string;
  /** Accessible label. Omit for decorative icons. */
  readonly title?: string;
  /** Rendered size in pixels. */
  readonly size?: number;
}

/**
 * Renders a Simple Icons glyph.
 *
 * Glyphs come from https://github.com/derosavage/simple-icons (CC0 1.0).
 * They are drawn as single-path, 24x24 brand marks and inherit `currentColor`.
 */
export function Icon({ name, className, title, size = 24 }: IconProps) {
  const glyph = ICONS[name];

  return (
    <svg
      viewBox={glyph.viewBox}
      width={size}
      height={size}
      className={className}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      focusable="false"
      fill="currentColor"
    >
      {title ? <title>{title}</title> : null}
      {glyph.paths.map((path, index) => (
        <path key={`${name}-${index}`} d={path.d} fillRule={path.fillRule} />
      ))}
    </svg>
  );
}

export type { IconName };
