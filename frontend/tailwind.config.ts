import type { Config } from 'tailwindcss';

/*
 * The default Tailwind palette is replaced outright, not extended: if a colour
 * is not a design token it cannot be typed. Same for radius (6px ceiling) and
 * shadows (one, for popovers).
 */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: ['selector', '[data-theme="dark"]'],
  theme: {
    colors: {
      transparent: 'transparent',
      current: 'currentColor',

      paper: 'var(--paper)',
      panel: 'var(--panel)',
      'panel-subtle': 'var(--panel-subtle)',

      overlay: 'var(--overlay)',

      border: 'var(--border)',
      'border-strong': 'var(--border-strong)',
      'border-field': 'var(--border-field)',

      ink: 'var(--ink)',
      secondary: 'var(--secondary)',
      muted: 'var(--muted)',
      faint: 'var(--faint)',

      accent: {
        DEFAULT: 'var(--accent)',
        hover: 'var(--accent-hover)',
        tint: 'var(--accent-tint)',
        'tint-strong': 'var(--accent-tint-strong)',
        on: 'var(--accent-on)',
      },

      green: { DEFAULT: 'var(--green)', tint: 'var(--green-tint)' },
      amber: { DEFAULT: 'var(--amber)', tint: 'var(--amber-tint)' },
      red: { DEFAULT: 'var(--red)', tint: 'var(--red-tint)' },
    },

    fontFamily: {
      sans: ['"IBM Plex Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      serif: ['"Source Serif 4"', 'ui-serif', 'Georgia', 'serif'],
      mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
    },

    /* Root stays at 16px so the 4px spacing scale stays true; body text is 15px. */
    fontSize: {
      meta: ['0.6875rem', { lineHeight: '1rem', letterSpacing: '0.02em' }], // 11px mono
      sm: ['0.8125rem', { lineHeight: '1.25rem' }], // 13px
      base: ['0.9375rem', { lineHeight: '1.4' }], // 15px UI
      question: ['1.0625rem', { lineHeight: '1.4', letterSpacing: '-0.005em' }], // 17px
      answer: ['1rem', { lineHeight: '1.65' }], // 16px serif
      title: ['1.25rem', { lineHeight: '1.3', letterSpacing: '-0.01em' }], // 20px
    },

    borderRadius: {
      none: '0',
      sm: '3px',
      DEFAULT: '4px',
      md: '6px', // the ceiling
      full: '9999px', // dots and the like only
    },

    boxShadow: {
      none: 'none',
      popover: 'var(--shadow-popover)',
    },

    borderWidth: { DEFAULT: '1px', 0: '0', 2: '2px' },

    transitionDuration: {
      DEFAULT: 'var(--duration-base)',
      fast: 'var(--duration-fast)',
      base: 'var(--duration-base)',
      slow: 'var(--duration-slow)',
    },
    transitionTimingFunction: { DEFAULT: 'var(--ease)', out: 'var(--ease)' },

    extend: {
      spacing: { 'col-documents': 'var(--col-documents)', 'col-source': 'var(--col-source)' },
      maxWidth: { reading: 'var(--reading-width)' },
      keyframes: {
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        'slide-in-right': {
          from: { opacity: '0', transform: 'translateX(8px)' },
          to: { opacity: '1', transform: 'translateX(0)' },
        },
        'slide-up': {
          from: { opacity: '0', transform: 'translateY(8px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'sheet-up': {
          from: { transform: 'translateY(100%)' },
          to: { transform: 'translateY(0)' },
        },
        caret: { '0%, 45%': { opacity: '1' }, '55%, 100%': { opacity: '0' } },
      },
      animation: {
        'fade-in': 'fade-in var(--duration-base) var(--ease)',
        'slide-in-right': 'slide-in-right var(--duration-slow) var(--ease)',
        'slide-up': 'slide-up var(--duration-base) var(--ease)',
        'sheet-up': 'sheet-up var(--duration-slow) var(--ease)',
        caret: 'caret 1s steps(1, end) infinite',
      },
    },
  },
  plugins: [],
} satisfies Config;
