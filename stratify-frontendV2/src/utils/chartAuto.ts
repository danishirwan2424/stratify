/* ============================================================
   chartAuto.ts  –  Smart chart-type detection & configuration
   ============================================================ */

/* ------------------------------------------------------------------
   Types
------------------------------------------------------------------ */

export type Dataset = Record<string, any>[];

export type ChartType =
  | "bar_chart"
  | "line_chart"
  | "area_chart"
  | "scatter_chart"
  | "pie_chart"
  | "donut_chart"
  | "histogram"
  | "stacked_bar"
  | "grouped_bar"
  | "heatmap"
  | "bubble_chart"
  | "waterfall_chart"
  | "treemap"
  | "box_plot";

export type ColumnKind = "numeric" | "categorical" | "time" | "id" | "boolean" | "unknown";

export type DistributionShape = "normal" | "skewed_right" | "skewed_left" | "uniform" | "bimodal" | "unknown";


export interface ColumnMeta {
  key: string;
  normalizedKey: string;
  kind: ColumnKind;
  nullRate: number;
  uniqueRate: number;
  uniqueCount: number;
  sampleSize: number;
  isHighCardinality: boolean;
  isLowValue: boolean;
  numericStats?: {
    min: number;
    max: number;
    mean: number;
    stdDev: number;
    hasOutliers: boolean;
    distributionShape: DistributionShape;
  };
}

export interface DatasetProfile {
  rowCount: number;
  columnCount: number;
  columns: ColumnMeta[];
  numeric: string[];
  categorical: string[];
  time: string[];
  ids: string[];
  booleans: string[];
  hasAggregationOpportunity: boolean;
  aggreagationCandidates: { groupBy: string; measure: string }[];
}

export interface ChartSuggestion {
  type: ChartType;
  score: number;
  title: string;
  x?: string;
  y?: string;
  y2?: string;
  z?: string;
  category?: string;
  value?: string;
  series?: string;
  groupBy?: string;
  reasoning: string[];
  warnings: string[];
  rendererCompatible: boolean;
}

export interface AutoDetectResult {
  best: ChartSuggestion;
  alternatives: ChartSuggestion[];
  profile: DatasetProfile;
}

/* ------------------------------------------------------------------
   Heuristics config  –  fully configurable
------------------------------------------------------------------ */

export interface HeuristicsConfig {
  /** Fraction of non-null values that must be numeric for a column to be numeric (0–1) */
  numericThreshold: number;
  /** Number of rows to sample for profiling */
  sampleSize: number;
  /** Unique ratio above which a categorical column is "high cardinality" */
  highCardinalityThreshold: number;
  /** Unique ratio below which a categorical column is good for pie/donut */
  pieMaxUniqueRate: number;
  /** Absolute unique count above which pie/donut is discouraged */
  pieMaxUniqueCount: number;
  /** Fraction of nulls above which a column is flagged low-value */
  highNullRateThreshold: number;
  /** z-score threshold for outlier detection */
  outlierZScore: number;
  /** Supported chart types for the current renderer */
  supportedChartTypes: ChartType[];
  /** Column name patterns treated as IDs and excluded from axes */
  idPatterns: RegExp[];
  /** Column name patterns treated as low-value / technical */
  lowValuePatterns: RegExp[];
  /** Column name patterns that signal time/date columns */
  timePatterns: RegExp[];
}

