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
        command: {
          bg: '#0a0d14',
          card: '#111726',
          border: '#1f293d',
          hover: '#182238',
          accent: '#0284c7'
        },
        palette: {
          graphite: '#212523',
          olive: '#5a6851',
          sand: '#d5d0c3',
          amber: '#ba834a',
          ivory: '#f5f4ef',
        },
        tactical: {
          emerald: '#5a6851',
          amber: '#ba834a',
          crimson: '#c0392b',
          cyan: '#3b6b88',
          slate: '#4a5348'
        }
      },
      fontFamily: {
        mono: ['JetBrains Mono', 'Menlo', 'Consolas', 'monospace'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      }
    },
  },
  plugins: [],
}
