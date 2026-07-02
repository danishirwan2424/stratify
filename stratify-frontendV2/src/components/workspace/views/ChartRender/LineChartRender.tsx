import { useMemo, useRef } from "react";
import { LineChart as LineIcon } from "lucide-react";
import type { ChartData, ChartOptions } from "chart.js";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
} from "chart.js";
import { Line } from "react-chartjs-2";

// Register Core Chart.js Modules for Line Charts
ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend
);

interface LineChartProps {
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

export default function LineChartRender({ datasetRows, xAxis, yAxis }: LineChartProps) {
  const chartRef = useRef<any>(null);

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

  // 📐 Construct Line Chart Data Structures with Brand Color Gradients
  const chartData: ChartData<"line"> = useMemo(() => {
    const labels = processedData.map((d) => d.label);
    const dataValues = processedData.map((d) => d.value);

    return {
      labels,
      datasets: [
        {
          label: yAxis.replace(/_/g, " ").toUpperCase(),
          data: dataValues,
          // Custom Violet/Purple Gradient Line
          borderColor: (context) => {
            const chart = context.chart;
            const { ctx, chartArea } = chart;
            if (!chartArea) return "#8B5CF6";

            const gradient = ctx.createLinearGradient(chartArea.left, 0, chartArea.right, 0);
            gradient.addColorStop(0, "#8B5CF6"); // Violet 500
            gradient.addColorStop(1, "#A78BFA"); // Violet 400
            return gradient;
          },
          borderWidth: 3,
          tension: 0.2, // Adds a subtle, smooth curve to segments
          pointBackgroundColor: "#FFFFFF",
          pointBorderColor: "#8B5CF6",
          pointBorderWidth: 2,
          pointRadius: 4,
          pointHoverRadius: 6,
          pointHoverBackgroundColor: "#FFFFFF",
          pointHoverBorderColor: "#7C3AED",
          pointHoverBorderWidth: 3,
        },
      ],
    };
  }, [processedData, yAxis]);

  // ⚙️ Chart.js UI Layout and Custom Scale Configuration Options
  const options: ChartOptions<"line"> = useMemo(() => {
    return {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: false, // Keep it clean to match your UI layout bounds
        },
        tooltip: {
          backgroundColor: "#0F172A", // Slate 900
          titleFont: { size: 11, weight: "bold" },
          bodyFont: { family: "monospace", size: 11 },
          padding: 10,
          cornerRadius: 6,
          displayColors: false,
          callbacks: {
            label: (context) => ` ${context.dataset.label}: ${context.parsed.y.toLocaleString()}`,
          },
        },
      },
      scales: {
        x: {
          grid: {
            display: false,
          },
          ticks: {
            color: "#94A3B8", // Slate 400
            font: { size: 10, weight: "500" },
            maxRotation: 15,
            autoSkip: true,
          },
          border: {
            color: "#F1F5F9", // Slate 100 timeline track border
          }
        },
        y: {
          grid: {
            color: "#F1F5F9", // Horizontal guide lines
          },
          ticks: {
            color: "#94A3B8",
            font: { family: "monospace", size: 9 },
            callback: (value) => formatValue(value as number),
          },
          border: {
            display: false,
          }
        },
      },
    };
  }, []);

  if (!datasetRows || datasetRows.length === 0 || processedData.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full w-full text-slate-400 gap-2">
        <LineIcon size={28} strokeWidth={1.5} />
        <span className="text-sm font-medium">No sequential trend metrics available.</span>
      </div>
    );
  }

  return (
    <div className="w-full h-full p-4 relative flex items-center justify-center">
      <div className="w-full h-full relative">
        <Line ref={chartRef} data={chartData} options={options} />
      </div>
    </div>
  );
}