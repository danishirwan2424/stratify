import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import DashboardRenderer from "../../components/dashboard/DashboardRenderer";
import TopBar from "../layout/TopBar";
import ChatbotPanel from "../../components/ai/ChatbotPanel";
import ToolsPanel from "../../components/workspace/ToolsPanel";
import {
  BarChart2,
  ChevronLeft,
  Hash,
  Layers,
  Loader2,
  Save,
  AlertCircle,
  Undo2,
  Redo2,
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────

type Chart = {
  type: string;
  metric?: string;
  title?: string;
  [key: string]: unknown;
};

type Dashboard = {
  id?: string | number;
  name?: string;
  charts: Chart[];
  data: unknown[];
};

type Action =
  | { action: "add_chart"; chart: Chart }
  | { action: "add_kpi"; metric: string }
  | { action: "update_chart_type"; chart_type: string }
  | { action: "remove_last_chart" };

// ─── Hook: fetch dashboard ────────────────────────────────────────────────────

type FetchState = "idle" | "loading" | "error";

function useDashboard(id: string | undefined) {
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [fetchState, setFetchState] = useState<FetchState>("loading");
  const [dashboardTitle, setDashboardTitle] = useState<string>("Untitled Dashboard");

  useEffect(() => {
    if (!id) return;
    setFetchState("loading");
    fetch(`http://127.0.0.1:8000/dashboards/${id}`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        setDashboard(data.dashboard);
        setDashboardTitle(data.title || "Untitled Dashboard");
        setFetchState("idle");
      })
      .catch(() => setFetchState("error"));
  }, [id]);

  return { dashboard, setDashboard, fetchState };
}

// ─── Hook: undo/redo history ──────────────────────────────────────────────────

function useHistory<T>(initial: T) {
  const [history, setHistory] = useState<T[]>([]);
  const [future, setFuture] = useState<T[]>([]);
  const [current, setCurrent] = useState<T>(initial);

  const push = useCallback(
    (next: T) => {
      setHistory((h) => [...h, current]);
      setFuture([]);
      setCurrent(next);
    },
    [current]
  );

  const undo = useCallback(() => {
    if (!history.length) return;
    setFuture((f) => [current, ...f]);
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setCurrent(prev);
  }, [history, current]);

  const redo = useCallback(() => {
    if (!future.length) return;
    setHistory((h) => [...h, current]);
    const next = future[0];
    setFuture((f) => f.slice(1));
    setCurrent(next);
  }, [future, current]);

  return { current, setCurrent, push, undo, redo, canUndo: history.length > 0, canRedo: future.length > 0 };
}

// ─── Save button ──────────────────────────────────────────────────────────────

type SaveState = "idle" | "saving" | "saved" | "error";

