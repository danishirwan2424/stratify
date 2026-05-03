import { Responsive } from "react-grid-layout";
import { useMemo } from "react";

import "react-grid-layout/css/styles.css";
import "react-resizable/css/styles.css";

import ChartRenderer from "../../components/dashboard/ChartRenderer";

 type Props = {
  charts: any[];
  data: any[];
  onRemove?: (index: number) => void;
};

export default function DashboardRenderer({
  charts,
  data,
  onRemove,
}: Props) {
  const layout = useMemo(() => {
    return charts.map((chart, i) => ({
      i: (chart.id ?? i).toString(),
      x: (i % 2) * 6,
      y: Math.floor(i / 2) * 4,
      w: 6,
      h: 4,
    }));
  }, [charts]);

  return (
    <div className="w-full h-full p-5">

        {charts.length === 0 && (
          <div className="flex items-center justify-center h-40 text-gray-400 text-sm">
            No charts yet — use AI or tools to generate
          </div>
        )}

        <Responsive
          className="layout"
          layouts={{ lg: layout, md: layout, sm: layout }}
          breakpoints={{ lg: 1200, md: 996, sm: 768 }}
          cols={{ lg: 12, md: 10, sm: 6 }}
          rowHeight={80}

          // 🔥 IMPORTANT: auto width via container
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
          {charts.map((chart, index) => (
            <div
              key={(chart.id ?? index).toString()}
              className="bg-white rounded-2xl shadow-sm p-4 flex flex-col transition-all duration-200 hover:shadow-md"
            >
              <div className="flex justify-between items-center mb-2">
                <div className="drag-handle cursor-grab active:cursor-grabbing text-xs text-gray-400 hover:text-indigo-500">
                  Drag
                </div>

                {onRemove && (
                  <button
                    onClick={() => onRemove(index)}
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
          ))}
        </Responsive>
    </div>
  );
}