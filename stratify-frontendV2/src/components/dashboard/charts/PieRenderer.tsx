import { Pie, Doughnut } from "react-chartjs-2";
import {
  Chart as ChartJS,
  ArcElement,
  Tooltip,
  Legend,
} from "chart.js";
import type { ChartProps } from "../types/dashboard.types";
import { COLORS, EmptyState } from "./ChartShared";

ChartJS.register(ArcElement, Tooltip, Legend);

export default function PieRenderer({ chart, data: fallbackData }: ChartProps) {
  // ── FIX 1: Removed the `chart?.chart ? chart.chart : chart` double-wrap.
  // That pattern caused key mismatches when the backend returns a flat chart
  // object (which it always does). Just use chart directly.
  const catKey = chart?.x ?? "x";
  const valKey = chart?.y ?? "y";

  // ── FIX 2: Resolve data from the right source.
  // Priority: chart.data (pre-aggregated by backend) → chart.aggregated_data → fallback prop data
  const rawData =
    (chart?.data && Array.isArray(chart.data) && chart.data.length > 0
      ? chart.data
      : null) ??
    (chart?.aggregated_data && Array.isArray(chart.aggregated_data) && chart.aggregated_data.length > 0
      ? chart.aggregated_data
      : null) ??
    fallbackData;

  if (!rawData || !Array.isArray(rawData) || rawData.length === 0) {
    return <EmptyState message="No data available for this chart." />;
  }

  // ── FIX 3: Type guard now covers both pie AND donut.
  // Old code returned EmptyState for donut_chart since it only allowed "pie_chart".
  if (chart.type !== "pie_chart" && chart.type !== "donut_chart") {
    return <EmptyState message={`PieRenderer: unexpected type "${chart?.type}"`} />;
  }

  // ── Aggregate & cap at top 6 slices ──────────────────────────────────────
  let processedData = [...rawData];

  // Aggregate duplicate category keys (sum values)
  const aggregated = new Map<string, number>();
  for (const item of processedData) {
    const label = String(item[catKey] ?? "Unknown");
    const value = Number(item[valKey]) || 0;
    aggregated.set(label, (aggregated.get(label) ?? 0) + value);
  }

  let entries = Array.from(aggregated.entries())
    .map(([label, value]) => ({ label, value }))
    .filter((e) => e.value > 0)
    .sort((a, b) => b.value - a.value);

  if (entries.length > 6) {
    const top5 = entries.slice(0, 5);
    const otherSum = entries.slice(5).reduce((sum, e) => sum + e.value, 0);
    entries = [...top5, { label: "Other Categories", value: otherSum }];
  }

  if (entries.length === 0) {
    return <EmptyState message="All values are zero or missing." />;
  }

  const chartData = {
    labels: entries.map((e) => e.label),
    datasets: [
      {
        data: entries.map((e) => e.value),
        backgroundColor: COLORS.slice(0, entries.length),
        borderColor: "#ffffff",
        borderWidth: 2,
      },
    ],
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        display: entries.length <= 6,
        position: "bottom" as const,
        labels: {
          font: { size: 11 },
          padding: 12,
          boxWidth: 12,
          boxHeight: 12,
        },
      },
      tooltip: {
        enabled: true,
        backgroundColor: "rgba(17, 24, 39, 0.92)",
        titleFont: { size: 13, weight: "bold" as const },
        bodyFont: { size: 12 },
        padding: 10,
        cornerRadius: 6,
        displayColors: true,
        callbacks: {
          label: (context: any) => {
            const label = context.label || "";
            const value = context.parsed || 0;
            const total = (context.dataset.data as number[]).reduce((a, b) => a + b, 0);
            const pct = total > 0 ? ((value / total) * 100).toFixed(1) : "0";
            return ` ${label}: ${value.toLocaleString()} (${pct}%)`;
          },
        },
      },
    },
    layout: { padding: 8 },
  };

  // ── FIX 4: Render Doughnut for donut_chart, Pie for pie_chart
  const isDonut = chart.type === "donut_chart";

  return (
    <div className="w-full h-full min-h-0">
      {isDonut ? (
        <Doughnut data={chartData} options={chartOptions} />
      ) : (
        <Pie data={chartData} options={chartOptions} />
      )}
    </div>
  );
}