function SaveButton({ dashboard, id }: { dashboard: Dashboard | null; id: string | undefined }) {
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleSave = async () => {
    if (!dashboard || !id || saveState === "saving") return;
    setSaveState("saving");
    try {
      const res = await fetch(`http://127.0.0.1:8000/dashboards/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dashboard }),
      });
      if (!res.ok) throw new Error();
      setSaveState("saved");
    } catch {
      setSaveState("error");
    } finally {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setSaveState("idle"), 2500);
    }
  };

  const label =
    saveState === "saving" ? "Saving…"
    : saveState === "saved" ? "Saved"
    : saveState === "error" ? "Failed"
    : "Save";

  const style =
    saveState === "saved"
      ? "bg-emerald-600 text-white border-emerald-600"
      : saveState === "error"
      ? "bg-red-500 text-white border-red-500"
      : "bg-indigo-600 text-white border-indigo-600 hover:bg-indigo-700";

  return (
    <button
      onClick={handleSave}
      disabled={saveState === "saving"}
      className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-all active:scale-95 ${style}`}
    >
      {saveState === "saving" ? (
        <Loader2 size={12} className="animate-spin" />
      ) : (
        <Save size={12} />
      )}
      {label}
    </button>
  );
}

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

// ─── DashboardPage ─────────────────────────────────────────────────────────────

export default function DashboardPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [dashboardTitle, setDashboardTitle] = useState("Untitled Dashboard");
  const [fetchState, setFetchState] = useState<FetchState>("loading");


const handleRemoveChart = (index: number) => {
  setDashboard((prev) => {
    if (!prev) return prev;

    return {
      ...prev,
      charts: prev.charts.filter((_, i) => i !== index),
    };
  });
};


  // 🔥 FETCH DASHBOARD
  useEffect(() => {
    if (!id) return;

    setFetchState("loading");

    fetch(`http://127.0.0.1:8000/dashboards/${id}`)
      .then((res) => {
        if (!res.ok) throw new Error("Failed fetch");
        return res.json();
      })
      .then((data) => {
        console.log("📊 DASHBOARD LOADED:", data);

        const safeDashboard = {
          charts: data.dashboard?.charts || [],
          data: data.dashboard?.data || [],
        };

        setDashboard(safeDashboard);
        setDashboardTitle(data.title || "Untitled Dashboard");
        setFetchState("idle");
      })
      .catch((err) => {
        console.error("❌ FETCH ERROR:", err);
        setFetchState("error");
      });
  }, [id]);

  // 🔥 HANDLE ACTIONS (AI / manual)
  const handleAction = useCallback(
    (action: Action) => {
      setDashboard((prev) => {
        if (!prev) return prev;

        switch (action.action) {
          case "add_chart":
            return {
              ...prev,
              charts: [...prev.charts, action.chart],
            };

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
              charts: prev.charts.map((c) => ({
                ...c,
                type: action.chart_type,
              })),
            };

          case "remove_last_chart":
            return {
              ...prev,
              charts: prev.charts.slice(0, -1),
            };

          default:
            return prev;
        }
      });
    },
    []
  );

  // 🔥 STATES
  if (fetchState === "loading") return <LoadingScreen />;
  if (fetchState === "error")
    return <ErrorScreen onRetry={() => window.location.reload()} />;
  if (!dashboard) return null;

  const hasCharts = dashboard.charts && dashboard.charts.length > 0;
  const hasData = dashboard.data && dashboard.data.length > 0;
  

  return (
    <div className="h-screen flex flex-col bg-[#f5f6f8]">
      <TopBar />

      {/* Toolbar */}
      <div className="h-12 bg-white border-b flex items-center px-4 gap-3">
        <button onClick={() => navigate(-1)} className="text-xs text-gray-500">
          Back
        </button>

        <div className="flex-1" />

        <span className="text-xs font-semibold text-gray-700">
          {dashboardTitle}
        </span>
      </div>

      {/* WORK AREA */}
      <div className="flex-1 flex overflow-hidden">

        {/* LEFT */}
        <ToolsPanel onAction={handleAction} data={dashboard.data} />

        {/* CENTER */}
        <main className="flex-1 pt-6 pl-6 pr-6 flex justify-center overflow-auto">
          <div className="w-full max-w-5xl pb-6">
            <div className="bg-white rounded-xl shadow p-6 min-h-[400px]">

              {/* 🔥 DEBUG INFO */}
              <div className="text-[10px] text-gray-300 mb-2">
                charts: {dashboard.charts?.length} | data: {dashboard.data?.length}
              </div>

              {/* 🔥 CASE 1: NO DATA */}
              {!hasData && (
                <div className="text-center text-gray-400">
                  No dataset loaded
                </div>
              )}

              {/* 🔥 CASE 2: DATA EXISTS BUT NO CHARTS */}
              {hasData && !hasCharts && (
                <div className="text-center text-gray-500">
                  Data loaded but no charts generated
                </div>
              )}

              {/* 🔥 CASE 3: NORMAL */}
              {hasData && hasCharts && (
                <DashboardRenderer
                  charts={dashboard.charts}
                  data={dashboard.data}
                  onRemove={handleRemoveChart}
                />
              )}
            </div>
          </div>
        </main>

        {/* RIGHT */}
        <ChatbotPanel dashboard={dashboard} onAction={handleAction} />
      </div>
    </div>
  );
}

// ─── ToolButton ───────────────────────────────────────────────────────────────

function ToolButton({
  icon,
  label,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-gray-600 hover:bg-indigo-50 hover:text-indigo-700 active:scale-[0.97] transition-all border border-transparent hover:border-indigo-100"
    >
      <span className="text-current opacity-70">{icon}</span>
      {label}
    </button>
  );
}
