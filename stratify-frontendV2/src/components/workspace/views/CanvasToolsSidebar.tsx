import { useState } from "react";
import { BarChart3, LineChart, PieChart, SlidersHorizontal, LayoutGrid, Folder, ShieldCheck, Lock, Plus, X as XIcon, Layers } from "lucide-react";

import { getSegmentColor } from "./stackChartColors";

interface WidgetConfig {
  id: string;
  type: "bar" | "line" | "pie" | "stacked_bar";
  title: string;
  xAxis: string;
  yAxis: string;
  stackFields?: string[]; 
  position: { x: number; y: number; w: number; h: number };
}

interface CanvasToolsSidebarProps {
  projectId: string | undefined;
  selectedWidget: WidgetConfig | null;
  availableColumns: string[];
  onAxisChange: (axis: "x" | "y", value: string) => void;
  onStackFieldsChange: (fields: string[]) => void;
  onInsertWidget: (type: "bar" | "line" | "pie" | "stacked_bar") => void;
}

export default function CanvasToolsSidebar({
  projectId,
  selectedWidget,
  availableColumns,
  onAxisChange,
  onStackFieldsChange,
  onInsertWidget,
}: CanvasToolsSidebarProps) {

  const isLocked = !selectedWidget;
  const isStacked = !isLocked && selectedWidget.type === "stacked_bar";

  // Local placeholder for the "add a field" dropdown, reset after each pick
  const [pendingField, setPendingField] = useState("");

  const currentStackFields = selectedWidget?.stackFields ?? [];

  // Anything not already added, and not the x-axis itself, is fair game to add next
  const addableColumns = availableColumns.filter(
    (col) => col !== selectedWidget?.xAxis && !currentStackFields.includes(col)
  );

  const handleAddField = (value: string) => {
    if (!value) return;
    onStackFieldsChange([...currentStackFields, value]);
    setPendingField("");
  };

  const handleRemoveField = (field: string) => {
    onStackFieldsChange(currentStackFields.filter((f) => f !== field));
  };

  return (
    <div className="w-64 bg-white border-r border-slate-200/80 flex flex-col justify-between shrink-0 h-full select-none font-sans antialiased">

      {/* 🧾 INTERNAL WRAPPER SCROLLBODY CONTAINING SECTIONS */}
      <div className="flex-1 divide-y divide-slate-100 overflow-y-auto custom-scrollbar">

        {/* SECTION 1: CONTEXT SCOPE METADATA HEADER */}
        <div className="p-5 space-y-2.5 bg-slate-50/30">
          <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            <Folder size={12} className="text-slate-400" />
            <span>Workspace Context</span>
          </div>
          <div className="flex items-center justify-between bg-white px-3 py-2 rounded-xl border border-slate-200/60 shadow-xs">
            <span className="text-xs font-semibold text-slate-700 truncate max-w-[130px]">
              Project ID Matrix
            </span>
            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200/40">
              #{projectId || "N/A"}
            </span>
          </div>
        </div>

        {/* SECTION 2: AXIS TUNING SYSTEM (DYNAMIC COMPONENT MAPPING CONTROL) */}
        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              <SlidersHorizontal size={12} className={isLocked ? "text-slate-300" : "text-violet-500"} />
              <span>Axis Mapping Engine</span>
            </div>

            {/* Elegant Status Badge Badge replacing red validation banners */}
            <div className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-medium tracking-wide transition-all ${
              isLocked
                ? "bg-slate-100 text-slate-400 border border-slate-200/30"
                : "bg-emerald-50 text-emerald-700 border border-emerald-100"
            }`}>
              {isLocked ? <Lock size={10} /> : <ShieldCheck size={10} />}
              <span>{isLocked ? "Locked" : "Active"}</span>
            </div>
          </div>

          {/* Core Configuration Panel Body Matrix */}
          <div className={`space-y-4 transition-all duration-300 ${isLocked ? "opacity-45 pointer-events-none" : "opacity-100"}`}>

            {/* Segment Subtitle Block */}
            <div className="bg-slate-50 border border-slate-100 px-3 py-2.5 rounded-xl flex items-center gap-2">
              {!isLocked && selectedWidget.type === "bar" && <BarChart3 size={15} className="text-violet-500" />}
              {!isLocked && selectedWidget.type === "line" && <LineChart size={15} className="text-blue-500" />}
              {!isLocked && selectedWidget.type === "pie" && <PieChart size={15} className="text-emerald-500" />}
              {!isLocked && selectedWidget.type === "stacked_bar" && <BarChart3 size={15} className="text-sky-500 transform rotate-90" />}
              <span className="text-xs font-bold text-slate-700">
                {isLocked ? "Select Chart to Configure" : `${selectedWidget.type.toUpperCase()} Schema Blueprint`}
              </span>
            </div>

            {/* X-Axis Setup Dropdown -- shared by every chart type, including stacked bar */}
            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wide block">
                X Axis (Categorical Field)
              </label>
              <select
                disabled={isLocked}
                value={selectedWidget?.xAxis || ""}
                onChange={(e) => onAxisChange("x", e.target.value)}
                className="w-full text-xs rounded-xl border border-slate-200 bg-white p-2.5 text-slate-700 font-medium transition-all focus:outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/10 shadow-xs cursor-pointer disabled:bg-slate-50/50 disabled:text-slate-400 disabled:border-slate-200/60 disabled:cursor-not-allowed"
              >
                {isLocked ? (
                  <option value="">Awaiting active component asset selection...</option>
                ) : (
                  availableColumns.map((col) => (
                    <option key={col} value={col}>{col}</option>
                  ))
                )}
              </select>
            </div>

            {/* Y-Axis Setup Dropdown -- hidden for stacked_bar, which uses the
                multi-field stack list below instead of a single Y axis */}
            {!isStacked && (
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wide block">
                  Y Axis (Numerical Value)
                </label>
                <select
                  disabled={isLocked}
                  value={selectedWidget?.yAxis || ""}
                  onChange={(e) => onAxisChange("y", e.target.value)}
                  className="w-full text-xs rounded-xl border border-slate-200 bg-white p-2.5 text-slate-700 font-medium transition-all focus:outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/10 shadow-xs cursor-pointer disabled:bg-slate-50/50 disabled:text-slate-400 disabled:border-slate-200/60 disabled:cursor-not-allowed"
                >
                  {isLocked ? (
                    <option value="">Awaiting active component asset selection...</option>
                  ) : (
                    availableColumns.map((col) => (
                      <option key={col} value={col}>{col}</option>
                    ))
                  )}
                </select>
              </div>
            )}

            {/* 🔥 Stack Fields manager: add as many measure columns as wanted,
                each one becomes its own stacked layer. Each chip's dot is
                colored to match its segment in the chart 1:1 (same index
                into the shared stackChartColors palette). */}
            {isStacked && (
              <div className="space-y-2 pt-1 border-t border-dashed border-slate-100 animate-fadeIn">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-bold text-sky-600 uppercase tracking-wide flex items-center gap-1.5">
                    <Layers size={11} />
                    Stack Fields ({currentStackFields.length})
                  </label>
                </div>

                {/* Chips list of currently stacked fields, each removable,
                    each labeled with its chart segment color */}
                {currentStackFields.length > 0 && (
                  <div className="space-y-1.5">
                    {currentStackFields.map((field, index) => {
                      const swatch = getSegmentColor(index);
                      return (
                        <div
                          key={field}
                          className="flex items-center justify-between bg-slate-50/60 border rounded-lg px-2.5 py-1.5"
                          style={{ borderColor: `${swatch}33` }}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-3 h-3 rounded-full shrink-0 ring-2 ring-white shadow-sm"
                              style={{ backgroundColor: swatch }}
                              title={`Segment color for ${field}`}
                            />
                            <span className="text-xs font-medium text-slate-700 truncate">{field}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveField(field)}
                            title="Remove field"
                            className="p-0.5 rounded-md text-slate-300 hover:text-red-500 hover:bg-red-50 transition shrink-0"
                          >
                            <XIcon size={12} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                {currentStackFields.length === 0 && (
                  <p className="text-[11px] text-slate-400 italic px-1">
                    No fields yet -- add at least one below.
                  </p>
                )}

                {/* Add-field dropdown; picking a value appends it and resets.
                    Swatch previews the color the next added field will get. */}
                {addableColumns.length > 0 ? (
                  <div className="flex items-center gap-1.5">
                    <span
                      className="w-3 h-3 rounded-full shrink-0 ring-2 ring-white shadow-sm border border-dashed border-slate-300"
                      style={{ backgroundColor: getSegmentColor(currentStackFields.length) }}
                      title="Color the next field will receive"
                    />
                    <select
                      value={pendingField}
                      onChange={(e) => handleAddField(e.target.value)}
                      className="flex-1 text-xs rounded-xl border border-sky-200 bg-sky-50/10 p-2.5 text-slate-700 font-medium transition-all focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/10 shadow-xs cursor-pointer"
                    >
                      <option value="">-- Add a Stack Field --</option>
                      {addableColumns.map((col) => (
                        <option key={col} value={col}>{col}</option>
                      ))}
                    </select>
                    <Plus size={14} className="text-sky-500 shrink-0" />
                  </div>
                ) : (
                  <p className="text-[10px] text-slate-400 italic px-1">
                    All available columns are already added.
                  </p>
                )}
              </div>
            )}

          </div>
        </div>

        {/* SECTION 3: COMPONENT STRUCTURAL TOOLBOX INSIGHT GENERATORS */}
        <div className="p-5 space-y-3.5">
          <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            <LayoutGrid size={12} className="text-slate-400" />
            <span>Chart Component Toolkit</span>
          </div>

          <div className="grid grid-cols-1 gap-2 text-xs font-semibold text-slate-700">
            {/* Bar Card Element */}
            <button
              type="button"
              onClick={() => onInsertWidget("bar")}
              className="w-full border border-slate-200/70 bg-white hover:bg-slate-50/50 rounded-xl p-3 flex items-center justify-between hover:-translate-y-0.5 shadow-xs hover:shadow-xs transition-all duration-200 cursor-pointer group"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-violet-50 text-violet-600 transition group-hover:bg-violet-100/70">
                  <BarChart3 size={16} />
                </div>
                <span>Discrete Column Bar</span>
              </div>
              <span className="text-[10px] text-slate-400 font-mono opacity-0 group-hover:opacity-100 transition-opacity">Add +</span>
            </button>

            {/* Stacked Bar Card Element */}
            <button
              type="button"
              onClick={() => onInsertWidget("stacked_bar")}
              className="w-full border border-slate-200/70 bg-white hover:bg-slate-50/50 rounded-xl p-3 flex items-center justify-between hover:-translate-y-0.5 shadow-xs hover:shadow-xs transition-all duration-200 cursor-pointer group"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-sky-50 text-sky-600 transition group-hover:bg-sky-100/70">
                  <BarChart3 size={16} className="transform rotate-90" />
                </div>
                <span>Segmented Stacked Bar</span>
              </div>
              <span className="text-[10px] text-slate-400 font-mono opacity-0 group-hover:opacity-100 transition-opacity">Add +</span>
            </button>

            {/* Line Card Element */}
            <button
              type="button"
              onClick={() => onInsertWidget("line")}
              className="w-full border border-slate-200/70 bg-white hover:bg-slate-50/50 rounded-xl p-3 flex items-center justify-between hover:-translate-y-0.5 shadow-xs hover:shadow-xs transition-all duration-200 cursor-pointer group"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-blue-50 text-blue-600 transition group-hover:bg-blue-100/70">
                  <LineChart size={16} />
                </div>
                <span>Sequential Trend Line</span>
              </div>
              <span className="text-[10px] text-slate-400 font-mono opacity-0 group-hover:opacity-100 transition-opacity">Add +</span>
            </button>

            {/* Pie Card Element */}
            <button
              type="button"
              onClick={() => onInsertWidget("pie")}
              className="w-full border border-slate-200/70 bg-white hover:bg-slate-50/50 rounded-xl p-3 flex items-center justify-between hover:-translate-y-0.5 shadow-xs hover:shadow-xs transition-all duration-200 cursor-pointer group"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-emerald-50 text-emerald-600 transition group-hover:bg-emerald-100/70">
                  <PieChart size={16} />
                </div>
                <span>Composition Share Pie</span>
              </div>
              <span className="text-[10px] text-slate-400 font-mono opacity-0 group-hover:opacity-100 transition-opacity">Add +</span>
            </button>
          </div>
        </div>
      </div>

      {/* 🏁 BOTTOM EXECUTIVE FOOTER BRAND CTA BUTTON BLOCK */}
      <div className="p-4 bg-slate-50/60 border-t border-slate-200/80">
        <button className="w-full bg-slate-900 hover:bg-slate-800 text-white rounded-xl py-2.5 text-xs font-bold transition shadow-sm hover:shadow-md cursor-pointer active:scale-[0.98]">
          Export Analytical Report
        </button>
      </div>
    </div>
  );
}
