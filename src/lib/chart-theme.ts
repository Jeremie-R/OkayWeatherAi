/**
 * Shared chrome for the Recharts tooltips.
 *
 * Recharts paints its own panel — white background, near-black label — and
 * merges only the properties contentStyle actually names. Every tooltip in
 * the app named the radius, border and font size but no colours, so the
 * panel stayed white in dark mode and the hour label went white-on-white.
 *
 * The border is mixed from --foreground rather than taken from --border:
 * the paper style sets --border to transparent, which is right for a card
 * sitting on a tinted page but leaves a floating panel with no edge at all.
 *
 * Item colours are left alone on purpose. Recharts tints each row with its
 * series colour, which is what tells rain from temperature when both share
 * a tooltip.
 */
export const TOOLTIP_PROPS = {
  contentStyle: {
    borderRadius: 12,
    border: "1px solid color-mix(in oklab, var(--foreground) 14%, transparent)",
    backgroundColor: "var(--popover)",
    color: "var(--popover-foreground)",
    fontSize: 12,
  },
  labelStyle: { color: "var(--muted-foreground)" },
} as const;
