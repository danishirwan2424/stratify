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
  return (
    <aside className="w-56 bg-white border-r p-3 overflow-y-auto">

      <h3 className="text-xs font-semibold text-gray-500 mb-3">
        Charts
      </h3>

      {/* 🔥 AUTO AI */}
      <ToolButton
        icon={<Sparkles size={14} />}
        label="Auto Chart (AI)"
        onClick={() =>
          onAction({
            action: "add_chart",
            chart: autoDetectChart(data),
          })
        }
      />

      {/* 🔥 BASIC CHARTS (SMART CONFIG) */}
      <ToolButton
        icon={<BarChart2 size={14} />}
        label="Bar Chart"
        onClick={() =>
          onAction({
            action: "add_chart",
            chart: autoChartConfig("bar_chart", data),
          })
        }
      />

      <ToolButton
        icon={<LineChart size={14} />}
        label="Line Chart"
        onClick={() =>
          onAction({
            action: "add_chart",
            chart: autoChartConfig("line_chart", data),
          })
        }
      />

      <ToolButton
        icon={<PieChart size={14} />}
        label="Pie Chart"
        onClick={() =>
          onAction({
            action: "add_chart",
            chart: autoChartConfig("pie_chart", data),
          })
        }
      />

      <ToolButton
        icon={<ScatterChart size={14} />}
        label="Scatter Chart"
        onClick={() =>
          onAction({
            action: "add_chart",
            chart: autoChartConfig("scatter_chart", data),
          })
        }
      />

      <ToolButton
        icon={<Activity size={14} />}
        label="Area Chart"
        onClick={() =>
          onAction({
            action: "add_chart",
            chart: autoChartConfig("area_chart", data),
          })
        }
      />

      <ToolButton
        icon={<Layers size={14} />}
        label="Stacked Bar"
        onClick={() =>
          onAction({
            action: "add_chart",
            chart: autoChartConfig("stacked_bar", data),
          })
        }
      />

      {/* 🔥 KPI */}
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