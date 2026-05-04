import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import DashboardRenderer from "../../components/dashboard/DashboardRenderer";
import TopBar from "../layout/TopBar";
import ChatbotPanel from "../../components/ai/ChatBotPanel";
import ToolsPanel from "../../components/workspace/ToolsPanel";
import DataTable from "../../components/dashboard/DataTable";
import { AlertCircle, BarChart2, Check, Loader2, Pencil, Save, Table2 } from "lucide-react";
import { validateChartConfig } from "./validators/chartValidator";

// ─── Types ────────────────────────────────────────────────────────────────────

export type Chart = {
  type: string;
  metric?: string;
  title?: string;
  [key: string]: unknown;
};

export type Dashboard = {
  id?: number | string;
  dataset_id?: number;
  dashboard_id?: number | string;
  charts: Chart[];
  data: unknown[];
};

export type Action =
  | { action: "add_chart"; chart: Chart }
  | { action: "add_kpi"; metric: string }
  | { action: "update_chart_type"; chart_type: string }
  | { action: "remove_last_chart" };

type FetchState = "loading" | "idle" | "error";
type SaveState = "idle" | "saving" | "saved" | "error";

// ─── Loading screen ───────────────────────────────────────────────────────────

function LoadingScreen() {
  return (
    <div className="h-screen flex flex-col items-center justify-center gap-3 bg-gray-50">
      <Loader2 size={28} className="text-indigo-500 animate-spin" />
      <p className="text-sm text-gray-500 font-medium">Loading dashboard…</p>
    </div>
  );
}

// ─── Error screen ─────────────────────────────────────────────────────────────

function ErrorScreen({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="h-screen flex flex-col items-center justify-center gap-4 bg-gray-50">
      <div className="w-12 h-12 rounded-2xl bg-red-50 border border-red-100 flex items-center justify-center">
        <AlertCircle size={20} className="text-red-500" />
      </div>
      <div className="text-center">
        <p className="text-sm font-semibold text-gray-800">Failed to load dashboard</p>
        <p className="text-xs text-gray-400 mt-1">Check your connection and try again.</p>
      </div>
      <button
        onClick={onRetry}
        className="px-4 py-2 bg-indigo-600 text-white text-xs font-semibold rounded-lg hover:bg-indigo-700 transition-colors"
      >
        Retry
      </button>
    </div>
  );
}

// ─── Editable title ───────────────────────────────────────────────────────────

function EditableTitle({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);

  const commit = () => {
    const trimmed = draft.trim() || "Untitled Dashboard";
    onChange(trimmed);
    setDraft(trimmed);
    setEditing(false);
  };

  useEffect(() => {
    if (editing) inputRef.current?.select();
  }, [editing]);

  // Keep draft in sync when value changes externally
  useEffect(() => {
    if (!editing) setDraft(value);
  }, [value, editing]);

  if (editing) {
    return (
      <input
        ref={inputRef}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
          if (e.key === "Escape") {
            setDraft(value);
            setEditing(false);
          }
        }}
        className="text-xs font-semibold text-gray-700 bg-gray-100 border border-indigo-300 rounded px-2 py-0.5 outline-none focus:ring-2 focus:ring-indigo-300 w-48"
      />
    );
  }

  return (
    <button
      onClick={() => {
        setDraft(value);
        setEditing(true);
      }}
      className="flex items-center gap-1.5 text-xs font-semibold text-gray-700 hover:text-indigo-600 group transition-colors"
    >
      {value}
      <Pencil size={11} className="opacity-0 group-hover:opacity-50 transition-opacity" />
    </button>
  );
}

// ─── Save button ──────────────────────────────────────────────────────────────

