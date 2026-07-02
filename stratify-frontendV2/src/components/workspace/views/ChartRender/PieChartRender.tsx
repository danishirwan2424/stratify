import { useState, useMemo, useRef, useEffect } from "react";
import { Settings2, PieChart } from "lucide-react";

interface PieChartProps {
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

const PIE_COLORS = [
  "#6D28D9",
  "#8B5CF6",
  "#A78BFA",
  "#C4B5FD",
  "#DDD6FE",
  "#EDE9FE",
];

// Below this container width, stack the pie above the legend instead of
// side-by-side — this replaces the old `sm:flex-row` viewport breakpoint,
// which never fired correctly since resizing happens on the widget box,
// not the browser window.
const STACK_THRESHOLD_PX = 380;
const MIN_CIRCLE_SIZE = 88;
const MAX_CIRCLE_SIZE = 176;

export default function PieChartRender({
  datasetRows,
  xAxis,
  yAxis,
  onAxisChange,
}: PieChartProps) {
  const [showDropdown, setShowDropdown] = useState<boolean>(false);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [containerSize, setContainerSize] = useState({ width: 400, height: 300 });

  const containerRef = useRef<HTMLDivElement>(null);

  // Observe the widget's actual rendered box, not the viewport — so the
  // chart reacts live while the user drags the resize handle in
  // DashboardCanvas.tsx.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const { width, height } = entry.contentRect;
      setContainerSize({ width, height });
    });

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const isStacked = containerSize.width < STACK_THRESHOLD_PX;

  // Circle scales with the smaller of available width/height (accounting
  // for legend space when side-by-side), clamped to sane bounds.
  const circleSize = useMemo(() => {
    const available = isStacked
      ? Math.min(containerSize.width - 40, containerSize.height * 0.5)
      : Math.min(containerSize.width * 0.38, containerSize.height - 80);
    return Math.max(MIN_CIRCLE_SIZE, Math.min(MAX_CIRCLE_SIZE, available));
  }, [containerSize, isStacked]);

  const availableColumns = useMemo(
    () => Object.keys(datasetRows?.[0] || {}),
    [datasetRows]
  );

  const processedData = useMemo(() => {
    if (!datasetRows || datasetRows.length === 0) return [];
    const aggregatedMap: Record<string, number> = {};

    datasetRows.forEach((row) => {
      const label = String(row[xAxis] ?? "Unknown");
      const value = Math.max(Number(row[yAxis] ?? 0), 0);
      aggregatedMap[label] = (aggregatedMap[label] || 0) + value;
    });

    return Object.entries(aggregatedMap)
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);
  }, [datasetRows, xAxis, yAxis]);

  const totalSum = useMemo(
    () => processedData.reduce((sum, d) => sum + d.value, 0),
    [processedData]
  );

  const pieGradientStyle = useMemo(() => {
    let accumulatedPercentage = 0;
    const gradientParts = processedData.map((slice, idx) => {
      const percentage = totalSum > 0 ? (slice.value / totalSum) * 100 : 0;
      const start = accumulatedPercentage;
      accumulatedPercentage += percentage;
      const color = PIE_COLORS[idx % PIE_COLORS.length];
      return `${color} ${start}% ${accumulatedPercentage}%`;
    });

    return {
      background: processedData.length > 0
        ? `conic-gradient(${gradientParts.join(", ")})`
        : "#F1F5F9"
    };
  }, [processedData, totalSum]);

  if (!datasetRows || datasetRows.length === 0 || totalSum === 0) {
    return (
      <div ref={containerRef} className="flex flex-col items-center justify-center h-full w-full text-slate-400 gap-2">
        <PieChart size={28} strokeWidth={1.5} />
        <span className="text-sm font-medium">No valid breakdown metrics available.</span>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="flex flex-col h-full w-full relative">
      {/* Configure-axes control panel */}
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
                Wedges · Segment Group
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
                Size · Numeric Volume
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

      {/* Chart visualization space — direction now driven by measured container width */}
      <div
        className={`flex-1 flex items-center justify-center p-5 pt-14 gap-6 min-h-0 w-full ${
          isStacked ? "flex-col" : "flex-row"
        }`}
      >
        <div
          className="relative shrink-0 rounded-full shadow-inner border border-slate-100 transition-[width,height] duration-200"
          style={{ width: circleSize, height: circleSize, ...pieGradientStyle }}
        >
          <div className="absolute inset-[18%] bg-white rounded-full flex flex-col items-center justify-center shadow-xs">
            {hoveredIdx !== null ? (
              <>
                <span className="text-[10px] font-bold tracking-wider text-slate-400 uppercase truncate max-w-[80px]">
                  {processedData[hoveredIdx].label}
                </span>
                <span className="text-sm font-black text-slate-800 font-mono leading-none mt-0.5">
                  {((processedData[hoveredIdx].value / totalSum) * 100).toFixed(0)}%
                </span>
              </>
            ) : (
              <>
                <span className="text-[9px] font-bold tracking-wider text-slate-400 uppercase">Total</span>
                <span className="text-xs font-bold text-slate-700 font-mono mt-0.5">{formatValue(totalSum)}</span>
              </>
            )}
          </div>
        </div>

        <div className="flex-1 flex flex-col gap-1.5 w-full min-w-0 overflow-y-auto max-h-[160px] pr-1">
          {processedData.map((slice, idx) => {
            const pct = totalSum > 0 ? ((slice.value / totalSum) * 100).toFixed(1) : "0";
            const isHovered = hoveredIdx === idx;
            const displayLabel = slice.label.length > 16 ? `${slice.label.slice(0, 14)}...` : slice.label;

            return (
              <div
                key={slice.label}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className={`flex items-center justify-between p-1.5 rounded-lg border transition-all cursor-pointer ${
                  isHovered ? "bg-slate-50 border-slate-200" : "bg-transparent border-transparent"
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div
                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                  />
                  <span title={slice.label} className="text-xs font-medium text-slate-600 truncate">
                    {displayLabel}
                  </span>
                </div>
                <div className="flex items-center gap-2 font-mono text-xs text-slate-400 shrink-0 pl-2">
                  <span className="text-slate-500 font-medium">{formatValue(slice.value)}</span>
                  <span className="text-[10px] font-bold text-slate-300">({pct}%)</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}