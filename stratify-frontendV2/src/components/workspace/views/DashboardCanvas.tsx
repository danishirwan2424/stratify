import { useParams, useSearchParams, useLocation } from "react-router-dom";
import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { BarChart3, LineChart, PieChart, Info, AlertCircle, ZoomIn, ZoomOut, Maximize, X } from "lucide-react";

import CanvasTopBar from "./CanvasTopBar";
import CanvasToolsSidebar from "./CanvasToolsSidebar";
import CanvasAICopilot from "./CanvasAICopilot";

import BarChartRender from "./ChartRender/BarChartRender";
import PieChartRender from "./ChartRender/PieChartRender";
import LineChartRender from "./ChartRender/LineChartRender";
import StackedBarChartRender from "./ChartRender/StackedBarChartRender";

import { API_URL } from "../../../config/api";

interface WidgetConfig {
  id: string;
  type: "bar" | "line" | "pie" | "stacked_bar";
  title: string;
  xAxis: string;
  yAxis: string;
  // Only used by type === "stacked_bar": each entry is a numeric measure
  // column that becomes its own stacked layer (multi-field stack model).
  stackFields?: string[];
  position: { x: number; y: number; w: number; h: number };
}

const GRID_SPACING = 24;
const MIN_ZOOM = 0.4;
const MAX_ZOOM = 2;
const ZOOM_STEP = 0.1;

const MIN_WIDGET_W = 14;
const MIN_WIDGET_H = 10;
const MAX_WIDGET_W = 60;
const MAX_WIDGET_H = 45;

