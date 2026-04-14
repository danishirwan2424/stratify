import { Responsive } from "react-grid-layout";
import "react-grid-layout/css/styles.css";
import "react-resizable/css/styles.css";

import ChartRenderer from "../dashboard/ChartRenderer";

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
  const layout = charts.map((_, i) => ({
    i: i.toString(),
    x: (i % 2) * 6,
    y: Math.floor(i / 2) * 4,
    w: 6,
    h: 4,
  }));

  return (
<Responsive
  className="layout"
  layouts={{
    lg: layout,
    md: layout,
    sm: layout,
  }}
  breakpoints={{
    lg: 1200,
    md: 996,
    sm: 768,
  }}
  cols={{
    lg: 12,
    md: 10,
    sm: 6,
  }}
  rowHeight={80}
  width={1200}

  // 🔥 SMOOTH SETTINGS
  useCSSTransforms={true}
  transitionDuration={200}
  compactType="vertical"
  preventCollision={false}

  isDraggable={true}
  isResizable={true}

  draggableHandle=".drag-handle"
>
      {charts.map((chart, index) => (
        <div
          key={index.toString()}
          className="bg-white rounded-xl shadow p-3 relative transition-all duration-200 hover:shadow-lg"
        >
          <div className="flex justify-between items-center mb-2">
            <div className="drag-handle cursor-move text-xs text-gray-400 hover:text-indigo-500 transition">
              Drag
            </div>

            <button
              onClick={() => onRemove && onRemove(index)}
              className="text-xs text-red-500 hover:text-red-700"
            >
              Remove
            </button>
          </div>

          <ChartRenderer chart={chart} data={data} />
        </div>
      ))}
    </Responsive>
  );
}