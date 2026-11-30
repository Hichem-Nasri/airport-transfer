/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{html,ts}'],
  theme: {
    extend: {
      colors: {
        brand: { DEFAULT: '#0B6B57', dark: '#084D3F', soft: '#F5F2EA', line: '#E3DDCF' },
        danger: '#B3261E',
        accent: { DEFAULT: '#F2B33D', dark: '#D99A22' },
        ink: '#0F2A24',
        muted: '#55645F'
      },
      fontFamily: { sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'] }
    }
  },
  plugins: []
};