export const DEFAULT_HEURISTICS: HeuristicsConfig = {
  numericThreshold: 0.6,
  sampleSize: 50,
  highCardinalityThreshold: 0.8,
  pieMaxUniqueRate: 0.3,
  pieMaxUniqueCount: 12,
  highNullRateThreshold: 0.5,
  outlierZScore: 3,
  supportedChartTypes: [
    "bar_chart", "line_chart", "area_chart", "scatter_chart",
    "pie_chart", "donut_chart", "histogram", "stacked_bar",
    "grouped_bar", "heatmap", "bubble_chart", "waterfall_chart",
    "treemap", "box_plot",
  ],
  idPatterns: [
    /^id$/i, /_id$/i, /^uuid$/i, /^guid$/i, /^key$/i,
    /^pk$/i, /^fk_/i, /^index$/i, /^row_?num/i,
  ],
  lowValuePatterns: [
    /^(created|updated|modified|deleted)_(at|by|on)$/i,
    /^(insert|update|create)d?_?(time|date|at)$/i,
    /^(internal|__)/i,
    /hash$/i, /token$/i, /password$/i, /secret$/i,
    /^(etag|version|revision|checksum|crc)$/i,
  ],
  timePatterns: [
    /date/i, /time/i, /month/i, /year/i, /\bday\b/i,
    /timestamp/i, /period/i, /quarter/i, /week/i, /hour/i,
  ],
};

/* ------------------------------------------------------------------
   Profile cache
------------------------------------------------------------------ */

const profileCache = new WeakMap<Dataset, DatasetProfile>();

/* ------------------------------------------------------------------
   Helpers
------------------------------------------------------------------ */

/** Normalize a field name: trim, lowercase, replace non-alphanumeric with underscores */
export function normalizeFieldName(key: string): string {
  return key.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}

/** Reliably detect numeric strings without coercing booleans / arrays */
function isNumericValue(value: any): boolean {
  if (value === null || value === undefined || value === "") return false;
  if (typeof value === "boolean") return false;
  if (typeof value === "object") return false;
  const str = String(value).trim();
  if (str === "") return false;
  // Allow leading minus, optional decimal, optional exponent
  return /^-?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(str);
}

/** Parse a value to float when safe */
function toFloat(value: any): number | null {
  if (!isNumericValue(value)) return null;
  const n = parseFloat(String(value));
  return isFinite(n) ? n : null;
}

/** Check if a key matches any pattern in a list */
function matchesAny(key: string, patterns: RegExp[]): boolean {
  return patterns.some((p) => p.test(key));
}

/** Compute basic numeric stats over an array of numbers */
function computeNumericStats(
  values: number[],
  outlierZScore: number
): ColumnMeta["numericStats"] {
  if (values.length === 0) return undefined;

  const min = Math.min(...values);
  const max = Math.max(...values);
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance =
    values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length;
  const stdDev = Math.sqrt(variance);

  const hasOutliers =
    stdDev > 0 &&
    values.some((v) => Math.abs((v - mean) / stdDev) > outlierZScore);

  // Simple distribution shape detection via skewness proxy
  const shape = detectDistributionShape(values, mean, stdDev);

  return { min, max, mean, stdDev, hasOutliers, distributionShape: shape };
}

function detectDistributionShape(
  values: number[],
  mean: number,
  stdDev: number
): DistributionShape {
  if (values.length < 5 || stdDev === 0) return "unknown";

  // Pearson's moment coefficient of skewness
  const n = values.length;
  const skewness =
    values.reduce((sum, v) => sum + ((v - mean) / stdDev) ** 3, 0) / n;

  if (Math.abs(skewness) < 0.5) return "normal";
  if (skewness > 1.5) return "skewed_right";
  if (skewness < -1.5) return "skewed_left";

  // Check for bimodality with a simple valley test
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const lowerHalfMean =
    sorted.slice(0, mid).reduce((a, b) => a + b, 0) / mid;
  const upperHalfMean =
    sorted.slice(mid).reduce((a, b) => a + b, 0) / (sorted.length - mid);
  if (upperHalfMean - lowerHalfMean > stdDev * 1.5) return "bimodal";

  return skewness > 0 ? "skewed_right" : "skewed_left";
}

/* ------------------------------------------------------------------
   Dataset profiling
------------------------------------------------------------------ */

