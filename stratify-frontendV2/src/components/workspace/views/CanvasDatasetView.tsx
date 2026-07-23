import { memo } from "react";

interface CanvasDatasetViewProps {
  availableColumns: string[];
  datasetRows: Record<string, any>[];
  loading?: boolean;
}

function isNumericValue(value: any): boolean {
  return typeof value === "number" || (typeof value === "string" && value.trim() !== "" && !isNaN(Number(value)));
}

function formatCell(value: any): string {
  if (value === null || value === undefined || value === "") return "—";
  return String(value);
}

// ---------- Loading state ----------

function DatasetLoadingState() {
  return (
    <div className="flex-1 w-full h-full flex items-center justify-center bg-white">
      <div className="flex flex-col items-center gap-2">
        <div className="w-8 h-8 border-4 border-violet-600 border-t-transparent rounded-full animate-spin" />
        <span className="text-xs font-semibold text-slate-500 font-mono">
          Loading dataset...
        </span>
      </div>
    </div>
  );
}

// ---------- Empty state ----------

function DatasetEmptyState() {
  return (
    <div className="flex flex-col items-center justify-center h-64 border border-dashed border-slate-200 rounded-xl m-6">
      <p className="text-xs text-slate-400 font-mono">No data rows available</p>
    </div>
  );
}

// ---------- Table header ----------

interface DatasetTableHeaderProps {
  columns: string[];
}

function DatasetTableHeader({ columns }: DatasetTableHeaderProps) {
  return (
    <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600 sticky top-0 z-10">
      <tr>
        {columns.map((col) => (
          <th key={col} className="px-4 py-3 font-mono text-left whitespace-nowrap">
            {col}
          </th>
        ))}
      </tr>
    </thead>
  );
}

// ---------- Table row ----------

interface DatasetTableRowProps {
  row: Record<string, any>;
  columns: string[];
}

const DatasetTableRow = memo(function DatasetTableRow({ row, columns }: DatasetTableRowProps) {
  return (
    <tr className="hover:bg-slate-50/80 transition">
      {columns.map((col) => {
        const raw = row[col];
        const numeric = isNumericValue(raw);
        return (
          <td
            key={col}
            className={`px-4 py-2.5 max-w-xs break-words ${
              numeric ? "text-right font-mono tabular-nums text-slate-700" : "text-slate-700"
            } ${raw === null || raw === undefined || raw === "" ? "text-slate-300" : ""}`}
          >
            {formatCell(raw)}
          </td>
        );
      })}
    </tr>
  );
});

// ---------- Table body wrapper ----------

interface DatasetTableProps {
  columns: string[];
  rows: Record<string, any>[];
}

function DatasetTable({ columns, rows }: DatasetTableProps) {
  return (
    <div className="flex-1 min-h-0 border border-slate-200 rounded-xl overflow-hidden shadow-sm flex flex-col">
      {/* flex-1 + overflow-auto lets this div scroll internally without getting cut off at the bottom */}
      <div className="flex-1 overflow-auto">
        <table className="w-full text-left border-collapse text-xs">
          <DatasetTableHeader columns={columns} />
          <tbody className="divide-y divide-slate-100">
            {rows.map((row, idx) => (
              <DatasetTableRow key={idx} row={row} columns={columns} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ---------- Public component ----------

export default function CanvasDatasetView({
  availableColumns,
  datasetRows,
  loading = false,
}: CanvasDatasetViewProps) {
  if (loading) return <DatasetLoadingState />;

  return (
    /* h-full + flex + flex-col ensures the view takes available space and fits padding cleanly */
    <div className="flex-1 w-full h-full flex flex-col pt-16 p-6 bg-white overflow-hidden">
      {datasetRows.length === 0 ? (
        <DatasetEmptyState />
      ) : (
        <DatasetTable columns={availableColumns} rows={datasetRows} />
      )}
    </div>
  );
}