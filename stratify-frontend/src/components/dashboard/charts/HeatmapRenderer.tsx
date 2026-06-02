import { useState, useEffect, useRef } from "react";
import { COLORS, EmptyState } from "../charts/ChartShared";
import type { ChartProps } from "./ChartShared";

export default function HeatmapRenderer({ chart, data }: ChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState({ width: 400, height: 260 });

  const xKey = chart.x ?? "";
  const yKey = chart.y ?? "";
  const valKey = chart.value ?? chart.z ?? "";

  // Track parent resize frames dynamically
  useEffect(() => {
    if (!containerRef.current) return;

    const observer = new ResizeObserver((entries) => {
      if (!entries || entries.length === 0) return;
      const { width, height } = entries[0].contentRect;
      // Provide fallback bounds to prevent empty collapses
      setDimensions({
        width: Math.max(200, width),
        height: Math.max(150, height),
      });
    });

    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  if (!xKey || !yKey || !valKey) {
    return <EmptyState message="Heatmap requires x, y, and value fields" />;
  }

  const xVals = Array.from(new Set(data.map((d) => d[xKey])));
  const yVals = Array.from(new Set(data.map((d) => d[yKey])));
  const allNums = data.map((d) => Number(d[valKey] ?? 0));
  const maxVal = Math.max(...allNums) || 1;

  // Axis and margins configurations
  const leftPadding = 90;
  const rightPadding = 20;
  const topPadding = 25;
  const bottomPadding = 35;

  // Calculate flexible bounds from active viewport size
  const availableGridW = dimensions.width - leftPadding - rightPadding;
  const availableGridH = dimensions.height - topPadding - bottomPadding;

  const cellW = Math.max(16, availableGridW / (xVals.length || 1));
  const cellH = Math.max(14, availableGridH / (yVals.length || 1));

  // Outer viewport updates dynamically alongside internal cells
  const svgW = leftPadding + cellW * xVals.length + rightPadding;
  const svgH = topPadding + cellH * yVals.length + bottomPadding;

  return (
    <div ref={containerRef} className="w-full h-full overflow-auto">
      <svg width={svgW} height={svgH} style={{ display: "block" }}>
        {/* X-axis labels */}
        {xVals.map((xv, xi) => (
          <text
            key={xi}
            x={leftPadding + xi * cellW + cellW / 2}
            y={16}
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
              x={leftPadding - 8}
              y={topPadding + yi * cellH + cellH / 2}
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
                  x={leftPadding + xi * cellW + 1}
                  y={topPadding + yi * cellH + 1}
                  width={Math.max(1, cellW - 2)}
                  height={Math.max(1, cellH - 2)}
                  fill={COLORS[0]}
                  fillOpacity={opacity}
                  rx={Math.min(3, cellW / 4)}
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
        <g transform={`translate(${leftPadding}, ${svgH - 20})`}>
          <rect
            x={0}
            y={0}
            width={Math.min(120, availableGridW)}
            height={6}
            fill="url(#heatLegend)"
            rx={3}
          />
          <text x={0} y={-4} fontSize={8} fill="#9ca3af">low</text>
          <text x={Math.min(120, availableGridW)} y={-4} fontSize={8} fill="#9ca3af" textAnchor="end">
            high
          </text>
        </g>
      </svg>
    </div>
  );
}