export function profileDataset(
  data: Dataset,
  config: HeuristicsConfig = DEFAULT_HEURISTICS
): DatasetProfile {
  // Return cached profile if available
  if (profileCache.has(data)) return profileCache.get(data)!;

  if (!data || data.length === 0) {
    const empty: DatasetProfile = {
      rowCount: 0, columnCount: 0, columns: [],
      numeric: [], categorical: [], time: [], ids: [], booleans: [],
      hasAggregationOpportunity: false, aggreagationCandidates: [],
    };
    profileCache.set(data, empty);
    return empty;
  }

  const sampleSize = Math.min(data.length, config.sampleSize);
  const sample = data.slice(0, sampleSize);

  // Collect all keys across rows (handles sparse datasets)
  const allKeys = Array.from(new Set(sample.flatMap((row) => Object.keys(row))));

  const columns: ColumnMeta[] = allKeys.map((key) => {
    const normalizedKey = normalizeFieldName(key);
    const values = sample.map((r) => r[key]);
    const nonNull = values.filter((v) => v !== null && v !== undefined && v !== "");
    const nullRate = 1 - nonNull.length / values.length;
    const uniqueValues = new Set(nonNull.map(String));
    const uniqueCount = uniqueValues.size;
    const uniqueRate = nonNull.length > 0 ? uniqueCount / nonNull.length : 0;

    // Determine column kind
    let kind: ColumnKind = "unknown";

    if (matchesAny(key, config.idPatterns) || matchesAny(normalizedKey, config.idPatterns)) {
      kind = "id";
    } else if (matchesAny(key, config.timePatterns) || matchesAny(normalizedKey, config.timePatterns)) {
      kind = "time";
    } else {
      const numericCount = nonNull.filter(isNumericValue).length;
      const numericRate = nonNull.length > 0 ? numericCount / nonNull.length : 0;

      const boolLike = nonNull.every(
        (v) => typeof v === "boolean" || /^(true|false|yes|no|0|1)$/i.test(String(v))
      );

      if (boolLike && uniqueCount <= 2) {
        kind = "boolean";
      } else if (numericRate >= config.numericThreshold) {
        kind = "numeric";
      } else {
        kind = "categorical";
      }
    }

    const isHighCardinality = kind === "categorical" && uniqueRate >= config.highCardinalityThreshold;
    const isLowValue =
      matchesAny(key, config.lowValuePatterns) ||
      matchesAny(normalizedKey, config.lowValuePatterns) ||
      nullRate >= config.highNullRateThreshold ||
      kind === "id";

    let numericStats: ColumnMeta["numericStats"] = undefined;
    if (kind === "numeric") {
      const nums = nonNull.map(toFloat).filter((v): v is number => v !== null);
      numericStats = computeNumericStats(nums, config.outlierZScore);
    }

    return {
      key,
      normalizedKey,
      kind,
      nullRate,
      uniqueRate,
      uniqueCount,
      sampleSize,
      isHighCardinality,
      isLowValue,
      numericStats,
    };
  });

  const usable = columns.filter((c) => !c.isLowValue);
  const numeric = usable.filter((c) => c.kind === "numeric").map((c) => c.key);
  const categorical = usable.filter((c) => c.kind === "categorical").map((c) => c.key);
  const time = usable.filter((c) => c.kind === "time").map((c) => c.key);
  const ids = columns.filter((c) => c.kind === "id").map((c) => c.key);
  const booleans = usable.filter((c) => c.kind === "boolean").map((c) => c.key);

  // Aggregation opportunities: a categorical + numeric pair with repeated category values
  const aggreagationCandidates: { groupBy: string; measure: string }[] = [];
  for (const catKey of categorical) {
    const col = columns.find((c) => c.key === catKey)!;
    if (col.uniqueCount < sampleSize * 0.9) {
      // repeated categories → aggregation makes sense
      for (const numKey of numeric) {
        aggreagationCandidates.push({ groupBy: catKey, measure: numKey });
      }
    }
  }

  const profile: DatasetProfile = {
    rowCount: data.length,
    columnCount: allKeys.length,
    columns,
    numeric,
    categorical,
    time,
    ids,
    booleans,
    hasAggregationOpportunity: aggreagationCandidates.length > 0,
    aggreagationCandidates,
  };

  profileCache.set(data, profile);
  return profile;
}

