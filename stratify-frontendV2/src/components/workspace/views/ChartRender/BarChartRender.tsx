import { useMemo, useRef, useEffect, useState } from "react";
import { BarChart3 } from "lucide-react";
import type { ChartData, ChartOptions } from "chart.js";

import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend } from "chart.js";
import { Bar } from "react-chartjs-2";

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
);

interface BarChartProps {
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

export default function BarChartRender({ datasetRows, xAxis, yAxis }: BarChartProps) {
  const chartRef = useRef<any>(null);

  // 🛠️ Aggregate values by categorical dimensions matching previous logic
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
      .slice(0, 15); // Safeguard viewport density limits
  }, [datasetRows, xAxis, yAxis]);

  // 📐 Construct Canvas Chart.js Datasets Properties
  const chartData: ChartData<"bar"> = useMemo(() => {
    const labels = processedData.map((d) => d.label);
    const dataValues = processedData.map((d) => d.value);

    return {
      labels,
      datasets: [
        {
          label: yAxis.replace(/_/g, " ").toUpperCase(),
          data: dataValues,
          // Custom Violet Theme Gradients matching your brand styling guidelines
          backgroundColor: (context) => {
            const chart = context.chart;
            const { ctx, chartArea } = chart;
            if (!chartArea) return "#8B5CF6";
            
            const gradient = ctx.createLinearGradient(0, chartArea.bottom, 0, chartArea.top);
            gradient.addColorStop(0, "#8B5CF6"); // Violet 500
            gradient.addColorStop(1, "#A78BFA"); // Violet 400
            return gradient;
          },
          hoverBackgroundColor: (context) => {
            const chart = context.chart;
            const { ctx, chartArea } = chart;
            if (!chartArea) return "#7C3AED";
            
            const gradient = ctx.createLinearGradient(0, chartArea.bottom, 0, chartArea.top);
            gradient.addColorStop(0, "#7C3AED"); // Violet 600
            gradient.addColorStop(1, "#8B5CF6"); // Violet 500
            return gradient;
          },
          borderRadius: 6,
          borderSkipped: false,
        },
      ],
    };
  }, [processedData, yAxis]);

  // ⚙️ Chart.js Layout Configuration Options matching your custom UI setup
  const options: ChartOptions<"bar"> = useMemo(() => {
    return {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: false, // Hidden to match previous design cleanliness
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
            display: false,
          }
        },
        y: {
          grid: {
            color: "#F1F5F9", // Slate 100 vertical layout grid borders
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
        <BarChart3 size={28} strokeWidth={1.5} />
        <span className="text-sm font-medium">No metrics available.</span>
      </div>
    );
  }

  return (
    <div className="w-full h-full p-4 relative flex items-center justify-center">
      <div className="w-full h-full relative">
        <Bar ref={chartRef} data={chartData} options={options} />
      </div>
    </div>
  );
}