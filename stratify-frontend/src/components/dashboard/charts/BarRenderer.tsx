import {
  BarChart, Bar,
  LineChart, Line,
  AreaChart, Area,
  ScatterChart, Scatter,
  XAxis, YAxis, ZAxis,
  Tooltip, Legend, CartesianGrid,
  ResponsiveContainer,
} from "recharts";

import type { ChartProps } from "./ChartShared";

import {
  COLORS,
  commonAxisStyle,
  gridProps,
  chartMargin,
  PremiumTooltip,
  EmptyState,
} from "./ChartShared";

export default function BarRenderer({ chart, data }: ChartProps) {
  const x = chart.x ?? "";
  const y = chart.y ?? "";
  const y2 = chart.y2;
  const z = chart.z;

  switch (chart.type) {

    /* ── Bar chart ───────────────────────────────────────────────── */
    case "bar_chart":
      return (
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={data} margin={chartMargin}>
            <CartesianGrid {...gridProps} />
            <XAxis dataKey={x} {...commonAxisStyle} />
            <YAxis {...commonAxisStyle} />
            <Tooltip content={<PremiumTooltip />} />
            <Bar dataKey={y} fill={COLORS[0]} radius={[6, 6, 0, 0]} maxBarSize={48} />
          </BarChart>
        </ResponsiveContainer>
      );

    /* ── Grouped bar ─────────────────────────────────────────────── */
    case "grouped_bar":
      return (
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={data} margin={chartMargin}>
            <CartesianGrid {...gridProps} />
            <XAxis dataKey={x} {...commonAxisStyle} />
            <YAxis {...commonAxisStyle} />
            <Tooltip content={<PremiumTooltip />} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            <Bar dataKey={y} fill={COLORS[0]} radius={[4, 4, 0, 0]} maxBarSize={32} />
            {y2 && (
              <Bar dataKey={y2} fill={COLORS[1]} radius={[4, 4, 0, 0]} maxBarSize={32} />
            )}
          </BarChart>
        </ResponsiveContainer>
      );

    /* ── Stacked bar ─────────────────────────────────────────────── */
    case "stacked_bar": {
      const metrics = [y, y2].filter(Boolean) as string[];
      return (
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={data} margin={chartMargin}>
            <CartesianGrid {...gridProps} />
            <XAxis dataKey={x} {...commonAxisStyle} />
            <YAxis {...commonAxisStyle} />
            <Tooltip content={<PremiumTooltip />} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            {metrics.map((metric, i) => (
              <Bar
                key={metric}
                dataKey={metric}
                stackId="stack"
                fill={COLORS[i % COLORS.length]}
                radius={i === metrics.length - 1 ? [6, 6, 0, 0] : [0, 0, 0, 0]}
                maxBarSize={48}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      );
    }

    /* ── Line chart ──────────────────────────────────────────────── */
    case "line_chart":
      return (
        <ResponsiveContainer width="100%" height={260}>
          <LineChart data={data} margin={chartMargin}>
            <CartesianGrid {...gridProps} />
            <XAxis dataKey={x} {...commonAxisStyle} />
            <YAxis {...commonAxisStyle} />
            <Tooltip content={<PremiumTooltip />} />
            {y2 && <Legend wrapperStyle={{ fontSize: 11 }} />}
            <Line
              type="monotone"
              dataKey={y}
              stroke={COLORS[0]}
              strokeWidth={2.5}
              dot={{ r: 3, fill: COLORS[0] }}
              activeDot={{ r: 5 }}
            />
            {y2 && (
              <Line
                type="monotone"
                dataKey={y2}
                stroke={COLORS[1]}
                strokeWidth={2.5}
                dot={{ r: 3, fill: COLORS[1] }}
                activeDot={{ r: 5 }}
              />
            )}
          </LineChart>
        </ResponsiveContainer>
      );

    /* ── Area chart ──────────────────────────────────────────────── */
    case "area_chart":
      return (
        <ResponsiveContainer width="100%" height={260}>
          <AreaChart data={data} margin={chartMargin}>
            <defs>
              <linearGradient id="areaFill0" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={COLORS[0]} stopOpacity={0.35} />
                <stop offset="95%" stopColor={COLORS[0]} stopOpacity={0.03} />
              </linearGradient>
              <linearGradient id="areaFill1" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={COLORS[1]} stopOpacity={0.3} />
                <stop offset="95%" stopColor={COLORS[1]} stopOpacity={0.03} />
              </linearGradient>
            </defs>
            <CartesianGrid {...gridProps} />
            <XAxis dataKey={x} {...commonAxisStyle} />
            <YAxis {...commonAxisStyle} />
            <Tooltip content={<PremiumTooltip />} />
            {y2 && <Legend wrapperStyle={{ fontSize: 11 }} />}
            <Area
              type="monotone"
              dataKey={y}
              stroke={COLORS[0]}
              strokeWidth={2.5}
              fill="url(#areaFill0)"
            />
            {y2 && (
              <Area
                type="monotone"
                dataKey={y2}
                stroke={COLORS[1]}
                strokeWidth={2}
                fill="url(#areaFill1)"
              />
            )}
          </AreaChart>
        </ResponsiveContainer>
      );

    /* ── Scatter chart ───────────────────────────────────────────── */
    case "scatter_chart":
      return (
        <ResponsiveContainer width="100%" height={260}>
          <ScatterChart margin={chartMargin}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
            <XAxis dataKey={x} name={x} {...commonAxisStyle} />
            <YAxis dataKey={y} name={y} {...commonAxisStyle} />
            <Tooltip content={<PremiumTooltip />} cursor={{ strokeDasharray: "3 3" }} />
            <Scatter data={data} fill={COLORS[0]} fillOpacity={0.75} />
          </ScatterChart>
        </ResponsiveContainer>
      );

    /* ── Bubble chart ────────────────────────────────────────────── */
    case "bubble_chart":
      return (
        <ResponsiveContainer width="100%" height={260}>
          <ScatterChart margin={chartMargin}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
            <XAxis dataKey={x} name={x} {...commonAxisStyle} />
            <YAxis dataKey={y} name={y} {...commonAxisStyle} />
            <ZAxis dataKey={z ?? y} range={[40, 400]} name={z ?? y} />
            <Tooltip content={<PremiumTooltip />} cursor={{ strokeDasharray: "3 3" }} />
            <Scatter data={data} fill={COLORS[0]} fillOpacity={0.6} />
          </ScatterChart>
        </ResponsiveContainer>
      );

    default:
      return <EmptyState message={`BarRenderer: unknown type "${chart.type}"`} />;
  }
}