/* ------------------------------------------------------------------
   Scoring engine
------------------------------------------------------------------ */

interface ScoredChart {
  type: ChartType;
  score: number;
  title: string;
  props: Record<string, string | undefined>;
  reasoning: string[];
  warnings: string[];
}

function scoreCharts(
  profile: DatasetProfile,
  config: HeuristicsConfig
): ScoredChart[] {
  const { numeric, categorical, time, rowCount, columns } = profile;
  const scores: ScoredChart[] = [];

  const catCol = categorical[0];
  const catMeta = catCol ? columns.find((c) => c.key === catCol) : undefined;
  const numCol = numeric[0];
  const numCol2 = numeric[1];
  const timeCol = time[0];

  // ── Line chart ──────────────────────────────────────────────────
  if (timeCol && numCol) {
    const reasoning = ["Time column detected", "Numeric measure available"];
    let s = 80;
    if (numeric.length > 1) { s += 5; reasoning.push("Multiple series possible"); }
    scores.push({
      type: "line_chart", score: s,
      title: `${numCol} over ${timeCol}`,
      props: { x: timeCol, y: numCol, series: numeric[1] },
      reasoning, warnings: [],
    });
  }

  // ── Area chart ───────────────────────────────────────────────────
  if (timeCol && numCol) {
    const numMeta = columns.find((c) => c.key === numCol);
    const reasoning = ["Time column detected", "Area charts emphasise volume"];
    let s = 65;
    if (numMeta?.numericStats?.distributionShape === "skewed_right") {
      s += 10; reasoning.push("Right-skewed distribution suits area chart");
    }
    scores.push({
      type: "area_chart", score: s,
      title: `${numCol} Trend`,
      props: { x: timeCol, y: numCol },
      reasoning, warnings: [],
    });
  }

  // ── Bar chart ────────────────────────────────────────────────────
  if (catCol && numCol) {
    const reasoning = ["Categorical × numeric pair found"];
    const warnings: string[] = [];
    let s = 70;
    if (catMeta?.isHighCardinality) {
      s -= 20; warnings.push("High-cardinality category may produce cluttered bars");
    }
    if (profile.hasAggregationOpportunity) {
      s += 8; reasoning.push("Aggregation opportunity detected");
    }
    scores.push({
      type: "bar_chart", score: s,
      title: `${numCol} by ${catCol}`,
      props: { x: catCol, y: numCol },
      reasoning, warnings,
    });
  }

  // ── Grouped / Stacked bar ─────────────────────────────────────────
  if (catCol && numeric.length >= 2) {
    scores.push({
      type: "grouped_bar", score: 60,
      title: `${numCol} vs ${numCol2} by ${catCol}`,
      props: { x: catCol, y: numCol, y2: numCol2 },
      reasoning: ["Multiple numeric measures for same category"],
      warnings: [],
    });
    scores.push({
      type: "stacked_bar", score: 55,
      title: `Stacked ${numCol} & ${numCol2} by ${catCol}`,
      props: { x: catCol, y: numCol, y2: numCol2 },
      reasoning: ["Stacked view good for part-to-whole with multiple measures"],
      warnings: [],
    });
  }

  // ── Histogram ─────────────────────────────────────────────────────
  if (numCol) {
    const numMeta = columns.find((c) => c.key === numCol);
    const reasoning = ["Single numeric column distribution"];
    let s = 50;
    if (numMeta?.numericStats?.hasOutliers) {
      s += 10; reasoning.push("Outliers detected – histogram reveals distribution");
    }
    scores.push({
      type: "histogram", score: s,
      title: `${numCol} Distribution`,
      props: { x: numCol },
      reasoning, warnings: [],
    });
  }

  // ── Scatter chart ────────────────────────────────────────────────
  if (numeric.length >= 2) {
    const reasoning = ["Two numeric columns available for correlation"];
    let s = 60;
    if (rowCount > 200) { s += 5; reasoning.push("Large dataset suits scatter"); }
    scores.push({
      type: "scatter_chart", score: s,
      title: `${numCol} vs ${numCol2}`,
      props: { x: numCol, y: numCol2 },
      reasoning, warnings: [],
    });
  }

  // ── Bubble chart ─────────────────────────────────────────────────
  if (numeric.length >= 3) {
    scores.push({
      type: "bubble_chart", score: 55,
      title: `${numeric[0]} vs ${numeric[1]} (size: ${numeric[2]})`,
      props: { x: numeric[0], y: numeric[1], z: numeric[2] },
      reasoning: ["Three numeric dimensions available"],
      warnings: [],
    });
  }

  // ── Pie / Donut ──────────────────────────────────────────────────
  if (catCol && numCol) {
    const warnings: string[] = [];
    let s = 40;
    const goodForPie =
      catMeta &&
      catMeta.uniqueRate <= config.pieMaxUniqueRate &&
      catMeta.uniqueCount <= config.pieMaxUniqueCount;
    if (goodForPie) {
      s += 25;
    } else {
      s -= 15;
      warnings.push("Too many categories for a readable pie chart");
    }
    scores.push({
      type: "pie_chart", score: s,
      title: `${catCol} Distribution`,
      props: { x: catCol, y: numCol },
      reasoning: ["Part-to-whole relationship"], warnings,
    });
    scores.push({
      type: "donut_chart", score: s - 2,
      title: `${catCol} Share`,
      props: { x: catCol, y: numCol },
      reasoning: ["Donut variant for part-to-whole"], warnings,
    });
  }

  // ── Heatmap ───────────────────────────────────────────────────────
  if (categorical.length >= 2 && numCol) {
    scores.push({
      type: "heatmap", score: 55,
      title: `${numCol} Heatmap`,
      props: { x: categorical[0], y: categorical[1], value: numCol },
      reasoning: ["Two categorical dimensions + one numeric measure"],
      warnings: [],
    });
  }

  // ── Treemap ───────────────────────────────────────────────────────
  if (catCol && numCol) {
    const s = catMeta?.isHighCardinality ? 58 : 40;
    scores.push({
      type: "treemap", score: s,
      title: `${numCol} Treemap by ${catCol}`,
      props: { category: catCol, value: numCol },
      reasoning: ["Treemap handles high cardinality categories well"],
      warnings: [],
    });
  }

  // ── Box plot ──────────────────────────────────────────────────────
  if (numCol && catCol) {
    const numMeta = columns.find((c) => c.key === numCol);
    let s = 45;
    const reasoning = ["Categorical grouping with numeric distribution"];
    if (numMeta?.numericStats?.hasOutliers) {
      s += 15; reasoning.push("Outliers detected – box plot exposes them clearly");
    }
    scores.push({
      type: "box_plot", score: s,
      title: `${numCol} Distribution by ${catCol}`,
      props: { x: catCol, y: numCol },
      reasoning, warnings: [],
    });
  }

  // Filter to supported chart types and sort by score descending
  return scores
    .filter((s) => config.supportedChartTypes.includes(s.type))
    .sort((a, b) => b.score - a.score);
}

