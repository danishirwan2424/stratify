import { useMemo } from "react";
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  AreaChart,
  Area,
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  ZAxis,
  Tooltip,
  Legend,
  CartesianGrid,
  ResponsiveContainer,
} from "recharts";

import type { ChartProps } from "../types/dashboard.types";
import { groupByCategory } from "../../../utils/chartDataTransform";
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

  // Guard: if key columns are missing, show a useful message
  if (!x || !y) {
    return <EmptyState message={`Chart is missing axis config (x="${x}", y="${y}")`} />;
  }

  if (!data || data.length === 0) {
    return <EmptyState message="No data to display." />;
  }

  const isCategorical = typeof data[0]?.[x] === "string";
  const isStacked = chart.type === "stacked_bar_chart" || chart.type === "stacked_bar";

  // Only aggregate for non-stacked bar types
  const shouldAggregate = isCategorical && !isStacked;

  // ✨ Only the columns this chart actually plots. Recharts gets a much
  // lighter row shape to iterate/diff instead of every raw column.
  const neededKeys = useMemo(() => {
    const keys = new Set<string>([x, y]);
    if (y2) keys.add(y2);
    if (z) keys.add(z);
    return keys;
  }, [x, y, y2, z]);

  // ✨ Memoized — only recomputes when the inputs that actually affect it
  // change, instead of on every render that reaches this component.
  const processedData = useMemo(() => {
    if (isStacked) return null; // stacked bar builds its own dataset below
    if (shouldAggregate) return groupByCategory(data, x, y, "avg");

    // Trim each row down to just the keys this chart uses.
    return data.map((row) => {
      const obj: Record<string, unknown> = {};
      neededKeys.forEach((k) => {
        obj[k] = row[k];
      });
      return obj;
    });
  }, [isStacked, shouldAggregate, data, x, y, neededKeys]);

  const stackMetrics = useMemo(
    () => [y, y2].filter(Boolean) as string[],
    [y, y2]
  );

  // ✨ Memoized, and now only copies x + the stacked metrics per row instead
  // of spreading the entire row.
  const normalizedData = useMemo(() => {
    if (!isStacked) return null;
    return data.map((row) => {
      const obj: Record<string, unknown> = { [x]: row[x] };
      stackMetrics.forEach((metric) => {
        const parsed = Number(row[metric]);
        obj[metric] = isNaN(parsed) ? 0 : parsed;
      });
      return obj;
    });
  }, [isStacked, data, x, stackMetrics]);

  const renderChartBody = () => {
    switch (chart.type) {

      /* ───────────────── BAR CHART ───────────────── */
      case "bar_chart":
        return (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={processedData ?? []} margin={chartMargin}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey={x} {...commonAxisStyle} />
              <YAxis {...commonAxisStyle} />
              <Tooltip content={<PremiumTooltip />} />
              <Bar dataKey={y} fill={COLORS[0]} radius={[6, 6, 0, 0]} maxBarSize={48} />
            </BarChart>
          </ResponsiveContainer>
        );

      /* ───────────────── GROUPED BAR ───────────────── */
      case "grouped_bar":
      case "grouped_bar_chart":
        return (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={processedData ?? []} margin={chartMargin}>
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

      /* ───────────────── STACKED BAR ───────────────── */
      case "stacked_bar":
      case "stacked_bar_chart":
        return (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={normalizedData ?? []} margin={chartMargin}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey={x} {...commonAxisStyle} />
              <YAxis {...commonAxisStyle} />
              <Tooltip content={<PremiumTooltip />} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              {stackMetrics.map((metric, i) => (
                <Bar
                  key={`${metric}-${i}`}
                  dataKey={metric}
                  stackId="a"
                  fill={COLORS[i % COLORS.length]}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        );

      /* ───────────────── LINE CHART ───────────────── */
      case "line_chart":
        return (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={processedData ?? []} margin={chartMargin}>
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

      /* ───────────────── AREA CHART ───────────────── */
      case "area_chart":
        return (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={processedData ?? []} margin={chartMargin}>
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

      /* ───────────────── SCATTER CHART ───────────────── */
      case "scatter_chart":
        return (
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={chartMargin}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
              <XAxis dataKey={x} name={x} {...commonAxisStyle} type="number" />
              <YAxis dataKey={y} name={y} {...commonAxisStyle} />
              <Tooltip content={<PremiumTooltip />} cursor={{ strokeDasharray: "3 3" }} />
              <Scatter data={processedData ?? []} fill={COLORS[0]} fillOpacity={0.75} />
            </ScatterChart>
          </ResponsiveContainer>
        );

      /* ───────────────── BUBBLE CHART ───────────────── */
      case "bubble_chart":
        return (
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={chartMargin}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
              <XAxis dataKey={x} name={x} {...commonAxisStyle} type="number" />
              <YAxis dataKey={y} name={y} {...commonAxisStyle} />
              <ZAxis dataKey={z ?? y} range={[40, 400]} />
              <Tooltip content={<PremiumTooltip />} />
              <Scatter data={processedData ?? []} fill={COLORS[0]} fillOpacity={0.6} />
            </ScatterChart>
          </ResponsiveContainer>
        );

      default:
        return (
          <EmptyState message={`BarRenderer: unknown type "${chart.type}"`} />
        );
    }
  };

  return (
    <div style={{ width: "100%", height: "100%" }}>
      {renderChartBody()}
    </div>
  );
}