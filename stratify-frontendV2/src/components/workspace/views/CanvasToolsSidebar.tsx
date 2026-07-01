import { LayoutGrid, Layers, Settings, BarChart3, LineChart, PieChart, Plus } from "lucide-react";

interface CanvasToolsSidebarProps {
  projectId: string | undefined;
}

export default function CanvasToolsSidebar({ projectId }: CanvasToolsSidebarProps) {
  return (
    <div className="w-64 bg-white border-r border-gray-200 flex flex-col justify-between shrink-0 select-none">
      <div className="p-5 space-y-6">
        <div>
          <span className="text-xs font-bold text-gray-400 uppercase tracking-wider block">Project Scope</span>
          <h2 className="text-sm font-semibold text-gray-800 mt-1 truncate bg-gray-50 px-2 py-1.5 rounded-lg border border-gray-100">
            Project #{projectId}
          </h2>
        </div>

        <div className="space-y-4">
          <div>
            <span className="text-xs font-bold text-gray-400 uppercase tracking-wider block mb-2">Canvas Elements</span>
            <div className="space-y-1">
              <button className="w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-violet-700 bg-violet-50 rounded-xl transition">
                <LayoutGrid size={18} /> Layout Grid
              </button>
              <button className="w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl transition">
                <Layers size={18} /> Managed Datasets
              </button>
              <button className="w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-xl transition">
                <Settings size={18} /> Execution Settings
              </button>
            </div>
          </div>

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
      </div>

      <div className="p-4 bg-gray-50 border-t">
        <button className="w-full bg-gray-900 hover:bg-gray-800 text-white font-medium rounded-xl py-2.5 flex items-center justify-center gap-2 text-sm shadow-sm transition-all active:scale-[0.98]">
          <Plus size={16} /> Add Custom Widget
        </button>
      </div>
    </div>
  );
}