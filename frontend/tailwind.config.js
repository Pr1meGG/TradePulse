/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        obsidian: {
          950: '#040609',
          900: '#080B11', // Root background
          850: '#0C101A',
          800: '#0F1420', // Card surface
          750: '#131A2A',
          700: '#161D2E', // Interactive hover
          600: '#1E2638', // Border / divider
          500: '#2A364F',
          400: '#475569',
          300: '#64748B',
          200: '#94A3B8', // Neutral / Muted Slate
          100: '#CBD5E1',
          50: '#F8FAFC',
        },
        profit: {
          DEFAULT: '#00F5D4', // Neon Mint
          emerald: '#10B981',
          muted: '#00F5D420',
          dark: '#059669',
        },
        loss: {
          DEFAULT: '#FF3366', // Crimson Rose
          coral: '#EF4444',
          muted: '#FF336620',
          dark: '#DC2626',
        },
        brand: {
          DEFAULT: '#3B82F6', // Electric Blue
          glow: '#60A5FA',
          muted: '#3B82F620',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
}
