/**
 * StayDocs design tokens — typed source of truth for app code.
 * Mirrors docs/04-UIUX-BRIEF.md §2. The build-failing `audit:tokens` script
 * rejects any hex in app/ or components/ that is not one of these 23 values.
 */
export const tokens = {
  canvas: "#FBF9F6",
  surface: "#FFFFFF",
  "surface-muted": "#F4F1EC",
  hairline: "#EBE8E3",
  "past-fill": "#ECEAE6",
  beige: "#FBEEE0",
  "sage-tint": "#D9EADD",
  sage: "#4A7C59",
  "sage-bg": "#EDF2EE",
  amber: "#C7923A",
  "amber-tint": "#FFF4E3",
  "amber-border": "#E8C78A",
  brick: "#B04A3F",
  "brick-tint": "#F6EDEC",
  ink: "#1F1D1B",
  "ink-2": "#6B6560",
  "ink-3": "#A8A39C",
  "ch-airbnb": "#C26660",
  "ch-booking": "#1E3D6B",
  "ch-agoda": "#D19238",
  "ch-mmt": "#7A4A8A",
  "ch-direct": "#3D9960",
  "ch-manual": "#8A8580",
} as const;

export type TokenName = keyof typeof tokens;

/** The 23 allowed hex values (uppercase), e.g. for the token audit. */
export const TOKEN_HEXES: readonly string[] = Object.values(tokens).map((h) =>
  h.toUpperCase(),
);
