// Shared stack-segment color source. Both StackedBarChartRender (the chart)
// and CanvasToolsSidebar (the field-chip list) import from here so a given
// field index always resolves to the exact same color in both places.

export interface ColorScheme {
  base: string;
  hover: string;
  top: string;
  topHover: string;
}

// Hand-picked, high-contrast against each other and against the white card
// background. Used in order for the first N fields.
const CURATED_PALETTE: ColorScheme[] = [
  { base: "#8B5CF6", hover: "#7C3AED", top: "#A78BFA", topHover: "#8B5CF6" }, // Violet
  { base: "#0EA5E9", hover: "#0284C7", top: "#38BDF8", topHover: "#0EA5E9" }, // Sky
  { base: "#10B981", hover: "#059669", top: "#34D399", topHover: "#10B981" }, // Emerald
  { base: "#F59E0B", hover: "#D97706", top: "#FBBF24", topHover: "#F59E0B" }, // Amber
  { base: "#EC4899", hover: "#DB2777", top: "#F472B6", topHover: "#EC4899" }, // Pink
  { base: "#F97316", hover: "#EA580C", top: "#FB923C", topHover: "#F97316" }, // Orange
  { base: "#14B8A6", hover: "#0D9488", top: "#2DD4BF", topHover: "#14B8A6" }, // Teal
  { base: "#6366F1", hover: "#4F46E5", top: "#818CF8", topHover: "#6366F1" }, // Indigo
];

// Golden-angle hue stepping keeps every generated color maximally spread
// out from its neighbors no matter how many fields get added, instead of
// clustering or repeating like a plain modulo over a short list would.
const GOLDEN_ANGLE = 137.508;

function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + hue / 30) % 12;
    const c = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * c).toString(16).padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

/** Full gradient-ready color scheme for a stack field at a given index. */
export function getSegmentColorScheme(index: number): ColorScheme {
  if (index < CURATED_PALETTE.length) return CURATED_PALETTE[index];

  // Offset past the curated set so the generated hues don't echo them.
  const hue = ((index - CURATED_PALETTE.length + 1) * GOLDEN_ANGLE) % 360;
  return {
    base: hslToHex(hue, 0.62, 0.56),
    hover: hslToHex(hue, 0.62, 0.46),
    top: hslToHex(hue, 0.62, 0.68),
    topHover: hslToHex(hue, 0.62, 0.56),
  };
}

/** Solid swatch color for a stack field at a given index (e.g. sidebar chips). */
export function getSegmentColor(index: number): string {
  return getSegmentColorScheme(index).base;
}
