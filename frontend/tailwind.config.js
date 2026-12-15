/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#172338",
        saffron: "#f97316",
        cream: "#fffaf3",
        teal: "#0f766e",
      },
    },
  },
  plugins: [],
};