/* ------------------------------------------------------------------
   Public API
------------------------------------------------------------------ */

/** Auto-detect the best chart type and return ranked suggestions with profiling metadata */
export function autoDetectChart(
  data: Dataset,
  config: HeuristicsConfig = DEFAULT_HEURISTICS
): AutoDetectResult {
  const profile = profileDataset(data, config);

  if (data.length === 0) {
    const fallback: ChartSuggestion = {
      type: "bar_chart", score: 0, title: "Empty Data",
      reasoning: ["No data provided"], warnings: ["Dataset is empty"],
      rendererCompatible: config.supportedChartTypes.includes("bar_chart"),
    };
    return { best: fallback, alternatives: [], profile };
  }

  const scored = scoreCharts(profile, config);

  const toSuggestion = (s: ScoredChart): ChartSuggestion => ({
    type: s.type,
    score: s.score,
    title: s.title,
    ...s.props,
    reasoning: s.reasoning,
    warnings: s.warnings,
    rendererCompatible: config.supportedChartTypes.includes(s.type),
  });

  if (scored.length === 0) {
    const keys = Object.keys(data[0] || {});
    const fallback: ChartSuggestion = {
      type: "bar_chart", score: 10, title: "Auto Chart",
      x: keys[0], y: keys[1],
      reasoning: ["Fallback: insufficient column metadata"],
      warnings: ["Could not determine suitable chart type"],
      rendererCompatible: config.supportedChartTypes.includes("bar_chart"),
    };
    return { best: fallback, alternatives: [], profile };
  }

  return {
    best: toSuggestion(scored[0]),
    alternatives: scored.slice(1, 5).map(toSuggestion),
    profile,
  };
}

