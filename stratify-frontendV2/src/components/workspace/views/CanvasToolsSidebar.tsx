import { BarChart3, LineChart, PieChart, SlidersHorizontal } from "lucide-react";
import { AlertCircle } from "lucide-react";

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
  onInsertWidget: (type: "bar" | "line" | "pie") => void;
}

export default function CanvasToolsSidebar({
  projectId,
  selectedWidget,
  availableColumns,
  onAxisChange,
  onInsertWidget,
}: CanvasToolsSidebarProps) {
  
  const isLocked = !selectedWidget;
  const lockedMessage = isLocked ? (
    <div className="mb-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2">
      <AlertCircle size={14} className="text-red-500" />
      <span className="text-xs font-medium text-red-600">
        Select Chart to Config
      </span>
    </div>
  ) : null;

  return (
    <div className="w-64 bg-white border-r border-gray-200 flex flex-col justify-between shrink-0 select-none">
      <div className="p-5 space-y-6 overflow-y-auto">
        <div>
          <span className="text-xs font-bold text-gray-400 uppercase tracking-wider block">Project Scope</span>
          <h2 className="text-sm font-semibold text-gray-800 mt-1 truncate bg-gray-50 px-2 py-1.5 rounded-lg border border-gray-100">
            Project #{projectId}
          </h2>
        </div>

        {/* 🛠️ CONTROLLING THE AXIS TUNING PANEL STATE */}
        <div>
          <span className={`text-xs font-bold uppercase tracking-wider block mb-3 flex items-center gap-1.5 transition-colors duration-200 ${
            isLocked ? "text-gray-300" : "text-gray-400"
          }`}>
            <SlidersHorizontal size={13} />
            <span>Axis Tuning Panel</span>
          </span>

          <div 
            className={`rounded-xl border p-3.5 space-y-4 transition-all duration-300 ${
              isLocked 
                ? "bg-gray-50/50 border-gray-200 opacity-40 pointer-events-none cursor-not-allowed select-none" 
                : "bg-slate-50/60 border-slate-100 opacity-100 pointer-events-auto"
            }`}
          >
            <div className="flex items-center gap-2 border-b border-slate-100 pb-2 mb-1">
              {selectedWidget?.type === "bar" && <BarChart3 size={16} className="text-violet-500" />}
              {selectedWidget?.type === "line" && <LineChart size={16} className="text-blue-500" />}
              {selectedWidget?.type === "pie" && <PieChart size={16} className="text-emerald-500" />}
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wide">
                {isLocked ? "Select chart to configure" : `${selectedWidget.type} Chart Config`}
              </span>
            </div>

            {/* X Axis Setup Controller */}
            <div className="space-y-1.5">
              <label className={`text-[10px] font-extrabold uppercase tracking-wider block transition-colors ${
                isLocked ? "text-gray-300" : "text-slate-400"
              }`}>
                X Axis (Categorical Dimension)
              </label>
              <select
                disabled={isLocked}
                value={selectedWidget?.xAxis || ""}
                onChange={(e) => onAxisChange("x", e.target.value)}
                className="w-full text-xs rounded-lg border border-slate-200 bg-white p-2 text-slate-700 font-medium focus:outline-none focus:border-violet-500 shadow-xs cursor-pointer disabled:bg-gray-100/50 disabled:text-gray-400"
              >
                {isLocked ? (
                  <option value="">Select chart to configure</option>
                ) : (
                  availableColumns.map((col) => (
                    <option key={col} value={col}>{col}</option>
                  ))
                )}
              </select>
            </div>

            {/* Y Axis Setup Controller */}
            <div className="space-y-1.5">
              <label className={`text-[10px] font-extrabold uppercase tracking-wider block transition-colors ${
                isLocked ? "text-gray-300" : "text-slate-400"
              }`}>
                Y Axis (Value Metric)
              </label>
              <select
                disabled={isLocked}
                value={selectedWidget?.yAxis || ""}
                onChange={(e) => onAxisChange("y", e.target.value)}
                className="w-full text-xs rounded-lg border border-slate-200 bg-white p-2 text-slate-700 font-medium focus:outline-none focus:border-violet-500 shadow-xs cursor-pointer disabled:bg-gray-100/50 disabled:text-gray-400"
              >
                {isLocked ? (
                  <option value="">Select chart to configure</option>
                ) : (
                  availableColumns.map((col) => (
                    <option key={col} value={col}>{col}</option>
                  ))
                )}
              </select>
            </div>
          </div>
        </div>

        {/* Universal Toolbox Grid Options Layout — click a tile to drop a new chart onto the canvas */}
        <div>
          <span className="text-xs font-bold text-gray-400 uppercase tracking-wider block mb-2">Chart Toolbox</span>
          <div className="grid grid-cols-2 gap-2 text-xs font-medium text-gray-600">
            <button
              type="button"
              onClick={() => onInsertWidget("bar")}
              className="border border-gray-200 rounded-xl p-3 flex flex-col items-center gap-2 hover:border-violet-300 hover:bg-violet-50/20 cursor-pointer transition"
            >
              <BarChart3 size={20} className="text-violet-600" />
              <span>Bar Chart</span>
            </button>
            <button
              type="button"
              onClick={() => onInsertWidget("line")}
              className="border border-gray-200 rounded-xl p-3 flex flex-col items-center gap-2 hover:border-violet-300 hover:bg-violet-50/20 cursor-pointer transition"
            >
              <LineChart size={20} className="text-blue-600" />
              <span>Line Graph</span>
            </button>
            <button
              type="button"
              onClick={() => onInsertWidget("pie")}
              className="border border-gray-200 rounded-xl p-3 flex flex-col items-center gap-2 hover:border-violet-300 hover:bg-violet-50/20 cursor-pointer transition"
            >
              <PieChart size={20} className="text-emerald-600" />
              <span>Pie Chart</span>
            </button>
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
