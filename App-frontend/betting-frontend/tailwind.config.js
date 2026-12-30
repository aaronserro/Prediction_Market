/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,jsx,ts,tsx}",
  ],
  theme: {
    // Square corners everywhere, as on the landing page. Only true circles
    // (dots, avatars, the coin, switches) stay round.
    borderRadius: {
      none: "0",
      sm: "0",
      DEFAULT: "0",
      md: "0",
      lg: "0",
      xl: "0",
      "2xl": "0",
      "3xl": "0",
      full: "9999px",
    },
    extend: {
      colors: {
        gold: "#FFD700",
        night: "#0b0b0f",
        ink: "#111111",
        // Pryzm design tokens (defined as CSS variables in src/index.css)
        bg: "var(--bg)",
        sf: "var(--sf)",
        sf2: "var(--sf2)",
        bd: "var(--bd)",
        bd2: "var(--bd2)",
        tx: "var(--tx)",
        tx2: "var(--tx2)",
        mu: "var(--mu)",
        pr: "var(--pr)",
        prh: "var(--prh)",
        prs: "var(--prs)",
        prt: "var(--prt)",
        am: "var(--am)",
        ams: "var(--ams)",
        amt: "var(--amt)",
        rank1: "var(--rank-1)",
        rank2: "var(--rank-2)",
        rank3: "var(--rank-3)",
        yes: "var(--yes)",
        yess: "var(--yess)",
        no: "var(--no)",
        nos: "var(--nos)",
        // The main action: ink in light mode, near-white in dark, teal on hover.
        act: "var(--act)",
        acth: "var(--acth)",
        onact: "var(--onact)",
      },
      // Archivo throughout. "mono" is Archivo with tabular figures (see index.css), so
      // numbers line up without a second typeface.
      fontFamily: {
        sans: ["Archivo", "system-ui", "sans-serif"],
        mono: ["Archivo", "system-ui", "sans-serif"],
      },
      // Glass panels: a bright inner edge and a violet glow along the bottom, no drop shadow.
      boxShadow: {
        soft: "var(--sh-lift)",
        sh: "var(--sh)",
        lift: "var(--sh-lift)",
        trade: "var(--sh-lift)",
        seg: "var(--sh-seg)",
      },
      maxWidth: {
        page: "1240px",
      },
    },
  },
  plugins: [],
}
