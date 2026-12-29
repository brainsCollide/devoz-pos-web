import type { Config } from 'tailwindcss';

export default {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: { primary: { DEFAULT: '#0040a5', hover: '#003286', soft: '#eaf0ff', light: '#b2c5ff' } },
      fontFamily: { sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'] },
    },
  },
} satisfies Config;
