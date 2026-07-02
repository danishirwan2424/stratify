import { LayoutGrid, Layers, Settings, BarChart3, LineChart, PieChart, SlidersHorizontal } from "lucide-react";

interface WidgetConfig {
  id: string;
  type: "bar" | "line" | "pie";
  title: string;
  xAxis: string;
  yAxis: string;
  position: { x: number; y: number; w: number; h: number };
}

interface CanvasToolsSidebarProps {
  projectId: string | undefined;
  selectedWidget: WidgetConfig | null;
  availableColumns: string[];
  onAxisChange: (axis: "x" | "y", value: string) => void;
}

export default function CanvasToolsSidebar({
  projectId,
  selectedWidget,
  availableColumns,
  onAxisChange,
}: CanvasToolsSidebarProps) {
  return (
    <div className="w-64 bg-white border-r border-gray-200 flex flex-col justify-between shrink-0 select-none">
      <div className="p-5 space-y-6 overflow-y-auto">
        <div>
          <span className="text-xs font-bold text-gray-400 uppercase tracking-wider block">Project Scope</span>
          <h2 className="text-sm font-semibold text-gray-800 mt-1 truncate bg-gray-50 px-2 py-1.5 rounded-lg border border-gray-100">
            Project #{projectId}
          </h2>
        </div>

        {/* 🛠️ DYNAMIC CONFIGURATION AXIS PANELS (MATCHING THE UPLOADED DESIGN IMAGE) */}
        <div>
          <span className="text-xs font-bold text-gray-400 uppercase tracking-wider block mb-3 flex items-center gap-1.5">
            <SlidersHorizontal size={13} className="text-gray-400" />
            <span>Axis Tuning Panel</span>
          </span>

          {selectedWidget ? (
            <div className="bg-slate-50/60 rounded-xl border border-slate-100 p-3.5 space-y-4">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-2 mb-1">
                {selectedWidget.type === "bar" && <BarChart3 size={16} className="text-violet-500" />}
                {selectedWidget.type === "line" && <LineChart size={16} className="text-blue-500" />}
                {selectedWidget.type === "pie" && <PieChart size={16} className="text-emerald-500" />}
                <span className="text-xs font-bold text-slate-700 uppercase tracking-wide">
                  {selectedWidget.type} Chart Config
                </span>
              </div>

              {/* X Axis Mapping Setup Controller */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                  X Axis (Categorical Dimension)
                </label>
                <select
                  value={selectedWidget.xAxis}
                  onChange={(e) => onAxisChange("x", e.target.value)}
                  className="w-full text-xs rounded-lg border border-slate-200 bg-white p-2 text-slate-700 font-medium focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500/20 shadow-xs cursor-pointer"
                >
                  {availableColumns.map((col) => (
                    <option key={col} value={col}>
                      {col}
                    </option>
                  ))}
                </select>
              </div>

              {/* Y Axis Mapping Setup Controller */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                  Y Axis (Value Metric)
                </label>
                <select
                  value={selectedWidget.yAxis}
                  onChange={(e) => onAxisChange("y", e.target.value)}
                  className="w-full text-xs rounded-lg border border-slate-200 bg-white p-2 text-slate-700 font-medium focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500/20 shadow-xs cursor-pointer"
                >
                  {availableColumns.map((col) => (
                    <option key={col} value={col}>
                      {col}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            <div className="border border-dashed border-slate-200 rounded-xl p-4 text-center text-xs text-slate-400 bg-slate-50/30">
              Click a widget inside the canvas window grid to unlock custom data dimensions mapping adjustments.
            </div>
          )}
        </div>

        {/* Universal Toolbox Grid Options Layout */}
        <div>
          <span className="text-xs font-bold text-gray-400 uppercase tracking-wider block mb-2">Chart Toolbox</span>
          <div className="grid grid-cols-2 gap-2 text-xs font-medium text-gray-600">
            <div className="border border-gray-200 rounded-xl p-3 flex flex-col items-center gap-2 hover:border-violet-300 hover:bg-violet-50/20 cursor-pointer transition">
              <BarChart3 size={20} className="text-violet-600" />
              <span>Bar Chart</span>
            </div>
            <div className="border border-gray-200 rounded-xl p-3 flex flex-col items-center gap-2 hover:border-violet-300 hover:bg-violet-50/20 cursor-pointer transition">
              <LineChart size={20} className="text-blue-600" />
              <span>Line Graph</span>
            </div>
            <div className="border border-gray-200 rounded-xl p-3 flex flex-col items-center gap-2 hover:border-violet-300 hover:bg-violet-50/20 cursor-pointer transition">
              <PieChart size={20} className="text-emerald-600" />
              <span>Pie Chart</span>
            </div>
          </div>
        </div>
      </div>

      <div className="p-4 bg-gray-50 border-t">
        <button className="w-full bg-gray-900 hover:bg-gray-800 text-white rounded-xl py-2.5 text-xs font-medium transition shadow-xs">
          Export Insights Report
        </button>
      </div>
    </div>
  );
}