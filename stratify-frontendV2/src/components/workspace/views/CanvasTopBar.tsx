import { useState } from "react";
import { ChevronLeft, BarChart3, Table, UserPlus, Save, Printer, Play } from "lucide-react";

interface CanvasTopBarProps {
  projectName: string;
  onBack: () => void;
  onSave: () => void;
}

export default function CanvasTopBar({ projectName, onBack, onSave,}: CanvasTopBarProps) {
  const [activeTab, setActiveTab] = useState<"charts" | "data">("charts");

  return (
    <div className="w-full h-14 bg-white border-b border-gray-200 flex items-center justify-between px-4 shrink-0 select-none">
      
      {/* LEFT SECTION: BACK & TOGGLE TABS */}
      <div className="flex items-center gap-4">
        <button 
          onClick={onBack}
          className="flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-slate-800 transition"
        >
          <ChevronLeft size={18} />
          <span>Back</span>
        </button>

        <div className="h-4 w-px bg-gray-200" />

        {/* Segmented Toggle Control */}
        <div className="bg-slate-100/80 p-0.5 rounded-xl flex items-center border border-slate-200/40">
          <button
            onClick={() => setActiveTab("charts")}
            className={`flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
              activeTab === "charts"
                ? "bg-white text-slate-800 shadow-sm"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            <BarChart3 size={14} />
            <span>Charts</span>
          </button>
          <button
            onClick={() => setActiveTab("data")}
            className={`flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
              activeTab === "data"
                ? "bg-white text-slate-800 shadow-sm"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            <Table size={14} />
            <span>Data</span>
          </button>
        </div>
      </div>

      {/* MIDDLE SECTION: PROJECT TITLE */}
      <div className="absolute left-1/2 -translate-x-1/2 flex items-center gap-3">
        {/* Unsaved Indicator Badge */}
        <div className="bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full flex items-center gap-1.5 text-[11px] font-bold text-amber-600">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
          Unsaved
        </div>
        <h1 className="text-sm font-bold text-slate-700 tracking-wide">
          {projectName.toUpperCase()}
        </h1>
      </div>

      {/* RIGHT SECTION: ACTIONS BUTTONS */}
      <div className="flex items-center gap-2">
        <button className="flex items-center gap-1.5 border border-gray-200 hover:bg-gray-50 text-slate-600 font-medium text-xs px-3 py-2 rounded-xl transition">
          <UserPlus size={14} />
          <span>Invite</span>
        </button>

        <button onClick={onSave} className="flex items-center gap-1.5 bg-violet-600 hover:bg-violet-700 text-white font-semibold text-xs px-4 py-2 rounded-xl shadow-sm transition">
          <Save size={14} />
          <span>Save</span>
        </button>

        <button className="flex items-center gap-1.5 border border-gray-200 hover:bg-gray-50 text-slate-600 font-medium text-xs px-3 py-2 rounded-xl transition">
          <Printer size={14} />
          <span>Print PDF</span>
        </button>

        <button className="flex items-center gap-1.5 border border-gray-200 hover:bg-gray-50 text-slate-600 font-medium text-xs px-3 py-2 rounded-xl transition">
          <Play size={14} className="fill-slate-600/10" />
          <span>Present Mode</span>
        </button>
      </div>

    </div>
  );
}