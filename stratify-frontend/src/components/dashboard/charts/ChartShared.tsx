export type ChartConfig = {
  type: string;
  title?: string;
  x?: string;
  y?: string;
  y2?: string;
  z?: string;
  category?: string;
  value?: string;
  series?: string;
  groupBy?: string;
  score?: number;
  warnings?: string[];
  rendererCompatible?: boolean;
};

export type ChartProps = {
  chart: ChartConfig;
  data: Record<string, any>[];
};

export const COLORS = [
  "#6366f1",
  "#22c55e",
  "#f59e0b",
  "#ef4444",
  "#06b6d4",
  "#8b5cf6",
  "#14b8a6",
  "#f97316",
  "#ec4899",
  "#84cc16",
  "#0ea5e9",
  "#a78bfa",
];

export const commonAxisStyle = {
  tick: { fontSize: 11, fill: "#6b7280" },
  axisLine: false as const,
  tickLine: false as const,
};

export const gridProps = {
  strokeDasharray: "3 3" as const,
  vertical: false as const,
  stroke: "#f3f4f6",
};

export const chartMargin = {
  top: 10,
  right: 16,
  left: -10,
  bottom: 0,
};

export function PremiumTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;

  return (
    <div className="bg-white border border-gray-200 shadow-xl rounded-xl px-3 py-2 min-w-[120px]">
      {label !== undefined && (
        <p className="text-xs font-semibold text-gray-700 mb-1">{label}</p>
      )}

      {payload.map((item: any, i: number) => (
        <div key={i} className="flex items-center gap-2 text-xs">
          <div
            className="w-2 h-2 rounded-full flex-shrink-0"
            style={{ background: item.color ?? item.fill }}
          />
          <span className="text-gray-500">{item.name}</span>
          <span className="font-semibold text-gray-800 ml-auto pl-2">
            {typeof item.value === "number"
              ? item.value.toLocaleString()
              : item.value}
          </span>
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex items-center justify-center h-[260px] text-xs text-gray-400 bg-gray-50 rounded-xl border border-dashed border-gray-200">
      {message}
    </div>
  );
}