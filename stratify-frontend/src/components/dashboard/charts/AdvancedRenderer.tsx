import {
  BarChart, Bar, Cell,
  XAxis, YAxis,
  Tooltip, CartesianGrid,
  ResponsiveContainer,
} from "recharts";

import {
  COLORS,
  commonAxisStyle, gridProps, chartMargin,
  PremiumTooltip, EmptyState,
} from "../charts/ChartShared";

import type { ChartProps } from "./ChartShared";

/* ------------------------------------------------------------------
   Histogram
------------------------------------------------------------------ */

function Histogram({ chart, data }: ChartProps) {
  const field = chart.x ?? chart.y ?? "";
  const rawValues = data
    .map((d) => parseFloat(d[field]))
    .filter((v) => isFinite(v));

  if (rawValues.length === 0) {
    return <EmptyState message="No numeric data for histogram" />;
  }

  const min = Math.min(...rawValues);
  const max = Math.max(...rawValues);
  const binCount = Math.min(20, Math.ceil(Math.sqrt(rawValues.length)));
  const binSize = (max - min) / binCount || 1;

  const bins = Array.from({ length: binCount }, (_, i) => {
    const lo = min + i * binSize;
    const hi = lo + binSize;
    return {
      range: `${lo.toFixed(1)}–${hi.toFixed(1)}`,
      count: rawValues.filter(
        (v) => v >= lo && (i === binCount - 1 ? v <= hi : v < hi)
      ).length,
    };
  });

  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={bins} margin={chartMargin}>
        <CartesianGrid {...gridProps} />
        <XAxis dataKey="range" {...commonAxisStyle} interval="preserveStartEnd" />
        <YAxis {...commonAxisStyle} />
        <Tooltip content={<PremiumTooltip />} />
        <Bar dataKey="count" fill={COLORS[0]} radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/* ------------------------------------------------------------------
   Box plot (custom SVG — Recharts has no native box plot)
------------------------------------------------------------------ */

type BoxStats = {
  min: number; q1: number; median: number; q3: number; max: number;
  outliers: number[];
};

function computeBox(vals: number[]): BoxStats {
  const s = [...vals].sort((a, b) => a - b);
  const q = (p: number) => {
    const idx = p * (s.length - 1);
    const lo = Math.floor(idx);
    return s[lo] + (idx - lo) * ((s[lo + 1] ?? s[lo]) - s[lo]);
  };
  const q1 = q(0.25), median = q(0.5), q3 = q(0.75);
  const iqr = q3 - q1;
  const fenceLo = q1 - 1.5 * iqr;
  const fenceHi = q3 + 1.5 * iqr;
  const whiskerVals = s.filter((v) => v >= fenceLo && v <= fenceHi);
  return {
    min: Math.min(...whiskerVals),
    q1, median, q3,
    max: Math.max(...whiskerVals),
    outliers: s.filter((v) => v < fenceLo || v > fenceHi),
  };
}

function BoxPlot({ chart, data }: ChartProps) {
  const catKey = chart.x ?? "";
  const valKey = chart.y ?? "";
  const groups = Array.from(new Set(data.map((d) => d[catKey])));

  const boxes = groups.map((g) => ({
    group: g,
    stats: computeBox(
      data
        .filter((d) => d[catKey] === g)
        .map((d) => Number(d[valKey] ?? 0))
    ),
  }));

  const allVals = data.map((d) => Number(d[valKey] ?? 0));
  const globalMin = Math.min(...allVals);
  const globalMax = Math.max(...allVals);
  const range = globalMax - globalMin || 1;

  const plotTop = 10;
  const plotH = 180;
  const svgH = 230;
  const boxW = Math.min(40, Math.floor(320 / groups.length));
  const gutter = Math.max(boxW * 1.6, 64);
  const svgW = gutter * groups.length + 60;

  const toY = (v: number) =>
    plotTop + plotH - ((v - globalMin) / range) * plotH;

  return (
    <div className="overflow-auto w-full">
      <svg width={svgW} height={svgH}>
        {boxes.map(({ group, stats }, i) => {
          const cx = 40 + i * gutter + gutter / 2;
          const hw = boxW / 2;
          const color = COLORS[i % COLORS.length];

          return (
            <g key={i}>
              {/* Whisker lines */}
              <line x1={cx} y1={toY(stats.min)} x2={cx} y2={toY(stats.q1)}
                stroke={color} strokeWidth={1.5} strokeDasharray="3 2" />
              <line x1={cx} y1={toY(stats.q3)} x2={cx} y2={toY(stats.max)}
                stroke={color} strokeWidth={1.5} strokeDasharray="3 2" />

              {/* Min / max caps */}
              <line x1={cx - hw / 2} y1={toY(stats.min)} x2={cx + hw / 2} y2={toY(stats.min)}
                stroke={color} strokeWidth={1.5} />
              <line x1={cx - hw / 2} y1={toY(stats.max)} x2={cx + hw / 2} y2={toY(stats.max)}
                stroke={color} strokeWidth={1.5} />

              {/* IQR box */}
              <rect
                x={cx - hw}
                y={toY(stats.q3)}
                width={boxW}
                height={Math.max(1, toY(stats.q1) - toY(stats.q3))}
                fill={color}
                fillOpacity={0.18}
                stroke={color}
                strokeWidth={1.5}
                rx={3}
              />

              {/* Median line */}
              <line x1={cx - hw} y1={toY(stats.median)} x2={cx + hw} y2={toY(stats.median)}
                stroke={color} strokeWidth={2.5} />

              {/* Outlier dots */}
              {stats.outliers.map((ov, oi) => (
                <circle key={oi} cx={cx} cy={toY(ov)} r={3}
                  fill={color} fillOpacity={0.65} />
              ))}

              {/* Group label */}
              <text x={cx} y={svgH - 10} textAnchor="middle" fontSize={10} fill="#6b7280">
                {String(group).slice(0, 10)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/* ------------------------------------------------------------------
   Waterfall chart
------------------------------------------------------------------ */

function WaterfallChart({ chart, data }: ChartProps) {
  const x = chart.x ?? "";
  const y = chart.y ?? "";

  let running = 0;
  const waterfallData = data.map((d) => {
    const val = Number(d[y] ?? 0);
    const base = running;
    running += val;
    return {
      name: d[x],
      base,
      value: val,
      positive: val >= 0,
    };
  });

  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={waterfallData} margin={chartMargin}>
        <CartesianGrid {...gridProps} />
        <XAxis dataKey="name" {...commonAxisStyle} />
        <YAxis {...commonAxisStyle} />
        <Tooltip
          content={({ active, payload, label }: any) => {
            if (!active || !payload?.length) return null;
            const d = payload.find((p: any) => p.dataKey === "value");
            if (!d) return null;
            return (
              <div className="bg-white border border-gray-200 shadow-xl rounded-xl px-3 py-2 text-xs">
                <p className="font-semibold text-gray-700 mb-1">{label}</p>
                <span
                  className={
                    d.value >= 0
                      ? "text-emerald-600 font-semibold"
                      : "text-red-500 font-semibold"
                  }
                >
                  {d.value >= 0 ? "+" : ""}
                  {d.value.toLocaleString()}
                </span>
              </div>
            );
          }}
        />
        {/* Invisible base for offset */}
        <Bar dataKey="base" stackId="wf" fill="transparent" />
        <Bar dataKey="value" stackId="wf" radius={[4, 4, 0, 0]} maxBarSize={48}>
          {waterfallData.map((entry, i) => (
            <Cell key={i} fill={entry.positive ? COLORS[1] : COLORS[3]} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/* ------------------------------------------------------------------
   AdvancedRenderer router
------------------------------------------------------------------ */

export default function AdvancedRenderer({ chart, data }: ChartProps) {
  switch (chart.type) {
    case "histogram":
      return <Histogram chart={chart} data={data} />;
    case "box_plot":
      return <BoxPlot chart={chart} data={data} />;
    case "waterfall_chart":
      return <WaterfallChart chart={chart} data={data} />;
    default:
      return (
        <EmptyState message={`AdvancedRenderer: unknown type "${chart.type}"`} />
      );
  }
}