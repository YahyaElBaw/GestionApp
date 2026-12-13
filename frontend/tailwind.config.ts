import type { Config } from 'tailwindcss';

const c = (v: string) => `rgb(var(--${v}) / <alpha-value>)`;

export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{vue,ts}'],
  theme: {
    extend: {
      colors: {
        bg: c('bg'),
        surface: c('surface'),
        'surface-2': c('surface-2'),
        'surface-3': c('surface-3'),
        border: c('border'),
        'border-strong': c('border-strong'),
        text: c('text'),
        muted: c('text-muted'),
        subtle: c('text-subtle'),
        primary: { DEFAULT: c('primary'), 2: c('primary-2'), soft: c('primary-soft') },
        income: { DEFAULT: c('income'), 2: c('income-2'), soft: c('income-soft') },
        expense: { DEFAULT: c('expense'), 2: c('expense-2'), soft: c('expense-soft') },
        warning: { DEFAULT: c('warning'), soft: c('warning-soft') },
        info: { DEFAULT: c('info'), soft: c('info-soft') },
      },
      backgroundImage: {
        'grad-primary': 'var(--grad-primary)',
        'grad-income': 'var(--grad-income)',
        'grad-expense': 'var(--grad-expense)',
        'grad-balance': 'var(--grad-balance)',
      },
      boxShadow: {
        card: 'var(--shadow-card)',
        hover: 'var(--shadow-hover)',
        pop: 'var(--shadow-pop)',
        'glow-primary': 'var(--shadow-glow-primary)',
        'glow-income': 'var(--shadow-glow-income)',
        'glow-expense': 'var(--shadow-glow-expense)',
      },
      fontFamily: { sans: ['"Inter Variable"', 'system-ui', 'sans-serif'] },
      transitionTimingFunction: { smooth: 'cubic-bezier(0.2, 0, 0, 1)' },
    },
  },
  plugins: [],
} satisfies Config;
