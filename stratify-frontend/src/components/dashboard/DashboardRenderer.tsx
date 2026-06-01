import { Responsive } from "react-grid-layout";
import { useMemo } from "react";

import "react-grid-layout/css/styles.css";
import "react-resizable/css/styles.css";

import ChartRenderer from "../../components/dashboard/ChartRenderer";
import type { ChartConfig, DashboardDataRow } from "./types/dashboard.types";

type Props = {
  charts: ChartConfig[];
  data: DashboardDataRow[];
  onRemove?: (idOrIndex: string | number) => void;
};

export default function DashboardRenderer({
  charts,
  data,
  onRemove,
}: Props) {
  // ── FIX 1: Filter out unrequired charts before layout mapping ─────────────
  // This guarantees that only active/required charts take up grid items.
  const activeCharts = useMemo(() => {
    return (charts || []).filter((chart) => chart && chart.required !== false);
  }, [charts]);

  // ── FIX 2: Generate positions exclusively from active items ──────────────
  const layout = useMemo(() => {
    return activeCharts.map((chart, i) => ({
      i: (chart.id ?? i).toString(),
      x: (i % 2) * 6,
      y: Math.floor(i / 2) * 4,
      w: 6,
      h: 4,
    }));
  }, [activeCharts]);

  return (
    <div className="w-full h-full p-3 rounded-none">
      {/* Dynamic tracking using activeCharts */}
      {activeCharts.length === 0 && (
        <div className="flex items-center justify-center h-40 text-gray-400 text-sm">
          No charts yet — use AI or tools to generate
        </div>
      )}

      {activeCharts.length > 0 && (
        <Responsive
          className="layout"
          layouts={{ lg: layout, md: layout, sm: layout }}
          breakpoints={{ lg: 1200, md: 996, sm: 768 }}
          cols={{ lg: 12, md: 10, sm: 6 }}
          rowHeight={80}
          width={window.innerWidth}
          measureBeforeMount
          useCSSTransforms
          transitionDuration={200}
          compactType="vertical"
          preventCollision={false}
          isBounded
          isDraggable
          isResizable
          draggableHandle=".drag-handle"
        >
          {activeCharts.map((chart, index) => {
            const itemKey = (chart.id ?? index).toString();

            return (
              <div
                key={itemKey}
                className="bg-white shadow-sm p-4 flex flex-col transition-all duration-200 hover:shadow-md"
              >
                <div className="flex justify-between items-center mb-2">
                  <div className="drag-handle cursor-grab active:cursor-grabbing text-xs text-gray-400 hover:text-indigo-500">
                    Drag
                  </div>

                  {onRemove && (
                    <button
                      onClick={() => onRemove(chart.id ?? index)}
                      className="text-xs text-red-500 hover:text-red-700"
                    >
                      Remove
                    </button>
                  )}
                </div>

                <div className="flex-1 flex flex-col">
                  {chart?.title && (
                    <p className="text-xs font-medium text-gray-600 mb-1 truncate">
                      {chart.title}
                    </p>
                  )}

                  {chart?.type && data?.length ? (
                    <ChartRenderer chart={chart} data={data} />
                  ) : (
                    <div className="flex-1 flex items-center justify-center text-xs text-gray-400">
                      Invalid or empty chart
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </Responsive>
      )}
    </div>
  );
}