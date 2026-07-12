import { useMemo, useRef } from "react";
import { BarChart3, SlidersHorizontal } from "lucide-react";
import type { ChartData, ChartOptions } from "chart.js";

import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend } from "chart.js";
import { Bar } from "react-chartjs-2";

import { getSegmentColorScheme } from "../stackChartColors";

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
);

interface StackedBarChartProps {
  datasetRows: Record<string, any>[];
  xAxis: string;
  // Each entry is a numeric measure column; every field becomes its own
  // stacked layer within each x-axis category (multi-measure stack model,
  // matching CanvasToolsSidebar's "Stack Fields" configuration UI). No cap
  // on length -- getSegmentColorScheme generates fresh distinct colors for
  // however many fields are added.
  stackFields: string[];
}

const MAX_LABELS = 15;

function formatValue(n: number): string {
  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(n);
}

export default function StackedBarChartRender({ datasetRows, xAxis, stackFields }: StackedBarChartProps) {
  const chartRef = useRef<any>(null);

  const hasConfig = !!xAxis && stackFields && stackFields.length > 0;

  // 🛠️ Aggregation: sum each stack field's numeric value per x-axis category
  const { labels, matrix } = useMemo(() => {
    if (!datasetRows || datasetRows.length === 0 || !hasConfig) {
      return { labels: [] as string[], matrix: {} as Record<string, Record<string, number>> };
    }

    const grandTotals: Record<string, number> = {};
    const m: Record<string, Record<string, number>> = {};

    datasetRows.forEach((row) => {
      const xLabel = String(row[xAxis] ?? "Unknown");
      if (!m[xLabel]) m[xLabel] = {};

      let rowTotal = 0;
      stackFields.forEach((field) => {
        const value = Number(row[field] ?? 0);
        m[xLabel][field] = (m[xLabel][field] || 0) + value;
        rowTotal += value;
      });
      grandTotals[xLabel] = (grandTotals[xLabel] || 0) + rowTotal;
    });

    // Order x-axis labels by their combined stack total (descending), then
    // cap density same as other chart renders in this app.
    const parsedLabels = Object.keys(m)
      .sort((a, b) => (grandTotals[b] || 0) - (grandTotals[a] || 0))
      .slice(0, MAX_LABELS);

    return { labels: parsedLabels, matrix: m };
  }, [datasetRows, xAxis, stackFields, hasConfig]);

  // 📐 Construct Canvas Chart.js Dynamic Stacked Datasets — one dataset per
  // stack field, colored via the shared palette so it always matches the
  // sidebar's field chip swatches at the same index.
  const chartData: ChartData<"bar"> = useMemo(() => {
    const datasets = stackFields.map((field, index) => {
      const colorScheme = getSegmentColorScheme(index);

      const dataValues = labels.map((label) => matrix[label]?.[field] || 0);

      return {
        label: field.replace(/_/g, " ").toUpperCase(),
        data: dataValues,
        stack: "stack-group-1", // Coordinates stack grouping assignment
        backgroundColor: (context: any) => {
          const chart = context.chart;
          const { ctx, chartArea } = chart;
          if (!chartArea) return colorScheme.base;

          const gradient = ctx.createLinearGradient(0, chartArea.bottom, 0, chartArea.top);
          gradient.addColorStop(0, colorScheme.base);
          gradient.addColorStop(1, colorScheme.top);
          return gradient;
        },
        hoverBackgroundColor: (context: any) => {
          const chart = context.chart;
          const { ctx, chartArea } = chart;
          if (!chartArea) return colorScheme.hover;

          const gradient = ctx.createLinearGradient(0, chartArea.bottom, 0, chartArea.top);
          gradient.addColorStop(0, colorScheme.hover);
          gradient.addColorStop(1, colorScheme.topHover);
          return gradient;
        },
        borderRadius: 4,
        borderSkipped: false,
      };
    });

    return {
      labels,
      datasets,
    };
  }, [labels, stackFields, matrix]);

  // ⚙️ Layout Configuration with Stacked properties set to true
  const options: ChartOptions<"bar"> = useMemo(() => {
    return {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: true,
          position: "top" as const,
          align: "end" as const,
          labels: {
            usePointStyle: true,
            pointStyle: "circle",
            boxWidth: 6,
            boxHeight: 6,
            color: "#64748B", // Slate 500
            font: { size: 11, weight: "500" },
            padding: 15,
          },
        },
        tooltip: {
          backgroundColor: "#0F172A", // Slate 900
          titleFont: { size: 11, weight: "bold" },
          bodyFont: { family: "monospace", size: 11 },
          footerFont: { family: "monospace", size: 10, weight: "bold" },
          padding: 10,
          cornerRadius: 6,
          displayColors: true,
          boxWidth: 8,
          boxHeight: 8,
          boxPadding: 4,
          callbacks: {
            label: (context) => ` ${context.dataset.label}: ${context.parsed.y.toLocaleString()}`,
            footer: (items) => {
              const total = items.reduce((sum, item) => sum + (item.parsed.y || 0), 0);
              return `Total: ${total.toLocaleString()}`;
            },
          },
        },
      },
      scales: {
        x: {
          stacked: true,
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
            display: false,
          }
        },
        y: {
          stacked: true,
          grid: {
            color: "#F1F5F9", // Slate 100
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

  // No stack fields configured yet: distinct from "no data", since the
  // dataset itself may be perfectly valid — the widget just isn't configured.
  if (!hasConfig) {
    return (
      <div className="flex flex-col items-center justify-center h-full w-full text-slate-400 gap-2">
        <SlidersHorizontal size={28} strokeWidth={1.5} />
        <span className="text-sm font-medium">Select an X Axis and at least one Stack Field to build this chart.</span>
      </div>
    );
  }

  if (!datasetRows || datasetRows.length === 0 || labels.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full w-full text-slate-400 gap-2">
        <BarChart3 size={28} strokeWidth={1.5} />
        <span className="text-sm font-medium">No metrics available.</span>
      </div>
    );
  }

  return (
    <div className="w-full h-full p-4 relative flex flex-col items-center justify-center">
      <div className="w-full h-full relative">
        <Bar ref={chartRef} data={chartData} options={options} />
      </div>
    </div>
  );
}
