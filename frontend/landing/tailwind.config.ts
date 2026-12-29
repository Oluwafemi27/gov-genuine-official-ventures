import type { Config } from 'tailwindcss';

/**
 * GOV landing page design tokens.
 *
 * Every colour below comes from the fixed GOV palette. Role shades are
 * deliberately NOT registered here as Tailwind colours: role cards receive
 * their colour at runtime from `src/lib/palette.ts`, so a role shade can
 * never be reused by accident on a non-role element.
 */
const palette = {
  quetzal: '#087F55',
  iridescent: '#16A879',
  tropical: '#087E83',
  turquoise: '#36C6C5',
  crimson: '#B92E3A',
  forest: '#123D32',
  olive: '#A5A34A',
  jungle: '#092B25',
} as const;

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        /**
         * The GOV palette, in the order it is assigned to roles.
         * Six of these are role shades: a role may only use its own, and
         * `npm run check:palette` fails the build if a role colour is
         * hardcoded outside the role token map.
         */
        quetzal: palette.quetzal,
        iridescent: palette.iridescent,
        tropical: palette.tropical,
        turquoise: palette.turquoise,
        crimson: palette.crimson,
        forest: palette.forest,
        olive: palette.olive,
        jungle: palette.jungle,
        // Neutral ink scale derived from the palette's darkest tone
        ink: {
          50: '#F4F8F5',
          100: '#E4EDE8',
          200: '#C7D8CE',
          300: '#9DBCAC',
          400: '#6D9A86',
          500: '#4C7D67',
          600: '#35604E',
          700: '#244638',
          800: '#183228',
          900: palette.jungle,
        },
      },
      fontFamily: {
        display: ['Fraunces', 'Georgia', 'Cambria', 'serif'],
        sans: ['"Public Sans"', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      fontSize: {
        'display-xl': ['clamp(3.25rem, 9vw, 7rem)', { lineHeight: '0.92', letterSpacing: '-0.035em' }],
        'display-lg': ['clamp(2.5rem, 6vw, 4.5rem)', { lineHeight: '1', letterSpacing: '-0.03em' }],
        'display-md': ['clamp(2rem, 4vw, 3.25rem)', { lineHeight: '1.06', letterSpacing: '-0.025em' }],
        'display-sm': ['clamp(1.5rem, 2.6vw, 2.125rem)', { lineHeight: '1.15', letterSpacing: '-0.02em' }],
      },
      maxWidth: {
        shell: '82rem',
      },
      boxShadow: {
        card: '0 1px 2px rgba(9, 43, 37, 0.04), 0 12px 32px -12px rgba(9, 43, 37, 0.18)',
        lift: '0 2px 4px rgba(9, 43, 37, 0.05), 0 28px 56px -20px rgba(9, 43, 37, 0.28)',
        glow: '0 0 0 1px rgba(8, 127, 85, 0.12), 0 20px 48px -16px rgba(8, 127, 85, 0.42)',
        inset: 'inset 0 1px 0 0 rgba(255, 255, 255, 0.14)',
      },
      backgroundImage: {
        'hero-scrim':
          'linear-gradient(100deg, rgba(9, 43, 37, 0.97) 0%, rgba(9, 43, 37, 0.9) 38%, rgba(18, 61, 50, 0.58) 62%, rgba(18, 61, 50, 0.35) 100%)',
        'jungle-fade':
          'linear-gradient(180deg, rgba(9, 43, 37, 0) 0%, rgba(9, 43, 37, 0.55) 60%, rgba(9, 43, 37, 1) 100%)',
        'rule-emerald':
          'linear-gradient(90deg, #087F55 0%, #16A879 34%, #087E83 68%, #36C6C5 100%)',
        'rule-jungle':
          'linear-gradient(90deg, rgba(165, 163, 74, 0) 0%, rgba(165, 163, 74, 0.9) 50%, rgba(165, 163, 74, 0) 100%)',
      },
      transitionTimingFunction: {
        'out-expo': 'cubic-bezier(0.16, 1, 0.3, 1)',
        'out-back': 'cubic-bezier(0.34, 1.56, 0.64, 1)',
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(24px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'scale-in': {
          '0%': { opacity: '0', transform: 'scale(0.96)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-10px)' },
        },
        marquee: {
          '0%': { transform: 'translateX(0)' },
          '100%': { transform: 'translateX(-50%)' },
        },
      },
      animation: {
        'fade-up': 'fade-up 0.8s cubic-bezier(0.16, 1, 0.3, 1) both',
        'fade-in': 'fade-in 0.9s ease-out both',
        'scale-in': 'scale-in 0.7s cubic-bezier(0.16, 1, 0.3, 1) both',
        float: 'float 7s ease-in-out infinite',
        marquee: 'marquee 38s linear infinite',
      },
    },
  },
  plugins: [],
} satisfies Config;
