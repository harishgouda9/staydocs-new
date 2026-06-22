import type { Config } from "tailwindcss";

/**
 * StayDocs design system — Tailwind config.
 * Source of truth: docs/04-UIUX-BRIEF.md §2 (23 color tokens) and §4 (spacing/sizing).
 * Do NOT add Material tokens (bg-primary, text-on-surface). Do NOT add a hex
 * that is not one of the 23 tokens below — `npm run audit:tokens` will fail.
 */
const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Surfaces & neutrals
        canvas: "#FBF9F6",
        surface: "#FFFFFF",
        "surface-muted": "#F4F1EC",
        hairline: "#EBE8E3",
        "past-fill": "#ECEAE6",
        beige: "#FBEEE0",
        // Sage (secondary: confirmed, available, today ring)
        "sage-tint": "#D9EADD",
        sage: "#4A7C59",
        "sage-bg": "#EDF2EE",
        // Amber (primary brand: active nav, pending)
        amber: "#C7923A",
        "amber-tint": "#FFF4E3",
        "amber-border": "#E8C78A",
        // Brick (destructive, cancelled, errors, conflict)
        brick: "#B04A3F",
        "brick-tint": "#F6EDEC",
        // Ink (primary text, CTAs, FAB, selected)
        ink: "#1F1D1B",
        "ink-2": "#6B6560",
        "ink-3": "#A8A39C",
        // Channel source colors (muted dots/stripes only)
        "ch-airbnb": "#C26660",
        "ch-booking": "#1E3D6B",
        "ch-agoda": "#D19238",
        "ch-mmt": "#7A4A8A",
        "ch-direct": "#3D9960",
        "ch-manual": "#8A8580",
      },
      // Design spacing scale (px): 4, 8, 12, 14, 16, 20, 24, 32, 40, 48.
      // Tailwind defaults already express the scale (1=4, 2=8, 3=12, 3.5=14,
      // 4=16, 5=20, 6=24, 8=32, 10=40, 12=48). These add the off-scale design
      // sizes used by the shell so they are first-class utilities.
      spacing: {
        nav: "88px", // bottom nav height (h-nav) — never h-20
        topbar: "56px", // top bar height
        cta: "52px", // sticky primary CTA height
        input: "48px", // inputs / buttons height
      },
      height: {
        nav: "88px",
        topbar: "56px",
        cta: "52px",
        input: "48px",
      },
      borderRadius: {
        cell: "6px", // calendar cells
        pill: "10px", // inputs / pills
        card: "14px", // cards
        sheet: "20px", // bottom sheets (top corners)
      },
      fontFamily: {
        sans: ["var(--font-inter)", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      // Motion — calm, brief, eased. Always paired with `motion-reduce:animate-none`
      // at the call site so reduced-motion users get the static result.
      keyframes: {
        "fade-in": {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
        "sheet-up": {
          from: { transform: "translateY(100%)" },
          to: { transform: "translateY(0)" },
        },
        "pop-in": {
          from: { opacity: "0", transform: "translateY(-4px) scale(0.97)" },
          to: { opacity: "1", transform: "translateY(0) scale(1)" },
        },
        "rise-in": {
          from: { opacity: "0", transform: "translateY(10px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        "fade-in": "fade-in 200ms ease-out",
        "sheet-up": "sheet-up 340ms cubic-bezier(0.22, 1, 0.36, 1)",
        "pop-in": "pop-in 160ms ease-out",
        "rise-in": "rise-in 420ms cubic-bezier(0.22, 1, 0.36, 1) both",
      },
    },
  },
  plugins: [],
};
export default config;
