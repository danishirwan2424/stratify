import {
  BarChart2,
  LineChart,
  PieChart,
  Activity,
  Layers,
  Hash,
  ScatterChart,
  Sparkles,
} from "lucide-react";
import { useMemo, useEffect } from "react";
import { autoChartConfig, autoDetectChart } from "../../utils/chartAuto";

import type {
  DashboardAction,
  DashboardDataRow,
} from "../../components/dashboard/types/dashboard.types";

type Props = {
  onAction: (action: DashboardAction) => void;
  data: DashboardDataRow[];
};

const CHART_TOOLS = [
  { icon: BarChart2,    label: "Bar Chart",    type: "bar_chart" },
  { icon: LineChart,    label: "Line Chart",    type: "line_chart" },
  { icon: PieChart,     label: "Pie Chart",     type: "pie_chart" },
  { icon: ScatterChart, label: "Scatter Chart", type: "scatter_chart" },
  { icon: Activity,     label: "Area Chart",    type: "area_chart" },
  { icon: Layers,       label: "Stacked Bar",   type: "stacked_bar" },
];

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 px-2 mb-1.5">
      <span className="text-[10px] font-bold tracking-widest uppercase text-gray-400 leading-none">
        {children}
      </span>
      <div className="flex-1 h-px bg-gray-100" />
    </div>
  );
}

function ToolButton({
  icon: Icon,
  label,
  onClick,
  accent = false,
}: {
  icon: React.ElementType;
  label: string;
  onClick: () => void;
  accent?: boolean;
}) {
  if (accent) {
    return (
      <button
        onClick={onClick}
        className="group w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold
          bg-gradient-to-r from-violet-500 to-indigo-500 text-white shadow-sm shadow-indigo-200
          hover:shadow-md hover:shadow-indigo-300 hover:from-violet-600 hover:to-indigo-600
          active:scale-[0.98] transition-all duration-150 mb-2"
      >
        <Icon size={13} className="shrink-0 opacity-90 group-hover:rotate-12 transition-transform duration-200" />
        <span className="flex-1 text-left">{label}</span>
        <span className="text-[9px] font-bold tracking-wider bg-white/20 rounded-md px-1.5 py-0.5">
          AI
        </span>
      </button>
    );
  }

  return (
    <button
      onClick={onClick}
      className="group w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium
        text-gray-500 hover:text-gray-900 hover:bg-gray-50
        active:scale-[0.98] transition-all duration-100"
    >
      <Icon
        size={13}
        className="shrink-0 text-gray-400 group-hover:text-indigo-500 transition-colors duration-150"
      />
      <span>{label}</span>
    </button>
  );
}

export default function ToolsPanel({ onAction, data }: Props) {
  // 🔥 Lightweight console summary - logs total row count and column schemas only
useEffect(() => {
    console.log("[ToolsPanel Ingested Data Summary]:", {
      totalRows: data?.length || 0,
      availableColumns: data && data.length > 0 ? Object.keys(data[0]) : [],
    });
  }, [data]);

  const handleChartAdd = (chartType: string) => {
    let chart =
      chartType === "auto"
        ? autoDetectChart(data).best
        : autoChartConfig(chartType as any, data);

    if (chart) {
      const fallbackKeys = data && data.length > 0 ? Object.keys(data[0]) : [];
      const defaultX = fallbackKeys[0] || "X Axis";
      const defaultY = fallbackKeys[1] || fallbackKeys[0] || "Y Axis";

      const safeX = chart.x !== undefined && chart.x !== null ? chart.x : defaultX;
      const safeY = chart.y !== undefined && chart.y !== null ? chart.y : defaultY;

      let safeTitle = chart.title;
      if (!safeTitle || safeTitle.includes("undefined")) {
        const readableType = (chart.type || chartType).replace("_", " ");
        safeTitle = `${readableType.charAt(0).toUpperCase() + readableType.slice(1)} of ${safeY}`;
      }

      chart = {
        ...chart,
        id: chart.id || `manual-chart-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
        x: safeX,
        y: safeY,
        title: safeTitle,
      };
    }

    console.log(`[ToolsPanel] ${chartType} (Normalized):`, chart);
    onAction({ action: "add_chart", chart });
  };

  // Extract a dynamic fallback column for the KPI metric card if "value" column doesn't exist
  const getKPIMetricFallback = (): string => {
    if (!data || data.length === 0) return "value";
    const keys = Object.keys(data[0]);
    return keys.find(k => k.toLowerCase() === "value") || keys[1] || keys[0];
  };

  return (
    <aside className="w-52 shrink-0 bg-white border-r border-gray-100 flex flex-col overflow-y-auto">
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-gray-100">
        <p className="text-[11px] font-bold tracking-widest uppercase text-gray-400">
          Widgets
        </p>
      </div>

      <div className="flex-1 px-2.5 py-3 space-y-4">
        {/* AI Auto-detect */}
        <div>
          <SectionLabel>Smart</SectionLabel>
          <ToolButton
            icon={Sparkles}
            label="Auto Chart"
            onClick={() => handleChartAdd("auto")}
            accent
          />
        </div>

        {/* Chart types */}
        <div>
          <SectionLabel>Charts</SectionLabel>
          <div className="space-y-0.5">
            {CHART_TOOLS.map(({ icon, label, type }) => (
              <ToolButton
                key={type}
                icon={icon}
                label={label}
                onClick={() => handleChartAdd(type)}
              />
            ))}
          </div>
        </div>

        {/* Metrics */}
        <div>
          <SectionLabel>Metrics</SectionLabel>
          <ToolButton
            icon={Hash}
            label="KPI Card"
            onClick={() => onAction({ action: "add_kpi", metric: getKPIMetricFallback() })}
          />
        </div>
      </div>
    </aside>
  );
}