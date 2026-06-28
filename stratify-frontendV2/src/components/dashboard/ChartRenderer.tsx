import React from "react";
import BarRenderer from "./charts/BarRenderer";
import PieRenderer from "./charts/PieRenderer";
import HeatmapRenderer from "./charts/HeatmapRenderer";
import AdvancedRenderer from "./charts/AdvancedRenderer";

import { EmptyState } from "./charts/ChartShared";

import type {
  ChartConfig,
  DashboardDataRow,
} from "./types/dashboard.types";
import KpiRenderer from "./charts/KpiRenderer";

type Props = {
  chart: ChartConfig;
  data: DashboardDataRow[];
};

export default React.memo(ChartRenderer);

function ChartRenderer({
  chart,
  data,
}: Props) {
  // Guard check for safely rendering base structural properties
  if (!chart || !data) return null;

  if (chart.rendererCompatible === false) {
    return (
      <div className="flex items-center justify-center h-[260px] text-xs text-amber-500 bg-amber-50 rounded-xl border border-amber-200 px-4 text-center">
        ⚠️ Chart type{" "}
        <strong className="mx-1">{chart.type}</strong>
        is not supported by this renderer.
      </div>
     );
  }

  switch (chart.type) {
    case "kpi_card":
      return <KpiRenderer chart={chart} data={data} />;
      
    case "bar_chart":
    case "grouped_bar_chart":
    case "grouped_bar":
    case "stacked_bar_chart":
    case "stacked_bar":
    case "line_chart":
    case "area_chart":
    case "scatter_chart":
      return <BarRenderer chart={chart} data={data} />;

    case "pie_chart":
    case "donut_chart":
    case "treemap":
      return <PieRenderer chart={chart} data={data} />;

    case "heatmap":
      return <HeatmapRenderer chart={chart} data={data} />;

    case "histogram":
    case "box_plot":
    case "waterfall_chart":
      return <AdvancedRenderer chart={chart} data={data} />;

    default:
      return (
        <EmptyState
          message={`Unsupported chart type: ${chart.type}`}
        />
      );
  }
}