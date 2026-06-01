import { useMemo } from "react";
import type { DashboardDataRow } from "./types/dashboard.types";

type Props = {
  data: DashboardDataRow[];
  maxRows?: number;
};

function formatHeaderLabel(key: string): string {
  return key
    .replace(/[-_]/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

/**
 * Detects if a value is primarily numeric or financial
 */
function isNumericValue(value: unknown): boolean {
  if (typeof value === "number") return true;
  if (typeof value === "string") {
    // True if it looks like a formatted currency, integer, percentage, or float
    return /^\s*-?\$?\d+([.,]\d+)?%?\s*$/.test(value);
  }
  return false;
}

export default function DataTable({ data, maxRows = 100 }: Props) {
  if (!data || data.length === 0) {
    return (
      <div className="flex items-center justify-center h-40 text-gray-400 text-sm border border-gray-200 rounded-lg bg-gray-50">
        No data available
      </div>
    );
  }

  const columns = useMemo(() => {
    const sampleSize = Math.min(data.length, 5);
    const keySet = new Set<string>();
    for (let i = 0; i < sampleSize; i++) {
      Object.keys(data[i] || {}).forEach((key) => keySet.add(key));
    }
    return Array.from(keySet);
  }, [data]);

  // Determine which columns look numeric based on the first few entries
  const numericColumns = useMemo(() => {
    const sampleSize = Math.min(data.length, 5);
    const analysis: Record<string, boolean> = {};

    columns.forEach((col) => {
      let numericHits = 0;
      let validRows = 0;

      for (let i = 0; i < sampleSize; i++) {
        const val = data[i]?.[col];
        if (val !== undefined && val !== null && val !== "") {
          validRows++;
          if (isNumericValue(val)) numericHits++;
        }
      }
      // If the majority of rows are numeric, classify the column as numeric
      analysis[col] = validRows > 0 && numericHits / validRows >= 0.75;
    });

    return analysis;
  }, [data, columns]);

  const visibleRows = useMemo(() => data.slice(0, maxRows), [data, maxRows]);

  return (
    <div className="overflow-auto border border-gray-200 bg-white max-h-full shadow-sm">
      <table className="min-w-full table-auto border-collapse text-xs text-gray-700">
        <thead className="bg-gray-50 sticky top-0 border-b border-gray-200 backdrop-blur-sm bg-opacity-90 z-10">
          <tr>
            {columns.map((col) => {
              const isNum = numericColumns[col];
              return (
                <th
                  key={col}
                  className={`px-4 py-2.5 font-semibold text-gray-600 tracking-wider whitespace-nowrap border-r border-gray-200 last:border-r-0 ${
                    isNum ? "text-right" : "text-left"
                  }`}
                >
                  {formatHeaderLabel(col)}
                </th>
              );
            })}
          </tr>
        </thead>

        <tbody className="divide-y divide-gray-100">
          {visibleRows.map((row, rowIndex) => (
            <tr 
              key={rowIndex} 
              className="hover:bg-gray-50/80 transition-colors duration-700 ease-in-out"
            >
              {columns.map((col) => {
                const val = row[col];
                const isNum = numericColumns[col];
                
                // Render content conditional on data type
                let content: React.ReactNode = String(val);
                let customClass = isNum ? "font-mono text-right" : "text-left";

                if (val === null || val === undefined || val === "") {
                  content = <span className="text-gray-300 font-sans">—</span>;
                } else if (typeof val === "boolean") {
                  content = val ? "True" : "False";
                } else if (typeof val === "object") {
                  content = "[Object]";
                  customClass = "text-gray-400 italic";
                }

                return (
                  <td 
                    key={col} 
                    className={`px-4 py-2 max-w-xs truncate border-r border-gray-100 last:border-r-0 text-gray-600 align-middle ${customClass}`}
                  >
                    {content}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      {data.length > maxRows && (
        <div className="text-[11px] text-gray-400 font-medium p-2 border-t border-gray-100 bg-gray-50/50">
          Showing first {maxRows} rows of {data.length} total records
        </div>
      )}
    </div>
  );
}