/** Build a complete chart config for a specified type (manual override) */
export function autoChartConfig(
  type: ChartType,
  data: Dataset,
  config: HeuristicsConfig = DEFAULT_HEURISTICS
): ChartSuggestion {
  const profile = profileDataset(data, config);
  const { numeric, categorical, time, columns } = profile;

  const x = time[0] ?? categorical[0] ?? Object.keys(data[0] ?? {})[0];
  const y = numeric[0] ?? Object.keys(data[0] ?? {})[1];

  const catMeta = x ? columns.find((c) => c.key === x) : undefined;
  const warnings: string[] = [];
  if (!config.supportedChartTypes.includes(type)) {
    warnings.push(`Chart type "${type}" is not in the supported renderer list`);
  }

  const base = {
    type,
    score: 100, // manual – user chose this
    warnings,
    rendererCompatible: config.supportedChartTypes.includes(type),
    reasoning: ["User-specified chart type"],
  };

  switch (type) {
    case "bar_chart":
    case "grouped_bar":
      return { ...base, x, y, title: `${y} by ${x}` };

    case "line_chart":
      return { ...base, x, y, title: `${y} over ${x}` };

    case "area_chart":
      return { ...base, x, y, title: `${y} Trend` };

    case "pie_chart":
    case "donut_chart": {
      if (catMeta?.isHighCardinality) {
        warnings.push("High-cardinality category – pie may be unreadable");
      }
    
      return {
        ...base,
        x,
        y,
        title: `${y} Distribution`,
      };
    }

    case "scatter_chart":
      return { ...base, x: numeric[0], y: numeric[1] ?? numeric[0], title: `${numeric[0]} vs ${numeric[1] ?? numeric[0]}` };

    case "bubble_chart":
      return { ...base, x: numeric[0], y: numeric[1] ?? numeric[0], z: numeric[2], title: `${numeric[0]} vs ${numeric[1]}` };

    case "histogram":
      return { ...base, x: numeric[0], title: `${numeric[0]} Distribution` };

case "stacked_bar": {
  const stackableMetrics = numeric.filter(
    (col) =>
      !["total", "overall", "score", "sum", "year", "rank"].includes(
        col.toLowerCase()
      )
  );

  return {
    ...base,
    x: categorical.find((c) => c !== "Rank") || categorical[0],
    y: stackableMetrics[0],
    y2: stackableMetrics[1],
    title: "Stacked Comparison",
  };
}

    case "heatmap":
      return { ...base, x: categorical[0], y: categorical[1], value: numeric[0], title: `${numeric[0]} Heatmap` };

    case "treemap":
      return { ...base, category: x, value: y, title: `${y} Treemap by ${x}` };

    case "waterfall_chart":
      return { ...base, x, y, title: `${y} Waterfall` };

    case "box_plot":
      return { ...base, x, y, title: `${y} Distribution by ${x}` };

    default:
      return { ...base, x, y, title: "Chart" };
  }
}
