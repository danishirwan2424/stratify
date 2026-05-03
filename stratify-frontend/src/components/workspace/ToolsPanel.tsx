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

import { autoChartConfig, autoDetectChart } from "../../utils/chartAuto";

type Action =
  | { action: "add_chart"; chart: any }
  | { action: "add_kpi"; metric: string };

type Props = {
  onAction: (action: Action) => void;
  data: any[];
};

function ToolButton({
  icon,
  label,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-gray-600 hover:bg-indigo-50 hover:text-indigo-700 transition-all"
    >
      {icon}
      {label}
    </button>
  );
}

export default function ToolsPanel({ onAction, data }: Props) {
  const handleChartAdd = (chartType: string) => {
    const chart =
      chartType === "auto"
        ? autoDetectChart(data).best
        : autoChartConfig(chartType as any, data);

    console.log(`[ToolsPanel] ${chartType} generated:`, chart);
    console.log("[ToolsPanel] Source data:", data);

    onAction({
      action: "add_chart",
      chart,
    });
  };

  return (
    <aside className="w-56 bg-white border-r p-3 overflow-y-auto">
      <h3 className="text-xs font-semibold text-gray-500 mb-3">
        Charts
      </h3>

      <ToolButton
        icon={<Sparkles size={14} />}
        label="Auto Chart (AI)"
        onClick={() => handleChartAdd("auto")}
      />

      <ToolButton
        icon={<BarChart2 size={14} />}
        label="Bar Chart"
        onClick={() => handleChartAdd("bar_chart")}
      />

      <ToolButton
        icon={<LineChart size={14} />}
        label="Line Chart"
        onClick={() => handleChartAdd("line_chart")}
      />

      <ToolButton
        icon={<PieChart size={14} />}
        label="Pie Chart"
        onClick={() => handleChartAdd("pie_chart")}
      />

      <ToolButton
        icon={<ScatterChart size={14} />}
        label="Scatter Chart"
        onClick={() => handleChartAdd("scatter_chart")}
      />

      <ToolButton
        icon={<Activity size={14} />}
        label="Area Chart"
        onClick={() => handleChartAdd("area_chart")}
      />

      <ToolButton
        icon={<Layers size={14} />}
        label="Stacked Bar"
        onClick={() => handleChartAdd("stacked_bar")}
      />

      <h3 className="text-xs font-semibold text-gray-500 mt-5 mb-3">
        Metrics
      </h3>

      <ToolButton
        icon={<Hash size={14} />}
        label="KPI Card"
        onClick={() =>
          onAction({
            action: "add_kpi",
            metric: "value",
          })
        }
      />
    </aside>
  );
}