function toTitleCase(str: string): string {
  return str
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function getWidgetTitle(widget: WidgetConfig): string {
  if (widget.type === "stacked_bar") {
    if (!widget.xAxis || !widget.stackFields || widget.stackFields.length === 0) return widget.title;
    return `${widget.stackFields.map(toTitleCase).join(" + ")} by ${toTitleCase(widget.xAxis)}`;
  }
  if (!widget.xAxis || !widget.yAxis) return widget.title;
  return `${toTitleCase(widget.yAxis)} by ${toTitleCase(widget.xAxis)}`;
}

function normalizeWidgets(raw: any[]): WidgetConfig[] {
  return raw.map((w, idx) => ({
    id: w.id ?? `widget-${idx}`,
    type: w.type,
    title: getWidgetTitle({ ...w, id: `widget-${idx}`, stackFields: w.stackFields ?? [] }),
    xAxis: w.xAxis,
    yAxis: w.yAxis,
    stackFields: w.stackFields ?? [],
    position: w.position ?? {
      x: 2 + (idx % 2) * 17,
      y: 2 + Math.floor(idx / 2) * 13,
      w: 15,
      h: 11
    }
  }));
}

export default function DashboardCanvas() {
  const { projectId } = useParams<{ projectId: string }>();
  const [searchParams] = useSearchParams();
  const location = useLocation();

  const objective = searchParams.get("objective") || "insights";
  const instructions = searchParams.get("instructions") || "";

  // --- All useState declarations first, so nothing below derives from
  // a variable before it exists (temporal dead zone) ---
  const [widgets, setWidgets] = useState<WidgetConfig[]>([]);
  const [datasetRows, setDatasetRows] = useState<Record<string, any>[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedWidgetId, setSelectedWidgetId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });

  // --- Derived values, now safely after their sources are declared ---
  const selectedWidget = widgets.find((w) => w.id === selectedWidgetId) ?? null;
  const availableColumns = useMemo(
    () => (datasetRows.length > 0 ? Object.keys(datasetRows[0]) : []),
    [datasetRows]
  );
  console.log("datasetRows:", datasetRows);
  console.log("availableColumns:", availableColumns);

  const [projectName, setProjectName] = useState("Untitled Dashboard");

  const viewportRef = useRef<HTMLDivElement>(null);

  const dragState = useRef<{
    id: string;
    startClientX: number;
    startClientY: number;
    startPosX: number;
    startPosY: number;
  } | null>(null);

  const resizeState = useRef<{
    id: string;
    startClientX: number;
    startClientY: number;
    startW: number;
    startH: number;
  } | null>(null);

  useEffect(() => {
    async function loadCanvasData() {
      if (!projectId) return;

      const cachedSessionRaw = localStorage.getItem(`analytics_state_${projectId}`);

      if (cachedSessionRaw) {
  try {
    const sessionBackup = JSON.parse(cachedSessionRaw);
    setWidgets(normalizeWidgets(sessionBackup.widgets));
    setDatasetRows(sessionBackup.rows ?? []);
    if (sessionBackup.projectName) setProjectName(sessionBackup.projectName); // ADD THIS
    setLoading(false);
    return;
  } catch (e) {
    console.error("Failed to parse local storage sync data:", e);
  }
}

      setLoading(true);

      const handleStorageChange = async (e: StorageEvent) => {
  if (e.key === `analytics_state_${projectId}` && e.newValue) {
    try {
      const freshData = JSON.parse(e.newValue);
      setWidgets(normalizeWidgets(freshData.widgets));
      setDatasetRows(freshData.rows ?? []);
      if (freshData.projectName) setProjectName(freshData.projectName); // ADD THIS
      setLoading(false);
      window.removeEventListener("storage", handleStorageChange);
    } catch (err) {
      console.error("Error unpacking live streamed data packet:", err);
    }
  }
};

      window.addEventListener("storage", handleStorageChange);

      const fallbackTimeout = setTimeout(async () => {
        if (localStorage.getItem(`analytics_state_${projectId}`)) return;

        try {
          console.log("Live stream timed out. Falling back to primary node database endpoints...");

          const layoutRes = await fetch(`${API_URL}/api/projects/${projectId}/layout`);
          const datasetRes = await fetch(`${API_URL}/api/projects/${projectId}/datasets`);

          if (layoutRes.ok && datasetRes.ok) {
            const layoutData = await layoutRes.json();
            const datasetData = await datasetRes.json();
            setWidgets(normalizeWidgets(layoutData.widgets));
            setDatasetRows(datasetData.rows ?? []);
            if (layoutData.projectName) setProjectName(layoutData.projectName);
            setLoading(false);
          } else {
            throw new Error("Failed to synchronize layout maps or dataset rows.");
          }
        } catch (err) {
          console.error("Pipeline Sync Error:", err);
          setError("Failed to load dashboard data");
          setLoading(false);
        }
      }, 5000);

      return () => {
        window.removeEventListener("storage", handleStorageChange);
        clearTimeout(fallbackTimeout);
      };
    }

    loadCanvasData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);




  // ---------- Save Dashboard ----------
const handleSaveDashboard = async () => {
  try {
    const response = await fetch(`${API_URL}/api/dashboard/save`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        projectId,
        widgets,
        zoom,
        pan,
      }),
    });

    if (!response.ok) {
      throw new Error("Failed to save dashboard");
    }

    const data = await response.json();

    if (import.meta.env.DEV) {
      console.log("Dashboard saved:", data);
    }

  } catch (err) {
    if (import.meta.env.DEV) {
      console.error(err);
    }
  }
};

  // ---------- Zoom handling ----------

  const clampZoom = (value: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value));

  const zoomIn = useCallback(() => setZoom((z) => clampZoom(parseFloat((z + ZOOM_STEP).toFixed(2)))), []);
  const zoomOut = useCallback(() => setZoom((z) => clampZoom(parseFloat((z - ZOOM_STEP).toFixed(2)))), []);
  const resetZoom = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      setZoom((z) => clampZoom(parseFloat((z - e.deltaY * 0.001).toFixed(2))));
    };

    viewport.addEventListener("wheel", onWheel, { passive: false });
    return () => viewport.removeEventListener("wheel", onWheel);
  }, []);

  // ---------- Axis configuration (driven by sidebar selection) ----------

  const handleAxisChange = useCallback((axis: "x" | "y", value: string) => {
    if (!selectedWidgetId) return;
    setWidgets((prev) =>
      prev.map((w) =>
        w.id === selectedWidgetId
          ? { ...w, xAxis: axis === "x" ? value : w.xAxis, yAxis: axis === "y" ? value : w.yAxis }
          : w
      )
    );
  }, [selectedWidgetId]);

  // ---------- Stack fields configuration (stacked_bar widgets only, driven
  // by the sidebar's multi-field stack list) ----------

  const handleStackFieldsChange = useCallback((fields: string[]) => {
    if (!selectedWidgetId) return;
    setWidgets((prev) =>
      prev.map((w) =>
        w.id === selectedWidgetId ? { ...w, stackFields: fields } : w
      )
    );
  }, [selectedWidgetId]);

  // ---------- Widget insertion (driven by sidebar Chart Toolbox) ----------

  const handleInsertWidget = useCallback((type: "bar" | "line" | "pie" | "stacked_bar") => {
    const typeLabel = type === "bar" ? "Bar Chart" : type === "line" ? "Line Graph" : type === "pie" ? "Pie Chart" : "Stacked Bar Chart";
    const newId = `widget-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    setWidgets((prev) => {
      const idx = prev.length;
      const defaultXAxis = availableColumns[0] ?? "";
      const defaultYAxis = availableColumns[1] ?? availableColumns[0] ?? "";

      const newWidget: WidgetConfig = {
        id: newId,
        type,
        title: `New ${typeLabel}`,
        xAxis: defaultXAxis,
        yAxis: type === "stacked_bar" ? "" : defaultYAxis,
        stackFields: type === "stacked_bar" ? [] : undefined,
        position: {
          x: 2 + (idx % 2) * 17,
          y: 2 + Math.floor(idx / 2) * 13,
          w: 15,
          h: 11
        }
      };

      return [...prev, newWidget];
    });

    setSelectedWidgetId(newId);
  }, [availableColumns]);

  const handleRemoveWidget = useCallback((widgetId: string) => {
    setWidgets((prev) => prev.filter((w) => w.id !== widgetId));
    setSelectedWidgetId((prevSelected) => (prevSelected === widgetId ? null : prevSelected));
  }, []);

  // ---------- Widget drag handling ----------

  const handleWidgetPointerDown = useCallback(
    (e: React.PointerEvent, widget: WidgetConfig) => {
      const target = e.target as HTMLElement;
      if (target.closest("[data-no-drag]")) return;

      e.preventDefault();
      (e.target as HTMLElement).setPointerCapture(e.pointerId);

      dragState.current = {
        id: widget.id,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startPosX: widget.position.x,
        startPosY: widget.position.y
      };
    },
    []
  );

  const handleWidgetResizeStart = useCallback(
    (e: React.PointerEvent, widget: WidgetConfig) => {
      e.preventDefault();
      e.stopPropagation();
      (e.target as HTMLElement).setPointerCapture(e.pointerId);

      resizeState.current = {
        id: widget.id,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startW: widget.position.w,
        startH: widget.position.h
      };
    },
    []
  );

  const handleWidgetPointerMove = useCallback(
    (e: React.PointerEvent) => {
      const resize = resizeState.current;
      if (resize) {
        const dwPx = (e.clientX - resize.startClientX) / zoom;
        const dhPx = (e.clientY - resize.startClientY) / zoom;
        const dwUnits = dwPx / GRID_SPACING;
        const dhUnits = dhPx / GRID_SPACING;

        setWidgets((prev) =>
          prev.map((w) =>
            w.id === resize.id
              ? {
                  ...w,
                  position: {
                    ...w.position,
                    w: Math.min(MAX_WIDGET_W, Math.max(MIN_WIDGET_W, resize.startW + dwUnits)),
                    h: Math.min(MAX_WIDGET_H, Math.max(MIN_WIDGET_H, resize.startH + dhUnits))
                  }
                }
              : w
          )
        );
        return;
      }

      const drag = dragState.current;
      if (!drag) return;

      const dxPx = (e.clientX - drag.startClientX) / zoom;
      const dyPx = (e.clientY - drag.startClientY) / zoom;
      const dxUnits = dxPx / GRID_SPACING;
      const dyUnits = dyPx / GRID_SPACING;

      setWidgets((prev) =>
        prev.map((w) =>
          w.id === drag.id
            ? {
                ...w,
                position: {
                  ...w.position,
                  x: Math.max(0, drag.startPosX + dxUnits),
                  y: Math.max(0, drag.startPosY + dyUnits)
                }
              }
            : w
        )
      );
    },
    [zoom]
  );

  const handleWidgetPointerUp = useCallback((e: React.PointerEvent) => {
    if (dragState.current || resizeState.current) {
      (e.target as HTMLElement).releasePointerCapture?.(e.pointerId);
    }
    dragState.current = null;
    resizeState.current = null;
  }, []);

  return (
    <div className="h-screen w-screen flex flex-col bg-slate-50 overflow-hidden font-sans">

      <CanvasTopBar
          projectName={projectName}
          onBack={() => window.close()}
          onSave={handleSaveDashboard}
      />

      <div className="flex flex-1 overflow-hidden">

        <CanvasToolsSidebar
          projectId={projectId}
          selectedWidget={selectedWidget}
          availableColumns={availableColumns}
          onAxisChange={handleAxisChange}
          onStackFieldsChange={handleStackFieldsChange}
          onInsertWidget={handleInsertWidget}
        />

        <div className="flex-1 overflow-hidden flex flex-col min-w-0 relative">

          <div className="absolute top-4 left-4 z-10 shrink-0 pointer-events-auto flex items-center gap-2">
            <p className="text-xs text-slate-500 font-mono bg-white/90 backdrop-blur px-3 py-1.5 rounded-xl border border-slate-200/80 shadow-sm flex items-center gap-1.5">
              <span className={`h-2 w-2 rounded-full ${error ? 'bg-amber-500' : 'bg-emerald-500 animate-pulse'}`} />
              Objective: <span className="text-violet-600 font-semibold">{objective}</span>
              {instructions && <span className="text-slate-300 mx-2">|</span>}
              {instructions && <span className="text-slate-500">Instructions: {instructions}</span>}
              {error && <span className="text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded ml-2 text-[10px] border border-amber-200">No Analyzed Data</span>}
            </p>
          </div>

          <div className="absolute top-4 right-4 z-10 flex items-center gap-1 bg-white/90 backdrop-blur px-1.5 py-1.5 rounded-xl border border-slate-200/80 shadow-sm">
            <button
              onClick={zoomOut}
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-700 transition"
              title="Zoom out"
            >
              <ZoomOut size={14} />
            </button>
            <span className="text-[11px] font-mono text-slate-500 w-10 text-center select-none">
              {Math.round(zoom * 100)}%
            </span>
            <button
              onClick={zoomIn}
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-700 transition"
              title="Zoom in"
            >
              <ZoomIn size={14} />
            </button>
            <div className="w-px h-4 bg-slate-200 mx-0.5" />
            <button
              onClick={resetZoom}
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-700 transition"
              title="Reset view"
            >
              <Maximize size={14} />
            </button>
          </div>

          <div
            ref={viewportRef}
            className="flex-1 w-full h-full relative overflow-auto p-4"
            onClick={() => setSelectedWidgetId(null)}
            style={{
              backgroundImage: `
                linear-gradient(to right, rgba(148, 163, 184, 0.1) 1px, transparent 1px),
                linear-gradient(to bottom, rgba(148, 163, 184, 0.1) 1px, transparent 1px)
              `,
              backgroundSize: `${24 * zoom}px ${24 * zoom}px`,
              backgroundColor: '#f8fafc'
            }}
          >
            {loading ? (
              <div className="absolute inset-0 flex items-center justify-center bg-slate-50/50 backdrop-blur-sm z-20">
                <div className="flex flex-col items-center gap-2">
                  <div className="w-8 h-8 border-4 border-violet-600 border-t-transparent rounded-full animate-spin" />
                  <span className="text-xs font-semibold text-slate-500 font-mono">Parsing relational data arrays...</span>
                </div>
              </div>
            ) : (
              <div
                className="relative"
                style={{
                  transform: `scale(${zoom}) translate(${pan.x}px, ${pan.y}px)`,
                  transformOrigin: "0 0",
                  width: "3000px",
                  height: "2000px"
                }}
              >
                {widgets.map((widget) => {
                  return (
                    <div
                      key={widget.id}
                      onPointerMove={handleWidgetPointerMove}
                      onPointerUp={handleWidgetPointerUp}
                      onClick={(e) => {e.stopPropagation();setSelectedWidgetId(widget.id);}}
                      className={`absolute bg-white rounded-2xl border shadow-sm flex flex-col overflow-hidden hover:border-slate-300 hover:shadow-md transition group ${
                        selectedWidgetId === widget.id ? "border-violet-400 ring-2 ring-violet-100" : "border-slate-200/90"
                      }`}
                      style={{
                        left: widget.position.x * GRID_SPACING,
                        top: widget.position.y * GRID_SPACING,
                        width: widget.position.w * GRID_SPACING,
                        height: widget.position.h * GRID_SPACING,
                      }}
                    >
                      <div
                        onPointerDown={(e) => handleWidgetPointerDown(e, widget)}
                        className="px-4 py-3 border-b border-slate-100 flex items-center justify-between bg-slate-50/40 shrink-0 cursor-grab active:cursor-grabbing select-none"
                      >
                        <div className="flex items-center gap-2">
                          {widget.type === "bar" && <BarChart3 size={15} className="text-violet-500" />}
                          {widget.type === "line" && <LineChart size={15} className="text-blue-500" />}
                          {widget.type === "pie" && <PieChart size={15} 
                          className="text-emerald-500" />}
                          {widget.type === "stacked_bar" && <BarChart3 size={15} className="text-sky-500 transform rotate-90" />}
                          <span className="text-xs font-bold text-slate-700 truncate max-w-[220px]">
                            {getWidgetTitle(widget)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Info data-no-drag size={13} className="text-slate-300 hover:text-slate-500 cursor-pointer" />
                          <button
                            type="button"
                            data-no-drag
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveWidget(widget.id);
                            }}
                            title="Remove chart"
                            className="p-0.5 rounded-md text-slate-300 hover:text-red-500 hover:bg-red-50 transition"
                          >
                            <X size={13} />
                          </button>
                        </div>
                      </div>

                      <div className="flex-1 min-h-0 w-full relative bg-white">
                        {datasetRows.length === 0 ? (
                          <div className="flex flex-col items-center justify-center gap-1.5 text-slate-400 h-full w-full">
                            <AlertCircle size={20} className="text-slate-300" />
                            <span className="text-[11px] font-medium font-mono">No record matching keys found</span>
                          </div>
                        ) : (
                          <>
                            {widget.type === "bar" && (
                              <BarChartRender
                                datasetRows={datasetRows}
                                xAxis={widget.xAxis}
                                yAxis={widget.yAxis}
                              />
                            )}

                            {widget.type === "line" && (
                              <LineChartRender
                                datasetRows={datasetRows}
                                xAxis={widget.xAxis}
                                yAxis={widget.yAxis}
                              />
                            )}

                            {widget.type === "pie" && (
                              <PieChartRender
                                datasetRows={datasetRows}
                                xAxis={widget.xAxis}
                                yAxis={widget.yAxis}
                              />
                            )}
                            {widget.type === "stacked_bar" && (
                              <StackedBarChartRender
                                datasetRows={datasetRows}
                                xAxis={widget.xAxis}
                                stackFields={widget.stackFields ?? []}
                              />
                            )}
                          </>
                        )}
                      </div>

                      <div
                        data-no-drag
                        onPointerDown={(e) => handleWidgetResizeStart(e, widget)}
                        className="absolute bottom-1 right-1 w-4 h-4 cursor-nwse-resize flex items-end justify-end opacity-0 group-hover:opacity-100 transition-opacity z-10"
                        title="Drag to resize"
                      >
                        <svg width="10" height="10" viewBox="0 0 10 10" className="text-slate-300">
                          <circle cx="8" cy="2" r="1" fill="currentColor" />
                          <circle cx="8" cy="8" r="1" fill="currentColor" />
                          <circle cx="2" cy="8" r="1" fill="currentColor" />
                          <circle cx="5" cy="5" r="1" fill="currentColor" />
                          <circle cx="5" cy="8" r="1" fill="currentColor" />
                          <circle cx="8" cy="5" r="1" fill="currentColor" />
                        </svg>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

        </div>

        <CanvasAICopilot objective={objective} />

      </div>
    </div>
  );
}
