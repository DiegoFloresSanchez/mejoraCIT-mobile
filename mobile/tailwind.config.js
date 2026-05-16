/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand:   '#FF6900',
        surface: '#0E0E16',
        base:    '#09090F',
        border:  '#1E1E2C',
        muted:   '#52526E',
        text:    '#EDEDF0',
      },
    },
  },
  plugins: [],
};
