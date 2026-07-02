import { useState, useMemo } from "react";
import { Settings2, LineChart } from "lucide-react";

interface LineChartProps {
  datasetRows: Record<string, any>[];
  xAxis: string; // Ordered coordinate intervals (e.g., Dates, Years, Months)
  yAxis: string; // Numeric performance metrics
  onAxisChange: (axis: "x" | "y", value: string) => void;
}

function formatValue(n: number): string {
  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(n);
}

export default function LineChartRender({
  datasetRows,
  xAxis,
  yAxis,
  onAxisChange,
}: LineChartProps) {
  const [showDropdown, setShowDropdown] = useState<boolean>(false);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  // 📋 Discover available columns from data schema bounds
  const availableColumns = useMemo(
    () => Object.keys(datasetRows?.[0] || {}),
    [datasetRows]
  );

  // 🛠️ Aggregate values by labels and sort sequentially by X axis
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
      .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }))
      .slice(0, 15); // Safeguard viewport density limits
  }, [datasetRows, xAxis, yAxis]);

  // Determine peak bounds to scale the graph heights accurately
  const maxValue = useMemo(
    () => Math.max(...processedData.map((d) => d.value), 1),
    [processedData]
  );

  // Generate structural grid support lines
  const gridLines = useMemo(() => {
    const steps = 4;
    return Array.from({ length: steps + 1 }, (_, i) => (maxValue / steps) * (steps - i));
  }, [maxValue]);

  // 📐 Calculate SVG Point Coordinates & Line Path on the fly
  const svgLinePath = useMemo(() => {
    if (processedData.length < 2) return "";
    const widthPerSegment = 100 / (processedData.length - 1);
    
    return processedData
      .map((d, idx) => {
        const xPct = idx * widthPerSegment;
        // Invert Y percentage because SVG coordinates originate from the absolute top
        const yPct = 100 - (d.value / maxValue) * 100;
        return `${idx === 0 ? "M" : "L"} ${xPct} ${yPct}`;
      })
      .join(" ");
  }, [processedData, maxValue]);

  if (!datasetRows || datasetRows.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full w-full text-slate-400 gap-2">
        <LineChart size={28} strokeWidth={1.5} />
        <span className="text-sm font-medium">No sequential trend metrics available.</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full w-full relative group">
      {/* Configure drop-down settings menu switch panel */}
      <div className="absolute top-3 right-3 z-30">
        <button
          onClick={() => setShowDropdown((v) => !v)}
          className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 hover:text-slate-700 transition shadow-xs flex items-center gap-1.5 text-xs font-medium"
        >
          <Settings2 size={14} />
          <span>Configure</span>
        </button>

        {showDropdown && (
          <div className="absolute right-0 mt-1.5 w-56 bg-white rounded-xl border border-slate-200 shadow-lg p-3 flex flex-col gap-3 text-left">
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-bold text-slate-400 tracking-wider uppercase">
                X Axis · Sequence Timeline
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
                Y Axis · Value Metric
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

      {/* Visual Chart Canvas Grid Wrapper */}
      <div className="flex-1 p-5 pt-14 flex bg-white min-h-0 w-full relative">
        
        {/* Left Metric Axis Reference Scales */}
        <div className="flex flex-col justify-between h-[calc(100%-24px)] text-[9px] font-mono text-slate-400 select-none pr-3 border-r border-slate-100 min-w-[36px] text-right">
          {gridLines.map((val, idx) => (
            <span key={idx}>{formatValue(val)}</span>
          ))}
        </div>

        {/* Dynamic Graphic Line & Plot Points Surface Area */}
        <div className="flex-1 h-full relative ml-2">
          
          {/* Static Background Guide Grid Overlay */}
          <div className="absolute inset-0 flex flex-col justify-between h-[calc(100%-24px)] pointer-events-none">
            {gridLines.map((_, idx) => (
              <div key={idx} className="w-full border-b border-slate-50 first:border-transparent" />
            ))}
          </div>

          {/* SVG Vector Path Render Layer */}
          <div className="absolute inset-0 h-[calc(100%-24px)] w-full">
            <svg className="w-full h-full overflow-visible" preserveAspectRatio="none">
              {processedData.length >= 2 && (
                <path
                  d={svgLinePath}
                  fill="none"
                  stroke="url(#lineGradient)"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="drop-shadow-[0_2px_4px_rgba(139,92,246,0.15)]"
                />
              )}
              <defs>
                <linearGradient id="lineGradient" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#8B5CF6" />
                  <stop offset="100%" stopColor="#A78BFA" />
                </linearGradient>
              </defs>
            </svg>
          </div>

          {/* Core Interactive Coordinate Nodes overlay */}
          <div className="absolute inset-0 flex items-end justify-between w-full h-full">
            {processedData.map((row, idx) => {
              const heightPct = (row.value / maxValue) * 100;
              const isHovered = hoveredIdx === idx;
              const displayLabel = row.label.length > 12 ? `${row.label.slice(0, 10)}...` : row.label;

              return (
                <div
                  key={row.label}
                  className="relative flex-1 flex flex-col items-center h-full justify-end group/node"
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                >
                  {/* Floating Metric Tooltip Node */}
                  {isHovered && (
                    <div className="absolute bottom-[calc(heightPct+32px)] left-1/2 -translate-x-1/2 bg-slate-900 text-white text-[10px] font-mono px-2.5 py-1.5 rounded-md shadow-lg whitespace-nowrap z-20 pointer-events-none" style={{ bottom: `calc(${heightPct}% + 32px)` }}>
                      {row.label}: <span className="text-violet-300 font-semibold">{row.value.toLocaleString()}</span>
                    </div>
                  )}

                  {/* Circle Vertex Anchor Indicator Point */}
                  <div
                    className="absolute w-3 h-3 rounded-full bg-white border-2 transition-all duration-200 cursor-pointer z-10 shadow-xs"
                    style={{
                      bottom: `calc(${heightPct}% + 18px)`, // Offset timeline labels bounds spacing
                      borderColor: isHovered ? "#7C3AED" : "#8B5CF6",
                      transform: isHovered ? "scale(1.25)" : "scale(1)",
                      boxShadow: isHovered ? "0 0 0 4px rgba(139, 92, 246, 0.15)" : "none",
                    }}
                  />

                  {/* Horizontal Boundary Timeline Labels */}
                  <span
                    title={row.label}
                    className="mt-auto h-5 text-[10px] font-medium text-slate-400 text-center truncate w-full block select-none border-t border-slate-100 pt-1"
                  >
                    {displayLabel}
                  </span>
                </div>
              );
            })}
          </div>

        </div>

      </div>
    </div>
  );
}