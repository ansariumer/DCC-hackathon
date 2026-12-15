/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          primary: '#1e40af', // Deep Blue
          secondary: '#1d4ed8',
          accent: '#fbbf24', // Saffron/Gold for UI accents
        }
      }
    },
  },
  plugins: [],
}
