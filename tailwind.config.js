/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // ── LinguaRead — calm "reading desk" palette ──
        paper: '#F7F3EC', // page background (soft warm off-white)
        card: '#FFFFFF', // surface of cards / sheets
        ink: '#26231D', // primary text (warm near-black)
        'ink-soft': '#5F594E', // secondary text
        mute: '#948C7E', // muted / captions
        line: '#EAE3D6', // hairline borders
        brand: {
          DEFAULT: '#0F7A6B', // deep teal — the single primary accent
          dark: '#0B5B50',
          light: '#1AA38E',
          wash: '#EAF3F1', // selected / tint background
        },
        ember: {
          DEFAULT: '#C7583A', // terracotta — reserved for record + errors
          dark: '#A0432A',
          wash: '#F7ECE6',
        },
        gold: '#B4871F',
      },
      fontFamily: {
        sans: [
          'Inter',
          '-apple-system',
          'BlinkMacSystemFont',
          'Segoe UI',
          'system-ui',
          'sans-serif',
        ],
        serif: ['"Fraunces"', 'Georgia', '"Times New Roman"', 'serif'],
      },
      letterSpacing: {
        wide2: '0.16em',
      },
      boxShadow: {
        // Soft and restrained — depth comes from the hairline border, not the shadow.
        card: '0 1px 2px rgba(38,35,29,0.04)',
        'card-hover': '0 6px 20px -12px rgba(38,35,29,0.20)',
        brand: '0 6px 18px -10px rgba(15,122,107,0.45)',
        ember: '0 6px 18px -10px rgba(199,88,58,0.45)',
      },
      keyframes: {
        'fade-in': {
          from: { opacity: '0', transform: 'translateY(4px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'fade-in-still': {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
        'pulse-ring': {
          '0%': { transform: 'scale(1)', opacity: '0.5' },
          '100%': { transform: 'scale(2.1)', opacity: '0' },
        },
        'spin-slow': { to: { transform: 'rotate(360deg)' } },
        'draw': { from: { strokeDashoffset: 'var(--dash)' }, to: { strokeDashoffset: '0' } },
      },
      animation: {
        'fade-in': 'fade-in 0.4s ease-out both',
        'fade-in-still': 'fade-in-still 0.45s ease-out both',
        'pulse-ring': 'pulse-ring 1.8s ease-out infinite',
        'spin-slow': 'spin-slow 1s linear infinite',
        'draw': 'draw 1s ease-out both',
      },
    },
  },
  plugins: [],
}
