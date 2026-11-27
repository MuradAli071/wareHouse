const color = (variable) => `rgb(var(${variable}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        white: color('--theme-surface'),
        slate: {
          50: color('--theme-slate-50'),
          100: color('--theme-slate-100'),
          200: color('--theme-slate-200'),
          300: color('--theme-slate-300'),
          400: color('--theme-slate-400'),
          500: color('--theme-slate-500'),
          600: color('--theme-slate-600'),
          700: color('--theme-slate-700'),
          800: color('--theme-slate-800'),
          900: color('--theme-slate-900'),
        },
        blue: {
          50: color('--theme-blue-50'),
          100: color('--theme-blue-100'),
        },
        rose: {
          50: color('--theme-rose-50'),
          100: color('--theme-rose-100'),
          200: color('--theme-rose-200'),
          400: color('--theme-rose-400'),
        },
        emerald: {
          50: color('--theme-emerald-50'),
          200: color('--theme-emerald-200'),
        },
      },
    },
  },
  plugins: [],
};
