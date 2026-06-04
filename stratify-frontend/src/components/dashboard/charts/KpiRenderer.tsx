// 📁 Open charts/KpiRenderer.tsx
import type { ChartProps } from "../types/dashboard.types";
import { getFlexibleKey, safeParseNumber } from "../../../utils/excelReader";
import { analyzeExcelData } from "../../../utils/kpiBrainEngine"; // 💡 Import your engine file!

interface KpiConfig {
  y?: string;
  target?: number;
}

export default function KpiRenderer({ chart, data }: ChartProps) {
  const config = chart as KpiConfig;
  
  let rawY = config.y ?? "";
  if (!rawY && data && data.length > 0) {
    const sampleRow = data[0];
    const firstNumericKey = Object.keys(sampleRow).find((key) => {
      const val = sampleRow[key];
      return val !== null && val !== "" && !isNaN(Number(String(val).replace(/[$,%\s]/g, "")));
    });
    rawY = firstNumericKey || Object.keys(sampleRow)[1] || "";
  }

  const verifiedKey = data.length > 0 ? getFlexibleKey(data[0], rawY) : rawY;
  const labelText = verifiedKey || rawY;

  if (!data || data.length === 0 || !verifiedKey) {
    return (
      <div className="flex items-center justify-center h-full text-xs text-gray-400 p-4 text-center">
        No spreadsheet data detected. Please check your Excel file upload.
      </div>
    );
  }

  // Calculate standard card displays
  const totalSum = data.reduce((acc, row) => acc + safeParseNumber(row[verifiedKey]), 0);
  const averageValue = totalSum / data.length;
  const latestValue = safeParseNumber(data[data.length - 1]?.[verifiedKey]);

  // 💡 EXECUTE THE BRAIN ENGINE LOGIC HERE
  const insights = analyzeExcelData(data, verifiedKey, config.target);

  const formatNumber = (num: number) => {
    if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
    if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
    return num.toLocaleString(undefined, { maximumFractionDigits: 1 });
  };

  return (
    <div className="flex flex-col justify-between h-full w-full p-1 select-none font-sans">
      
      {/* HEADER LABEL */}
      <div className="border-b border-gray-100/80 pb-2 mb-1.5">
        <span className="text-[10px] font-bold tracking-wider text-indigo-500 uppercase block truncate" title={labelText}>
          Analytical Dashboard Summary • {labelText}
        </span>
      </div>

      {/* HORIZONTAL METRIC CARDS */}
<div className="grid grid-cols-3 gap-2.5 h-full text-center">
  {/* Total Sum - Indigo */}
  <div className="flex flex-col justify-center p-3 rounded-xl bg-indigo-100 border border-indigo-200/80 shadow-sm">
    <span className="text-[10px] font-bold tracking-wide text-indigo-600/80 uppercase mb-0.5">Total Sum</span>
    <div className="text-xl font-extrabold tracking-tight text-indigo-950">{formatNumber(totalSum)}</div>
  </div>

  {/* Average - Emerald */}
  <div className="flex flex-col justify-center p-3 rounded-xl bg-emerald-100 border border-emerald-200/80 shadow-sm">
    <span className="text-[10px] font-bold tracking-wide text-emerald-700/80 uppercase mb-0.5">Average</span>
    <div className="text-xl font-extrabold tracking-tight text-emerald-950">{formatNumber(averageValue)}</div>
  </div>

  {/* Latest - Amber */}
  <div className="flex flex-col justify-center p-3 rounded-xl bg-amber-100 border border-amber-200/80 shadow-sm">
    <span className="text-[10px] font-bold tracking-wide text-amber-700/80 uppercase mb-0.5">Latest</span>
    <div className="text-xl font-extrabold tracking-tight text-amber-950">{formatNumber(latestValue)}</div>
  </div>
</div>

      {/* BRAIN CONTAINER TEXT FEEDBACK */}
      <div className="my-2 p-2.5 rounded-xl bg-slate-50/90 border border-slate-100 text-[11px] text-slate-700 space-y-1.5">
        <div>
          <strong className="text-indigo-600 font-semibold uppercase tracking-wider text-[9px] block">🔮 Prediction</strong>
          <p className="text-slate-600 leading-normal italic">{insights.prediction}</p>
        </div>
        <div className="border-t border-slate-200/50 pt-1.5">
          <strong className="text-emerald-600 font-semibold uppercase tracking-wider text-[9px] block">🧠 Assessment</strong>
          <p className="text-slate-600 leading-normal italic">{insights.assessment}</p>
        </div>
        <div className="border-t border-slate-200/50 pt-1.5">
          <strong className="text-amber-600 font-semibold uppercase tracking-wider text-[9px] block">💡 Recommendations</strong>
          <p className="text-slate-600 leading-normal italic">{insights.recommendation}</p>
        </div>
      </div>

      {/* FOOTER */}
      <div className="mt-1 pt-2 border-t border-gray-50 flex items-center justify-between text-[10px] text-gray-400">
        <span>Rows analyzed: <strong className="font-semibold text-gray-600">{data.length}</strong></span>
        {config.target && (
          <span className={`font-semibold px-1.5 py-0.5 rounded ${totalSum >= config.target ? "bg-emerald-50 text-emerald-600" : "bg-rose-50 text-rose-600"}`}>
            Goal Target: {formatNumber(config.target)}
          </span>
        )}
      </div>

    </div>
  );
}