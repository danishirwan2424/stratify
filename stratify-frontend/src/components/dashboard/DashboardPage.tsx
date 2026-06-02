import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import DashboardRenderer from "../../components/dashboard/DashboardRenderer";
import TopBar from "../layout/TopBar";
import ChatbotPanel from "../../components/ai/ChatBotPanel";
import ToolsPanel from "../../components/workspace/ToolsPanel";
import DataTable from "../../components/dashboard/DataTable";

import Swal from "sweetalert2";
import {
  AlertCircle,
  BarChart2,
  Check,
  ChevronLeft,
  Loader2,
  Pencil,
  Save,
  Table2,
  UserPlus,
  X,
} from "lucide-react";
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
  dashboard_type?: string;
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
    <div className="h-screen flex flex-col items-center justify-center gap-4 bg-slate-950">
      <div className="relative">
        <div className="w-10 h-10 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center">
          <Loader2 size={18} className="text-indigo-400 animate-spin" />
        </div>
      </div>
      <p className="text-xs font-medium text-slate-500 tracking-widest uppercase">
        Loading dashboard
      </p>
    </div>
  );
}

// ─── Error screen ─────────────────────────────────────────────────────────────

function ErrorScreen({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="h-screen flex flex-col items-center justify-center gap-5 bg-slate-950">
      <div className="w-12 h-12 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center">
        <AlertCircle size={18} className="text-red-400" />
      </div>
      <div className="text-center">
        <p className="text-sm font-semibold text-slate-200">Failed to load dashboard</p>
        <p className="text-xs text-slate-500 mt-1">Check your connection and try again.</p>
      </div>
      <button
        onClick={onRetry}
        className="px-4 py-2 bg-indigo-600 text-white text-xs font-semibold rounded-lg hover:bg-indigo-500 transition-colors"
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
        className="text-sm font-semibold text-slate-100 bg-slate-800 border border-indigo-500/50 rounded-lg px-2.5 py-1 outline-none focus:ring-2 focus:ring-indigo-500/30 w-52 transition-all"
      />
    );
  }

  return (
    <button
      onClick={() => {
        setDraft(value);
        setEditing(true);
      }}
      className="group flex items-center gap-2 text-sm font-semibold text-slate-200 hover:text-white transition-colors"
    >
      <span>{value}</span>
      <Pencil
        size={11}
        className="opacity-0 group-hover:opacity-40 transition-opacity text-slate-400"
      />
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
      body: JSON.stringify({ dashboard, title }),
    });

    if (!res.ok) throw new Error();

    const data = await res.json();

    setSaveState("saved");
    onSaved();

    // Success popup
    Swal.fire({
      icon: "success",
      title: "Saved!",
      text: data.message || "Dashboard updated successfully",
      timer: 1800,
      showConfirmButton: false,
    });

  } catch (error) {
    setSaveState("error");

    // Error popup
    Swal.fire({
      icon: "error",
      title: "Save Failed",
      text: "Could not update dashboard.",
      confirmButtonColor: "#6366F1", // indigo
    });

    console.error(error);
  } finally {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setSaveState("idle"), 2500);
  }
};

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const isSaved = saveState === "saved";
  const isError = saveState === "error";
  const isSaving = saveState === "saving";
  const isDisabled = isSaving || (!isDirty && saveState === "idle");

  return (
    <button
      onClick={handleSave}
      disabled={isDisabled}
      className={[
        "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all active:scale-95",
        isSaved
          ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
          : isError
          ? "bg-red-500/10 text-red-400 border border-red-500/20"
          : isDirty
          ? "bg-indigo-600 text-white hover:bg-indigo-500 border border-indigo-500"
          : "bg-slate-800 text-slate-600 border border-slate-700 cursor-not-allowed",
      ].join(" ")}
    >
      {isSaving ? (
        <Loader2 size={12} className="animate-spin" />
      ) : isSaved ? (
        <Check size={12} />
      ) : (
        <Save size={12} />
      )}
      {isSaving ? "Saving…" : isSaved ? "Saved" : isError ? "Retry" : "Save"}
    </button>
  );
}

// ─── Empty state ──────────────────────────────────────────────────────────────

