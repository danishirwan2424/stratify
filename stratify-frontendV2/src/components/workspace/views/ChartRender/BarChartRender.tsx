import { useState, useMemo } from "react";
import { Settings2, BarChart3 } from "lucide-react";

interface BarChartProps {
  datasetRows: Record<string, any>[];
  xAxis: string;
  yAxis: string;
  onAxisChange: (axis: "x" | "y", value: string) => void;
}

function formatValue(n: number): string {
  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(n);
}

export default function BarChartRender({
  datasetRows,
  xAxis,
  yAxis,
  onAxisChange,
}: BarChartProps) {
  const [showDropdown, setShowDropdown] = useState<boolean>(false);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const availableColumns = useMemo(
    () => Object.keys(datasetRows?.[0] || {}),
    [datasetRows]
  );

  const processedData = useMemo(() => {
    if (!datasetRows || datasetRows.length === 0) return [];
    const aggregatedMap: Record<string, number> = {};
    datasetRows.forEach((row) => {
      const label = String(row[xAxis] ?? "Unknown");
      const value = Number(row[yAxis] ?? 0);
      aggregatedMap[label] = (aggregatedMap[label] || 0) + value;
    });
    return Object.entries(aggregatedMap)
      .map(([label, value]) => ({ label, value }))
      .slice(0, 15);
  }, [datasetRows, xAxis, yAxis]);

  const maxValue = useMemo(
    () => Math.max(...processedData.map((d) => d.value), 1),
    [processedData]
  );

  const gridLines = useMemo(() => {
    const steps = 4;
    return Array.from({ length: steps + 1 }, (_, i) => (maxValue / steps) * i).reverse();
  }, [maxValue]);

  if (!datasetRows || datasetRows.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full w-full text-slate-400 gap-2">
        <BarChart3 size={28} strokeWidth={1.5} />
        <span className="text-sm font-medium">No rows available to chart.</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full w-full relative">
      {/* Configure-axes control */}
      <div className="absolute top-3 right-3 z-20">
        <button
          onClick={() => setShowDropdown((v) => !v)}
          className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 hover:text-slate-700 transition shadow-xs flex items-center gap-1.5 text-xs font-medium"
        >
          <Settings2 size={14} />
          <span>Configure</span>
        </button>

        {showDropdown && (
          <div className="absolute right-0 mt-1.5 w-56 bg-white rounded-xl border border-slate-200 shadow-lg p-3 flex flex-col gap-3 text-left z-30">
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-bold text-slate-400 tracking-wider uppercase">
                X Axis · Category
              </label>
              <select
                value={xAxis}
                onChange={(e) => onAxisChange("x", e.target.value)}
                className="w-full text-xs rounded-lg border border-slate-200 bg-slate-50 p-2 text-slate-700 focus:outline-none focus:border-violet-500 focus:bg-white cursor-pointer"
              >
                {availableColumns.map((col) => (
                  <option key={col} value={col}>{col}</option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-bold text-slate-400 tracking-wider uppercase">
                Y Axis · Value
              </label>
              <select
                value={yAxis}
                onChange={(e) => onAxisChange("y", e.target.value)}
                className="w-full text-xs rounded-lg border border-slate-200 bg-slate-50 p-2 text-slate-700 focus:outline-none focus:border-violet-500 focus:bg-white cursor-pointer"
              >
                {availableColumns.map((col) => (
                  <option key={col} value={col}>{col}</option>
                ))}
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Chart area */}
      <div className="flex-1 flex min-h-0 px-5 py-4 pt-12 gap-3">
        <div className="flex flex-col justify-between text-right shrink-0 py-1">
          {gridLines.map((v, i) => (
            <span key={i} className="text-[10px] font-mono text-slate-400 leading-none">
              {formatValue(v)}
            </span>
          ))}
        </div>

        <div className="relative flex-1 flex items-end gap-3 justify-around min-w-0">
          <div className="absolute inset-0 flex flex-col justify-between pointer-events-none">
            {gridLines.map((_, i) => (
              <div key={i} className="border-t border-slate-100 w-full" />
            ))}
          </div>

          {processedData.map((row, idx) => {
            const heightPct = (row.value / maxValue) * 100;
            const displayLabel = row.label.length > 12 ? `${row.label.slice(0, 10)}…` : row.label;
            const isHovered = hoveredIdx === idx;

            return (
              <div
                key={row.label}
                className="relative flex-1 flex flex-col items-center h-full justify-end min-w-[20px] max-w-[80px]"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
              >
                {isHovered && (
                  <div className="absolute -top-9 left-1/2 -translate-x-1/2 bg-slate-900 text-white text-[10px] font-mono px-2.5 py-1.5 rounded-md shadow-lg whitespace-nowrap z-20 pointer-events-none">
                    {row.label}: <span className="text-violet-300 font-semibold">{row.value.toLocaleString()}</span>
                  </div>
                )}

                <div
                  className="w-full rounded-t-md relative min-h-[3px] transition-[height] duration-300 ease-out cursor-pointer"
                  style={{
                    height: `${Math.max(heightPct, 2)}%`,
                    background: isHovered
                      ? "linear-gradient(to top, #7C3AED, #8B5CF6)"
                      : "linear-gradient(to top, #8B5CF6, #A78BFA)",
                    boxShadow: isHovered ? "0 4px 12px rgba(124, 58, 237, 0.25)" : "none",
                  }}
                />

                <span
                  title={row.label}
                  className="mt-2 text-[10px] font-medium text-slate-500 text-center truncate w-full block select-none"
                >
                  {displayLabel}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}