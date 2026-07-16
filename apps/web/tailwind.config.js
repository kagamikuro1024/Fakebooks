/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        'fb-blue': 'var(--fb-blue)',
        'fb-blue-msg': 'var(--fb-blue-msg)',
        'fb-bubble-ai': 'var(--fb-bubble-ai)',
        'fb-bg': 'var(--fb-bg)',
        'fb-card': 'var(--fb-card)',
        'fb-hover': 'var(--fb-hover)',
        'fb-border': 'var(--fb-border)',
        'fb-text': 'var(--fb-text)',
        'fb-text-muted': 'var(--fb-text-muted)',
        'fb-text-onblue': 'var(--fb-text-onblue)',
        'fb-online': 'var(--fb-online)',
        'fb-bot': 'var(--fb-bot)',
        'fb-human': 'var(--fb-human)',
        'fb-paused': 'var(--fb-paused)',
      },
      borderRadius: {
        'bubble': 'var(--r-bubble)',
        'card': 'var(--r-card)',
        'pill': 'var(--r-pill)',
      },
      boxShadow: {
        'fb-card': 'var(--shadow-card)',
      },
      fontFamily: {
        sans: ['-apple-system', '"Segoe UI"', 'Roboto', 'Helvetica', 'Arial', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
