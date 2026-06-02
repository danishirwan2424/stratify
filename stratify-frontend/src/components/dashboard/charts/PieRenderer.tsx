import { Pie } from "react-chartjs-2";
import { 
  Chart as ChartJS, 
  ArcElement, 
  Tooltip, 
  Legend 
} from "chart.js";
import type { ChartProps } from "./ChartShared";
import { COLORS, EmptyState } from "./ChartShared";

// 💡 Required: Register Tooltip so Chart.js can render the hover box
ChartJS.register(ArcElement, Tooltip, Legend);

export default function PieRenderer({ chart, data: fallbackPropsData }: ChartProps) {
  const finalConfig = chart?.chart ? chart.chart : chart;

  const catKey = finalConfig?.x ?? "x";
  const valKey = finalConfig?.y ?? "y";

  const pieData = 
    finalConfig?.aggregated_data ?? 
    finalConfig?.data ?? 
    fallbackPropsData;

  if (!pieData || !Array.isArray(pieData) || pieData.length === 0) {
    return <EmptyState message="Pie chart data target payload missing or empty." />;
  }

  if (finalConfig.type !== "pie_chart") {
    return <EmptyState message={`PieRenderer: unknown type "${finalConfig?.type}"`} />;
  }

  // ── DATAFRAME AGGREGATION & ROLLUP SAFETY NET ──────────────────
  let processedData = [...pieData];

  if (processedData.length > 6) {
    processedData.sort((a, b) => (Number(b[valKey]) || 0) - (Number(a[valKey]) || 0));

    const top5 = processedData.slice(0, 5);
    const otherSum = processedData.slice(5).reduce((sum, item) => sum + (Number(item[valKey]) || 0), 0);

    processedData = [
      ...top5,
      {
        [catKey]: "Other Categories",
        [valKey]: otherSum
      }
    ];
  }
  // ─────────────────────────────────────────────────────────────────────────

  const labels = processedData.map((item: any) => item[catKey] ?? "");
  const numericValues = processedData.map((item: any) => item[valKey] ?? 0);

  const chartData = {
    labels: labels,
    datasets: [
      {
        data: numericValues,
        backgroundColor: COLORS.slice(0, processedData.length),
        borderColor: "#ffffff",
        borderWidth: 1,
      },
    ],
  };

  // ── HOVER CONFIGURATION ──────────────────────────────────────────────────
  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        display: false, // Keeps layout minimal by hiding the bottom color blocks
      },
      title: {
        display: false,
      },
      tooltip: {
        enabled: true, // 🌟 RE-ENABLED: Turns the hover popover box back on
        backgroundColor: "rgba(17, 24, 39, 0.9)", // Dark slate background for premium look
        titleFont: {
          size: 13,
          weight: "bold" as const,
        },
        bodyFont: {
          size: 12,
        },
        padding: 10,
        cornerRadius: 6,
        displayColors: true, // Shows a tiny matching color box next to the label text
        callbacks: {
          // Customizes the text format inside the popup box
          label: function (context: any) {
            const label = context.label || "";
            const value = context.parsed || 0;
            return ` ${label}: ${value.toLocaleString()}`; // e.g., " Other Categories: 14,250"
          },
        },
      },
    },
    layout: {
      padding: 10, // Added a tiny bit of breathability so tooltips don't clip at the edges
    },
  };

  return (
    <div className="w-full h-full min-h-0">
      <Pie data={chartData} options={chartOptions} />
    </div>
  );
}