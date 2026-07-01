interface BarChartProps {
  datasetRows: Record<string, any>[];
  xAxis: string;
  yAxis: string;
}

export default function BarChartRender({ datasetRows, xAxis, yAxis }: BarChartProps) {
  if (!datasetRows || datasetRows.length === 0) {
    return (
      <div className="flex items-center justify-center h-full w-full text-gray-400 text-sm">
        No rows available to chart.
      </div>
    );
  }

  // 🛠️ FIX: AGGREGATE / SUM DATA BY X-AXIS LABELS
  // This collapses 1,025 rows into distinct group columns (e.g., aggregating by Sex or Chest Pain Type)
  const aggregatedMap: Record<string, number> = {};
  
  datasetRows.forEach((row) => {
    const label = String(row[xAxis] ?? "Unknown");
    const value = Number(row[yAxis] ?? 0);
    aggregatedMap[label] = (aggregatedMap[label] || 0) + value;
  });

  // Convert map back to an array structure for easy mapping
  let processedData = Object.entries(aggregatedMap).map(([label, value]) => ({
    [xAxis]: label,
    [yAxis]: value,
  }));

  // Fallback: If aggregation yields too many unique elements (like parsing direct unique continuous ages),
  // limit the dataset array view bounds to the Top 15 rows to protect flexbox limits.
  if (processedData.length > 15) {
    processedData = processedData.slice(0, 15);
  }

  // Compute maximum bounds dynamically from the processed subsets
  const values = processedData.map(row => Number(row[yAxis] || 0));
  const maxValue = Math.max(...values, 1);

  return (
    <div className="flex-1 p-5 bg-white flex items-end gap-4 justify-around min-h-0 w-full h-full border-t border-slate-100">
      {processedData.map((row, idx) => {
        const rawLabel = String(row[xAxis] || "Unknown");
        const rawValue = Number(row[yAxis] || 0);
        const computedPercentageHeight = (rawValue / maxValue) * 100;

        // Clean descriptive shorthand display strings if values are long
        const displayLabel = rawLabel.length > 12 ? `${rawLabel.slice(0, 10)}...` : rawLabel;

        return (
          <div key={idx} className="flex-1 flex flex-col items-center h-full justify-end group/bar relative min-w-[20px] max-w-[80px]">
            {/* The Visual Bar */}
            <div 
              className="w-full bg-gradient-to-t from-violet-500/85 to-violet-600 rounded-t-md relative min-h-[4px] transition-all group-hover/bar:brightness-[1.03] shadow-sm cursor-pointer"
              style={{ height: `${Math.max(computedPercentageHeight, 2)}%` }}
            >
              {/* Tooltip on Hover */}
              <div className="absolute -top-8 left-1/2 -translate-x-1/2 bg-slate-900 text-white font-mono text-[10px] px-2 py-1 rounded shadow-md opacity-0 group-hover/bar:opacity-100 transition duration-150 whitespace-nowrap z-50 pointer-events-none">
                {rawLabel}: <span className="text-violet-300 font-bold">{rawValue.toLocaleString()}</span>
              </div>
            </div>
            
            {/* X Axis Column Text Title Anchor Label */}
            <span 
              title={rawLabel}
              className="mt-2 text-[10px] font-medium text-slate-500 text-center truncate w-full block select-none"
            >
              {displayLabel}
            </span>
          </div>
        );
      })}
    </div>
  );
}