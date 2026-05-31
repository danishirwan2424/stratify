import { useMemo } from "react";
import type { DashboardDataRow } from "./types/dashboard.types";

type Props = {
  data: DashboardDataRow[];
  maxRows?: number;
};

/**
 * Helper to turn database keys into clean, readable headers
 * e.g., "user_id" or "createdAt" -> "User Id" or "Created At"
 */
function formatHeaderLabel(key: string): string {
  return key
    .replace(/[-_]/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

/**
 * Helper to safely render mixed data types (objects, booleans, primitives)
 */
function renderCellValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "boolean") return value ? "True" : "False";
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return "[Object]";
    }
  }
  return String(value);
}

export default function DataTable({ data, maxRows = 100 }: Props) {
  // 1. Handle empty states early
  if (!data || data.length === 0) {
    return (
      <div className="flex items-center justify-center h-40 text-gray-400 text-sm border rounded-lg bg-gray-50">
        No data available
      </div>
    );
  }

  // 2. Memoize columns and extract a unique, comprehensive list of keys from the sample dataset
  const columns = useMemo(() => {
    // Inspect up to the first 5 rows to make sure we don't miss keys if row[0] is sparse
    const sampleSize = Math.min(data.length, 5);
    const keySet = new Set<string>();
    
    for (let i = 0; i < sampleSize; i++) {
      Object.keys(data[i] || {}).forEach((key) => keySet.add(key));
    }
    
    return Array.from(keySet);
  }, [data]);

  // 3. Limit rows safely based on props
  const visibleRows = useMemo(() => data.slice(0, maxRows), [data, maxRows]);

  return (
    <div className="overflow-auto border border-gray-200 rounded-xl shadow-sm bg-white max-h-full">
      <table className="min-w-full table-auto border-collapse text-sm text-gray-700">
        <thead className="bg-gray-50 sticky top-0 border-b border-gray-200 backdrop-blur-sm bg-opacity-75 z-10">
          <tr>
            {columns.map((col) => (
              <th
                key={col}
                className="px-4 py-3 text-left font-semibold text-gray-600 tracking-wider whitespace-nowrap"
              >
                {formatHeaderLabel(col)}
              </th>
            ))}
          </tr>
        </thead>

        <tbody className="divide-y divide-gray-100">
          {visibleRows.map((row, rowIndex) => (
            <tr 
              key={rowIndex} 
              className="hover:bg-indigo-50/30 transition-colors duration-150 ease-in-out"
            >
              {columns.map((col) => (
                <td key={col} className="px-4 py-2.5 max-w-xs truncate text-gray-600">
                  {renderCellValue(row[col])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      {data.length > maxRows && (
        <div className="text-xs text-gray-400 font-medium p-3 border-t border-gray-100 bg-gray-50/50">
          Showing first {maxRows} rows of {data.length} total records
        </div>
      )}
    </div>
  );
}