function EmptyState({ hasData }: { hasData: boolean }) {
  return (
    <div className="flex flex-col items-center justify-center h-full gap-4 text-center py-20">
      <div className="w-14 h-14 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center">
        <BarChart2 size={22} className="text-slate-400" />
      </div>
      <div>
        <p className="text-sm font-semibold text-slate-600">
          {hasData ? "No charts yet" : "No dataset loaded"}
        </p>
        <p className="text-xs text-slate-400 mt-1 max-w-xs leading-relaxed">
          {hasData
            ? "Use the panel on the left or ask the AI assistant to generate charts"
            : "Upload a dataset to get started"}
        </p>
      </div>
    </div>
  );
}

// ─── Invite Modal ─────────────────────────────────────────────────────────────

function InviteModal({ onClose }: { onClose: () => void }) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("member");
  const workspaceId = 1;

  const sendInvite = async () => {
    try {
      const res = await fetch("http://localhost:5000/api/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspace_id: workspaceId, email, role }),
      });
      if (!res.ok) throw new Error();
      alert("Invite sent!");
      onClose();
    } catch {
      alert("Failed to send invite");
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="bg-white rounded-2xl w-[340px] shadow-2xl shadow-black/20 overflow-hidden">
        {/* Modal header */}
        <div className="px-5 pt-5 pb-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h4 className="text-sm font-bold text-slate-800">Invite Teammate</h4>
            <p className="text-xs text-slate-400 mt-0.5">Send an invite link via email</p>
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center transition-colors"
          >
            <X size={13} className="text-slate-500" />
          </button>
        </div>

        {/* Modal body */}
        <div className="px-5 py-4 space-y-3">
          <div>
            <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide mb-1.5 block">
              Email address
            </label>
            <input
              type="email"
              placeholder="colleague@company.com"
              className="w-full border border-slate-200 bg-slate-50 px-3 py-2 rounded-lg text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-400/40 focus:border-indigo-400 transition-all"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div>
            <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide mb-1.5 block">
              Role
            </label>
            <select
              className="w-full border border-slate-200 bg-slate-50 px-3 py-2 rounded-lg text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-400/40 focus:border-indigo-400 transition-all appearance-none"
              value={role}
              onChange={(e) => setRole(e.target.value)}
            >
              <option value="viewer">Viewer — can view dashboards</option>
              <option value="member">Member — can edit dashboards</option>
              <option value="admin">Admin — full access</option>
            </select>
          </div>
        </div>

        {/* Modal footer */}
        <div className="px-5 pb-5 flex justify-end gap-2">
          <button
            onClick={onClose}
            className="px-3 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-700 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={sendInvite}
            className="flex items-center gap-1.5 bg-indigo-600 text-white px-4 py-1.5 rounded-lg text-xs font-semibold hover:bg-indigo-500 transition-colors active:scale-95"
          >
            <UserPlus size={12} />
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

  // ─── Fetch ─────────────────────────────────────────────────────────────────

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
      dashboard_type: data.dashboard?.dashboard_type,
      dataset_id: data.dataset_id,
      dashboard_id: id,
    });

    if (data.dashboard?.dashboard_type === "operational") {
      setShowTable(true);
    }

    setDashboardTitle(data.title ?? "Untitled Dashboard");
    setFetchState("idle");
    setIsDirty(false);
  })
  .catch(() => setFetchState("error"));
  }, [id]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (!isDirty) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isDirty]);

  // ─── Actions ────────────────────────────────────────────────────────────────