function SaveButton({
  dashboard,
  title,
  id,
  isDirty,
  onSaved,
}: {
  dashboard: Dashboard | null;
  title: string;
  id: string | undefined;
  isDirty: boolean;
  onSaved: () => void;
}) {
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleSave = async () => {
    if (!dashboard || !id || saveState === "saving") return;
    setSaveState("saving");
    try {
      const res = await fetch(`http://127.0.0.1:8000/dashboards/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        // Include the title in the save payload
        body: JSON.stringify({ dashboard, title }),
      });
      if (!res.ok) throw new Error();
      setSaveState("saved");
      onSaved();
    } catch {
      setSaveState("error");
    } finally {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setSaveState("idle"), 2500);
    }
  };

  // Cleanup timer on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const isSaved = saveState === "saved";
  const isError = saveState === "error";
  const isSaving = saveState === "saving";

  return (
    <button
      onClick={handleSave}
      disabled={isSaving || (!isDirty && saveState === "idle")}
      className={[
        "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all active:scale-95",
        isSaved
          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
          : isError
          ? "bg-red-50 text-red-600 border-red-200"
          : isDirty
          ? "bg-indigo-600 text-white border-indigo-600 hover:bg-indigo-700"
          : "bg-white text-gray-300 border-gray-200 cursor-not-allowed",
      ].join(" ")}
    >
      {isSaving ? (
        <Loader2 size={12} className="animate-spin" />
      ) : isSaved ? (
        <Check size={12} />
      ) : (
        <Save size={12} />
      )}
      {isSaving ? "Saving…" : isSaved ? "Saved" : isError ? "Failed — retry" : "Save"}
    </button>
  );
}

// ─── Chart validation ─────────────────────────────────────────────────────────

function validateChart(chart: Chart, data: unknown[]): Chart {
  if (!data || data.length === 0) return chart;

  const firstRow = data[0];
  if (typeof firstRow !== "object" || firstRow === null) return chart;

  const columns = Object.keys(firstRow as Record<string, unknown>);

  const isNumericColumn = (col: string): boolean => {
    let valid = 0;
    let total = 0;
    for (let i = 0; i < Math.min(15, data.length); i++) {
      const row = data[i] as Record<string, unknown>;
      const val = row[col];
      if (val !== null && val !== "") {
        total++;
        if (!isNaN(parseFloat(String(val)))) valid++;
      }
    }
    if (total === 0) return false;
    return valid / total > 0.4;
  };

  const numericCols = columns.filter(isNumericColumn);
  const textCols = columns.filter((col) => !isNumericColumn(col));

  // No numeric columns at all → fallback to a basic bar chart
  if (numericCols.length === 0) {
    return {
      type: "bar_chart",
      x: columns[0],
      y: columns[1] ?? columns[0],
      title: chart.title ?? "Auto-generated chart",
    };
  }

  // Scatter chart
  if (chart.type === "scatter_chart") {
    return {
      ...chart,
      x: numericCols.includes(String(chart.x)) ? chart.x : numericCols[0],
      y: numericCols.includes(String(chart.y)) ? chart.y : numericCols[1] ?? numericCols[0],
    };
  }

  // Pie chart
  if (chart.type === "pie_chart" || chart.type === "donut_chart") {
    return {
      ...chart,
      x: columns.includes(String(chart.x))
        ? chart.x
        : textCols[0] ?? columns[0],
      y: numericCols.includes(String(chart.y))
        ? chart.y
        : numericCols[0],
    };
  }

  // Area chart
  if (chart.type === "area_chart") {
    return {
      ...chart,
      x: columns.includes(String(chart.x))
        ? chart.x
        : textCols[0] ?? columns[0],
      y: numericCols.includes(String(chart.y))
        ? chart.y
        : numericCols[0],
    };
  }

  // Bar chart
  if (chart.type === "bar_chart") {
    return {
      ...chart,
      x: columns.includes(String(chart.x)) ? chart.x : textCols[0] ?? columns[0],
      y: numericCols.includes(String(chart.y)) ? chart.y : numericCols[0],
    };
  }

  // Line chart
  if (chart.type === "line_chart") {
    return {
      ...chart,
      x: columns.includes(String(chart.x)) ? chart.x : columns[0],
      y: numericCols.includes(String(chart.y)) ? chart.y : numericCols[0],
    };
  }

  if (chart.type === "stacked_bar") {
  return {
    ...chart,
    x: columns.includes(String(chart.x))
      ? chart.x
      : textCols[0] ?? columns[0],

    y: numericCols.includes(String(chart.y))
      ? chart.y
      : numericCols[0],

    y2: numericCols.includes(String(chart.y2))
      ? chart.y2
      : numericCols[1] ?? numericCols[0],
  };
}

  // Unknown type → convert to bar chart
  return {
    type: "bar_chart",
    x: textCols[0] ?? columns[0],
    y: numericCols[0],
    title: chart.title ?? "Auto-fixed chart",
  };
}

// ─── Empty state ──────────────────────────────────────────────────────────────

function EmptyState({ hasData }: { hasData: boolean }) {
  return (
    <div className="flex flex-col items-center justify-center h-full gap-3 text-center">
      <div className="w-12 h-12 rounded-2xl bg-gray-100 flex items-center justify-center">
        <BarChart2 size={20} className="text-gray-700" />
      </div>
      <div>
        <p className="text-sm font-medium text-gray-600">
          {hasData ? "No charts yet" : "No dataset loaded"}
        </p>
        <p className="text-xs text-gray-500 mt-1">
          {hasData
            ? "Ask the AI assistant to generate charts for your data"
            : "Upload a dataset to get started"}
        </p>
      </div>
    </div>
  );
}

function InviteModal({ onClose }: { onClose: () => void }) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("member");

  const workspaceId = 1; // 🔥 replace later

  const sendInvite = async () => {
    try {
      const res = await fetch("http://localhost:5000/api/invite", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          workspace_id: workspaceId,
          email,
          role,
        }),
      });

      if (!res.ok) throw new Error();

      alert("Invite sent!");
      onClose();
    } catch {
      alert("Failed to send invite");
    }
  };

  return (
    <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50">
      <div className="bg-white p-6 rounded-xl w-80 shadow-lg">
        <h4 className="font-semibold mb-4 text-gray-800">
          Invite Teammate
        </h4>

        <input
          type="email"
          placeholder="Enter email"
          className="w-full border px-3 py-2 rounded mb-3 text-sm"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />

        <select
          className="w-full border px-3 py-2 rounded mb-4 text-sm"
          value={role}
          onChange={(e) => setRole(e.target.value)}
        >
          <option value="member">Member</option>
          <option value="admin">Admin</option>
          <option value="viewer">Viewer</option>
        </select>

        <div className="flex justify-end gap-2">
          <button
            onClick={onClose}
            className="text-sm text-gray-500"
          >
            Cancel
          </button>

          <button
            onClick={sendInvite}
            className="bg-indigo-600 text-white px-3 py-1.5 rounded text-sm hover:bg-indigo-700"
          >
            Send Invite
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── DashboardPage ────────────────────────────────────────────────────────────

export default function DashboardPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [dashboardTitle, setDashboardTitle] = useState("Untitled Dashboard");
  const [fetchState, setFetchState] = useState<FetchState>("loading");
  const [showTable, setShowTable] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [showInvite, setShowInvite] = useState(false);

  // ─── Fetch ──────────────────────────────────────────────────────────────────

  const loadDashboard = useCallback(() => {
    if (!id) return;
    setFetchState("loading");

    fetch(`http://127.0.0.1:8000/dashboards/${id}`)
      .then((res) => {
        if (!res.ok) throw new Error();
        return res.json();
      })
      .then((data) => {
        setDashboard({
          charts: data.dashboard?.charts ?? [],
          data: data.dashboard?.data ?? [],
          dataset_id: data.dataset_id,
          dashboard_id: id,
        });
        setDashboardTitle(data.title ?? "Untitled Dashboard");
        setFetchState("idle");
        setIsDirty(false);
      })
      .catch(() => setFetchState("error"));
  }, [id]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  // Warn on tab close with unsaved changes
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (!isDirty) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isDirty]);

  // ─── Actions ─────────────────────────────────────────────────────────────────

  const handleAction = useCallback((action: Action) => {
    setDashboard((prev) => {
      if (!prev) return prev;

      switch (action.action) {
        case "add_chart": {
          const fixedChart = validateChartConfig(
  action.chart,
  prev.data as any[]
);
          return { ...prev, charts: [...prev.charts, fixedChart] };
        }

        case "add_kpi":
          return {
            ...prev,
            charts: [
              ...prev.charts,
              {
                type: "kpi_card",
                metric: action.metric,
                title: `Total ${action.metric}`,
              },
            ],
          };

        case "update_chart_type":
          return {
            ...prev,
            charts: prev.charts.map((c) => ({ ...c, type: action.chart_type })),
          };

        case "remove_last_chart":
          return { ...prev, charts: prev.charts.slice(0, -1) };

        default:
          return prev;
      }
    });

    setIsDirty(true);
  }, []);

  // ─── Remove a specific chart by index ────────────────────────────────────────

  const handleRemoveChart = useCallback((index: number) => {
    setDashboard((prev) => {
      if (!prev) return prev;
      const charts = prev.charts.filter((_, i) => i !== index);
      return { ...prev, charts };
    });
    setIsDirty(true);
  }, []);

  // ─── Render ──────────────────────────────────────────────────────────────────

  if (fetchState === "loading") return <LoadingScreen />;
  if (fetchState === "error") return <ErrorScreen onRetry={loadDashboard} />;
  if (!dashboard) return null;

  const hasCharts = dashboard.charts.length > 0;
  const hasData = (dashboard.data as unknown[]).length > 0;

  return (
    <div className="h-screen flex flex-col bg-[#f5f6f8]">
      <TopBar />

      {/* Toolbar */}
      <div className="h-12 bg-white border-b flex items-center px-4 gap-3 shrink-0">
        <button
          onClick={() => {
            // Attempt to close the tab
            window.close();
          
            // Fallback: if the tab wasn't opened by script, navigate instead
            setTimeout(() => {
              navigate("/workspace");
            }, 50);
          }}
          className="flex items-center gap-1 text-xs text-gray-400 hover:text-gray-700        transition-colors"
        >
          ← Back
        </button>

        <div className="w-px h-5 bg-gray-200" />

        {/* Segmented view toggle */}
        <div className="flex items-center gap-0.5 bg-gray-100 rounded-lg p-0.5">
          <button
            onClick={() => setShowTable(false)}
            className={[
              "flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-all",
              !showTable
                ? "bg-white text-gray-800 shadow-sm"
                : "text-gray-500 hover:text-gray-700",
            ].join(" ")}
          >
            <BarChart2 size={12} />
            Charts
          </button>
          <button
            onClick={() => setShowTable(true)}
            className={[
              "flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-all",
              showTable
                ? "bg-white text-gray-800 shadow-sm"
                : "text-gray-500 hover:text-gray-700",
            ].join(" ")}
          >
            <Table2 size={12} />
            Data
          </button>
        </div>

        <div className="flex-1" />
        <button
          onClick={() => setShowInvite(true)}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg          bg-indigo-600 text-white hover:bg-indigo-700 transition active:scale-95"
        >
          Invite
        </button>

        {/* Unsaved indicator */}
        {isDirty && (
          <span className="text-[10px] text-amber-600 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full font-medium">
            Unsaved changes
          </span>
        )}

        {/* Editable title */}
        <EditableTitle
          value={dashboardTitle}
          onChange={(v) => {
            setDashboardTitle(v);
            setIsDirty(true);
          }}
        />

        <SaveButton
          dashboard={dashboard}
          title={dashboardTitle}
          id={id}
          isDirty={isDirty}
          onSaved={() => setIsDirty(false)}
        />
      </div>

      {/* Work area */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left panel */}
        <ToolsPanel onAction={handleAction} data={dashboard.data} />

        {/* Centre */}
        <main className="flex-1 overflow-auto p-6">
          <div className="w-full mx-auto h-full overflow-auto bg-white">
            <div className="bg-white rounded-xl border border-gray-300 shadow-sm p-5 h-full w-full overflow-auto">
              {showTable ? (
                <DataTable data={dashboard.data} />
              ) : !hasData || !hasCharts ? (
                <EmptyState hasData={hasData} />
              ) : (
                <DashboardRenderer
                  charts={dashboard.charts}
                  data={dashboard.data}
                  onRemove={handleRemoveChart}
                />
              )}
              {showInvite && <InviteModal onClose={() => setShowInvite(false)} />}
            </div>
          </div>
        </main>

        {/* Right panel */}
        <div className="w-80 flex-shrink-0 h-full">
          <ChatbotPanel dashboard={dashboard} onAction={handleAction} />
        </div>
      </div>
    </div>
  );
  
}
