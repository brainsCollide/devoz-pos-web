import type { Config } from 'tailwindcss';

// Nilai warna diambil dari variabel CSS di app/globals.css, supaya mode gelap cukup mengganti variabelnya.
const token = (name: string) => `rgb(var(--c-${name}) / <alpha-value>)`;

export default {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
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
      fontFamily: { sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'] },
    },
  },
} satisfies Config;