// ─── Actions ────────────────────────────────────────────────────────────────

  const handleAction = useCallback((action: Action) => {
    setDashboard((prev) => {
      if (!prev) return prev;
      switch (action.action) {
        case "add_chart": {
          const fixedChart = validateChartConfig(action.chart, prev.data as any[]);
          return { ...prev, charts: [...prev.charts, fixedChart] };
        }
        case "add_kpi":
          return {
            ...prev,
            charts: [
              ...prev.charts,
              { type: "kpi_card", metric: action.metric, title: `Total ${action.metric}` },
            ],
          };
        case "update_chart_type":
          // PREVENT GLOBAL OVERWRITE: 
          // Only change if explicitly targeting a layout, otherwise leave charts intact
          return {
            ...prev,
            // If you want it to change nothing in the existing charts, simply return prev.charts:
            charts: prev.charts, 
            // Alternatively, if you are updating the dashboard wrapper structure configuration itself:
            dashboard_type: action.chart_type 
          };
        case "remove_last_chart":
          return { ...prev, charts: prev.charts.slice(0, -1) };
        default:
          return prev;
      }
    });
    setIsDirty(true);
  }, []);

  const handleRemoveChart = useCallback((index: number) => {
    setDashboard((prev) => {
      if (!prev) return prev;
      return { ...prev, charts: prev.charts.filter((_, i) => i !== index) };
    });
    setIsDirty(true);
  }, []);

  // ─── Render ─────────────────────────────────────────────────────────────────

  if (fetchState === "loading") return <LoadingScreen />;
  if (fetchState === "error") return <ErrorScreen onRetry={loadDashboard} />;
  if (!dashboard) return null;

  const isStrategic = dashboard.dashboard_type === "strategic";
  const isOperational = dashboard.dashboard_type === "operational";
  const isAnalytical = dashboard.dashboard_type === "analytical";

  const hasCharts = dashboard.charts.length > 0;
  const hasData = (dashboard.data as unknown[]).length > 0;

  return (
    <div className="h-screen flex flex-col bg-slate-50 overflow-hidden">
      <TopBar />

      {/* ── Toolbar ─────────────────────────────────────────────────────────── */}
      <div className="h-13 bg-white border-b border-slate-200 flex items-center px-3 gap-3 shrink-0 shadow-sm">
        {/* Back */}
        <button
          onClick={() => {
            window.close();
            setTimeout(() => navigate("/workspace"), 50);
          }}
          className="flex items-center gap-1 text-xs font-medium text-slate-400 hover:text-slate-700 transition-colors px-1.5 py-1 rounded-md hover:bg-slate-100"
        >
          <ChevronLeft size={14} />
          Back
        </button>

        <div className="w-px h-5 bg-slate-200" />

        {/* View toggle */}
        <div className="flex items-center bg-slate-100 rounded-lg p-0.5 gap-0.5">
          {[
            { label: "Charts", icon: BarChart2, value: false },
            { label: "Data", icon: Table2, value: true },
          ].map(({ label, icon: Icon, value }) => (
            <button
              key={label}
              onClick={() => setShowTable(value)}
              className={[
                "flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-all",
                showTable === value
                  ? "bg-white text-slate-800 shadow-sm"
                  : "text-slate-400 hover:text-slate-600",
              ].join(" ")}
            >
              <Icon size={12} />
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1" />

        {/* Dirty indicator */}
        {isDirty && (
          <span className="hidden sm:flex items-center gap-1.5 text-[10px] font-semibold text-amber-600 bg-amber-50 border border-amber-200/80 px-2 py-1 rounded-full">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
            Unsaved
          </span>
        )}

        {/* Title */}
        <EditableTitle
          value={dashboardTitle}
          onChange={(v) => {
            setDashboardTitle(v);
            setIsDirty(true);
          }}
        />

        <div className="w-px h-5 bg-slate-200" />

        {/* Invite */}
        <button
          onClick={() => setShowInvite(true)}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-800 transition-all active:scale-95"
        >
          <UserPlus size={12} />
          Invite
        </button>

        {/* Save */}
        <SaveButton
          dashboard={dashboard}
          title={dashboardTitle}
          id={id}
          isDirty={isDirty}
          onSaved={() => setIsDirty(false)}
        />
      </div>

      {/* ── Work area ───────────────────────────────────────────────────────── */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left panel */}
        <ToolsPanel onAction={handleAction} data={dashboard.data} />

        {/* Centre canvas */}
{/* Centre canvas */}
        <main className="flex-1 overflow-auto p-0 bg-[#e1e4e8]">
          <div className="h-full bg-white rounded-none border border-slate-200 shadow-sm overflow-auto relative">
            
            {/* Empty State Fallback (Stays if completely empty) */}
            {(!hasData || !hasCharts) && (
              <EmptyState hasData={hasData} />
            )}

            {hasData && hasCharts && (
              <>
                {/* Data View Container - Controlled via hidden attribute */}
                <div className={showTable ? "h-full w-full block" : "hidden"}>
                  <DataTable data={dashboard.data} />
                </div>

                {/* Charts View Container - Kept alive in DOM to prevent layout position resets */}
                <div className={!showTable ? "h-full w-full block" : "hidden"}>
                  <DashboardRenderer
                    charts={dashboard.charts}
                    data={dashboard.data}
                    onRemove={handleRemoveChart}
                  />
                </div>
              </>
            )}

          </div>
        </main>

        {/* Right panel */}
        <div
          className={`shrink-0 h-full border-l border-slate-200 ${
            isAnalytical ? "w-96" : "w-80"
          }`}
        >
          <ChatbotPanel dashboard={dashboard} onAction={handleAction} />
        </div>
      </div>

      {/* Invite modal */}
      {showInvite && <InviteModal onClose={() => setShowInvite(false)} />}
    </div>
  );
}
