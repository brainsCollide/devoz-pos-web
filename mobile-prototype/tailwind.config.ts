import type { Config } from 'tailwindcss';

// Token warna mengikuti dashboard web POS (pos-web/app/globals.css) agar kedua aplikasi sinkron.
const token = (name: string) => `rgb(var(--c-${name}) / <alpha-value>)`;

export default {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: token('primary'),
          hover: token('primary-hover'),
          soft: token('primary-soft'),
          light: token('primary-light'),
          fill: token('primary-fill'),
          'fill-hover': token('primary-fill-hover'),
        },
        'on-primary': token('on-primary'),
        surface: token('surface'),
        slate: {
          50: token('slate-50'),
          100: token('slate-100'),
          200: token('slate-200'),
          300: token('slate-300'),
          400: token('slate-400'),
          500: token('slate-500'),
          600: token('slate-600'),
          700: token('slate-700'),
          800: token('slate-800'),
          900: token('slate-900'),
        },
        red: {
          50: token('red-50'),
          200: token('red-200'),
          500: token('red-500'),
          600: token('red-600'),
          700: token('red-700'),
        },
        amber: {
          50: token('amber-50'),
          200: token('amber-200'),
          600: token('amber-600'),
          700: token('amber-700'),
          800: token('amber-800'),
        },
        emerald: {
          50: token('emerald-50'),
          700: token('emerald-700'),
        },
      },
      fontFamily: { sans: ['var(--font-jakarta)', 'system-ui', 'sans-serif'] },
      boxShadow: {
        sheet: '0 -12px 32px -12px rgb(15 23 42 / 0.18)',
        float: '0 12px 24px -10px rgb(0 64 165 / 0.45)',
      },
      keyframes: {
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        'slide-up': { from: { transform: 'translateY(16px)', opacity: '0' }, to: { transform: 'translateY(0)', opacity: '1' } },
        'sheet-up': { from: { transform: 'translateY(100%)' }, to: { transform: 'translateY(0)' } },
        'scale-in': { from: { transform: 'scale(0.96)', opacity: '0' }, to: { transform: 'scale(1)', opacity: '1' } },
      },
      animation: {
        'fade-in': 'fade-in 160ms ease-out both',
        'slide-up': 'slide-up 220ms ease-out both',
        'sheet-up': 'sheet-up 260ms cubic-bezier(0.2, 0.8, 0.2, 1) both',
        'scale-in': 'scale-in 180ms ease-out both',
      },
    },
  },
} satisfies Config;
