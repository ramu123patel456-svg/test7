/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts}"],
  theme: {
    extend: {
      colors: {
        space: "#080516",
        neon: "#ff55c8",
        lavender: "#b88cff"
      }
    }
  },
  plugins: []
};
