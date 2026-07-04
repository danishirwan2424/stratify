import { useState, useMemo, useRef, useEffect } from "react";
import { PieChart } from "lucide-react";

interface PieChartProps {
  datasetRows: Record<string, any>[];
  xAxis: string;
  yAxis: string;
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

// Circle fills whatever space the widget box has, minus a little breathing
// room, and simply keeps growing as the user drags the resize handle in
// DashboardCanvas.tsx. Only a floor is enforced so it never collapses to
// something unreadable in a tiny widget.
const CONTAINER_PADDING_PX = 32;
const MIN_CIRCLE_SIZE = 88;

export default function PieChartRender({
  datasetRows,
  xAxis,
  yAxis,
}: PieChartProps) {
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

  // Circle scales with the smaller of available width/height so it always
  // fits and stays a true circle, growing as the widget is resized.
  const circleSize = useMemo(() => {
    const available = Math.min(containerSize.width, containerSize.height) - CONTAINER_PADDING_PX;
    return Math.max(MIN_CIRCLE_SIZE, available);
  }, [containerSize]);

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

  // Since the legend is gone, hover detection happens directly on the pie:
  // work out the angle from the circle's center to the cursor (matching
  // conic-gradient's convention of 0deg = top, clockwise), then find which
  // slice's cumulative range that angle falls into.
  const handlePieMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (totalSum <= 0 || processedData.length === 0) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const dx = e.clientX - centerX;
    const dy = e.clientY - centerY;

    let angleDeg = (Math.atan2(dx, -dy) * 180) / Math.PI;
    if (angleDeg < 0) angleDeg += 360;

    let cumulative = 0;
    for (let i = 0; i < processedData.length; i++) {
      const sliceAngle = (processedData[i].value / totalSum) * 360;
      cumulative += sliceAngle;
      if (angleDeg <= cumulative) {
        setHoveredIdx(i);
        return;
      }
    }
    setHoveredIdx(processedData.length - 1);
  };

  if (!datasetRows || datasetRows.length === 0 || totalSum === 0) {
    return (
      <div ref={containerRef} className="flex flex-col items-center justify-center h-full w-full text-slate-400 gap-2">
        <PieChart size={28} strokeWidth={1.5} />
        <span className="text-sm font-medium">No valid breakdown metrics available.</span>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="flex h-full w-full items-center justify-center p-4">
      <div
        onMouseMove={handlePieMouseMove}
        onMouseLeave={() => setHoveredIdx(null)}
        className="relative shrink-0 rounded-full shadow-inner border border-slate-100 transition-[width,height] duration-200 cursor-pointer"
        style={{ width: circleSize, height: circleSize, ...pieGradientStyle }}
      >
        <div className="absolute inset-[18%] bg-white rounded-full flex flex-col items-center justify-center shadow-xs pointer-events-none">
          {hoveredIdx !== null ? (
            <>
              <span className="text-[16px] font-bold tracking-wider text-slate-400 uppercase truncate max-w-[80%] px-1">
                {processedData[hoveredIdx].label}
              </span>
              <span className="text-[28px] font-black text-slate-800 font-mono leading-none mt-0.5">
                {((processedData[hoveredIdx].value / totalSum) * 100).toFixed(0)}%
              </span>
              <span className="text-[24px] font-medium text-slate-400 font-mono mt-0.5">
                {formatValue(processedData[hoveredIdx].value)}
              </span>
            </>
          ) : (
            <>
              <span className="text-[20px] font-bold tracking-wider text-slate-400 uppercase">Total</span>
              <span className="text-[28px] font-bold text-slate-700 font-mono mt-0.5">{formatValue(totalSum)}</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
