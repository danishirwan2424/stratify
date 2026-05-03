import { COLORS, EmptyState } from "../charts/ChartShared";

import type { ChartProps } from "./ChartShared";

export default function HeatmapRenderer({ chart, data }: ChartProps) {
  const xKey = chart.x ?? "";
  const yKey = chart.y ?? "";
  const valKey = chart.value ?? chart.z ?? "";

  if (!xKey || !yKey || !valKey) {
    return <EmptyState message="Heatmap requires x, y, and value fields" />;
  }

  const xVals = Array.from(new Set(data.map((d) => d[xKey])));
  const yVals = Array.from(new Set(data.map((d) => d[yKey])));
  const allNums = data.map((d) => Number(d[valKey] ?? 0));
  const maxVal = Math.max(...allNums) || 1;

  const cellW = Math.max(24, Math.floor(360 / (xVals.length || 1)));
  const cellH = Math.max(20, Math.floor(200 / (yVals.length || 1)));
  const svgW = cellW * xVals.length + 90;
  const svgH = cellH * yVals.length + 40;

  return (
    <div className="overflow-auto w-full">
      <svg width={svgW} height={svgH}>
        {/* X-axis labels */}
        {xVals.map((xv, xi) => (
          <text
            key={xi}
            x={90 + xi * cellW + cellW / 2}
            y={14}
            textAnchor="middle"
            fontSize={9}
            fill="#6b7280"
          >
            {String(xv).slice(0, 8)}
          </text>
        ))}

        {/* Y-axis labels + cells */}
        {yVals.map((yv, yi) => (
          <g key={yi}>
            <text
              x={84}
              y={26 + yi * cellH + cellH / 2}
              textAnchor="end"
              dominantBaseline="middle"
              fontSize={9}
              fill="#6b7280"
            >
              {String(yv).slice(0, 12)}
            </text>

            {xVals.map((xv, xi) => {
              const row = data.find(
                (d) => d[xKey] === xv && d[yKey] === yv
              );
              const val = row ? Number(row[valKey] ?? 0) : 0;
              const opacity = 0.1 + 0.9 * (val / maxVal);

              return (
                <rect
                  key={xi}
                  x={90 + xi * cellW + 1}
                  y={20 + yi * cellH + 1}
                  width={cellW - 2}
                  height={cellH - 2}
                  fill={COLORS[0]}
                  fillOpacity={opacity}
                  rx={3}
                >
                  <title>{`${xv} × ${yv}: ${val.toLocaleString()}`}</title>
                </rect>
              );
            })}
          </g>
        ))}

        {/* Color scale legend */}
        <defs>
          <linearGradient id="heatLegend" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={COLORS[0]} stopOpacity={0.1} />
            <stop offset="100%" stopColor={COLORS[0]} stopOpacity={1} />
          </linearGradient>
        </defs>
        <rect
          x={90}
          y={svgH - 12}
          width={120}
          height={6}
          fill="url(#heatLegend)"
          rx={3}
        />
        <text x={90} y={svgH - 14} fontSize={8} fill="#9ca3af">low</text>
        <text x={210} y={svgH - 14} fontSize={8} fill="#9ca3af" textAnchor="end">
          high
        </text>
      </svg>
    </div>
  );
}