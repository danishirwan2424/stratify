import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

// ─── Types ────────────────────────────────────────────────────────────────────

type Dashboard = {
  dashboard_id: number;
  title: string;
  created_at: string;
  last_accessed: string | null;
  user: {
    username: string;
    email: string;
  };
  dataset: {
    name: string;
    file_size: number;
    row_count: number;
  };
  workspace: string | null;
};

type SortKey = "title" | "user" | "dataset" | "size" | "rows" | "last";
type SortDir = "asc" | "desc";
type HeavyFilter = "all" | "heavy" | "normal";
type WorkspaceFilter = "all" | "set" | "none";

// ─── Helpers ──────────────────────────────────────────────────────────────────

const formatSize = (bytes: number): string => {
  if (!bytes) return "0 B";
  if (bytes >= 1024 * 1024 * 1024)
    return (bytes / (1024 * 1024 * 1024)).toFixed(2) + " GB";
  if (bytes >= 1024 * 1024)
    return (bytes / (1024 * 1024)).toFixed(1) + " MB";
  return (bytes / 1024).toFixed(0) + " KB";
};

const isHeavy = (d: Dashboard): boolean =>
  d.dataset.row_count > 100_000 || d.dataset.file_size > 50 * 1024 * 1024;

const formatDate = (iso: string | null): string => {
  if (!iso) return "Never";
  return new Date(iso).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const relativeTime = (iso: string | null): string => {
  if (!iso) return "";
  const diff = Date.now() - new Date(iso).getTime();
  const days = Math.floor(diff / 86_400_000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days}d ago`;
  if (days < 30) return `${Math.floor(days / 7)}w ago`;
  if (days < 365) return `${Math.floor(days / 30)}mo ago`;
  return `${Math.floor(days / 365)}y ago`;
};

// ─── Sub-components ───────────────────────────────────────────────────────────

function StatCard({
  label,
  value,
  variant = "default",
}: {
  label: string;
  value: string | number;
  variant?: "default" | "warning" | "danger" | "info";
}) {
  const colors: Record<string, string> = {
    default: "text-gray-900",
    warning: "text-amber-600",
    danger: "text-red-600",
    info: "text-blue-600",
  };
  return (
    <div className="bg-gray-50 rounded-xl px-4 py-3 border border-gray-100">
      <p className="text-xs text-gray-500 mb-1">{label}</p>
      <p className={`text-2xl font-semibold ${colors[variant]}`}>{value}</p>
    </div>
  );
}

function SizeBar({
  bytes,
  max,
}: {
  bytes: number;
  max: number;
}) {
  const pct = max > 0 ? Math.round((bytes / max) * 100) : 0;
  const color =
    bytes > 80 * 1024 * 1024
      ? "bg-red-500"
      : bytes > 40 * 1024 * 1024
      ? "bg-amber-400"
      : "bg-blue-400";
  return (
    <div className="mt-1.5">
      <div className="h-1 w-full rounded-full bg-gray-200 overflow-hidden">
        <div
          className={`h-1 rounded-full transition-all ${color}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function Badge({
  label,
  variant,
}: {
  label: string;
  variant: "heavy" | "normal" | "workspace" | "never";
}) {
  const styles: Record<string, string> = {
    heavy: "bg-red-50 text-red-600 border border-red-200",
    normal: "bg-green-50 text-green-700 border border-green-200",
    workspace: "bg-blue-50 text-blue-700 border border-blue-200",
    never: "bg-gray-100 text-gray-500 border border-gray-200 italic",
  };
  return (
    <span
      className={`inline-block text-[11px] font-medium px-2 py-0.5 rounded-full ${styles[variant]}`}
    >
      {label}
    </span>
  );
}

function SortableHeader({
  label,
  sortKey,
  currentKey,
  currentDir,
  onSort,
  align = "left",
}: {
  label: string;
  sortKey: SortKey;
  currentKey: SortKey | null;
  currentDir: SortDir;
  onSort: (key: SortKey) => void;
  align?: "left" | "right";
}) {
  const active = currentKey === sortKey;
  return (
    <th
      className={`px-3 py-2.5 text-xs font-medium text-gray-500 cursor-pointer select-none whitespace-nowrap
        hover:text-gray-900 transition-colors ${align === "right" ? "text-right" : "text-left"}`}
      onClick={() => onSort(sortKey)}
    >
      <span className="inline-flex items-center gap-1">
        {label}
        <span
          className={`text-[9px] transition-opacity ${
            active ? "opacity-80" : "opacity-20"
          }`}
        >
          {active && currentDir === "desc" ? "▼" : "▲"}
        </span>
      </span>
    </th>
  );
}

function Toast({
  message,
  visible,
}: {
  message: string;
  visible: boolean;
}) {
  return (
    <div
      className={`fixed bottom-5 right-5 z-50 bg-white border border-gray-200 shadow-lg rounded-xl
        px-4 py-2.5 text-sm font-medium text-gray-800 transition-all duration-300
        ${visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-2 pointer-events-none"}`}
    >
      {message}
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function DashboardsPage() {
  const navigate = useNavigate();

  const user = JSON.parse(
    sessionStorage.getItem("user") || "{}"
  );

  useEffect(() => {
    if (user.role !== "superadmin") {
      if (window.history.length > 1) {
        navigate(-1);
      } else {
        navigate("/userspage", { replace: true });
      }
    }
  }, [navigate, user.role]);

  const [dashboards, setDashboards] = useState<Dashboard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState("");
  const [heavyFilter, setHeavyFilter] = useState<HeavyFilter>("all");
  const [wsFilter, setWsFilter] = useState<WorkspaceFilter>("all");

  // Sort
  const [sortKey, setSortKey] = useState<SortKey | null>(null);
  const [sortDir, setSortDir] = useState<SortDir>("asc");

  // Pagination
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 10;

  // Deletion
  const [deletingId, setDeletingId] = useState<number | null>(null);

  // Toast
  const [toast, setToast] = useState({ message: "", visible: false });
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = (message: string) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ message, visible: true });
    toastTimer.current = setTimeout(
      () => setToast((t) => ({ ...t, visible: false })),
      2800
    );
  };

  // ─── Fetch ────────────────────────────────────────────────────────────────

  const fetchDashboards = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("http://localhost:8000/admin/dashboards");
      if (!res.ok) {
        const text = await res.text();
        throw new Error(text || `HTTP ${res.status}`);
      }
      const data: Dashboard[] = await res.json();
      setDashboards(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboards();
  }, [fetchDashboards]);

  // Reset to page 1 whenever filters change
  useEffect(() => {
    setPage(1);
  }, [search, heavyFilter, wsFilter, sortKey, sortDir]);

  // ─── Delete ───────────────────────────────────────────────────────────────

  const deleteDashboard = async (id: number) => {
    if (!confirm("Permanently delete this dashboard? This cannot be undone."))
      return;
    setDeletingId(id);
    try {
      const res = await fetch(
        `http://localhost:8000/admin/delete-dashboard/${id}`,
        { method: "DELETE" }
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setDashboards((prev) => prev.filter((d) => d.dashboard_id !== id));
      showToast("Dashboard deleted successfully.");
    } catch {
      showToast("Failed to delete. Please try again.");
    } finally {
      setDeletingId(null);
    }
  };

  // ─── Sort handler ─────────────────────────────────────────────────────────

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  };

  // ─── Derived data ─────────────────────────────────────────────────────────

  const maxFileSize = useMemo(
    () => Math.max(...dashboards.map((d) => d.dataset.file_size), 1),
    [dashboards]
  );

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return dashboards.filter((d) => {
      const matchSearch =
        !q ||
        d.title.toLowerCase().includes(q) ||
        d.user.username.toLowerCase().includes(q) ||
        d.user.email.toLowerCase().includes(q) ||
        d.dataset.name.toLowerCase().includes(q) ||
        (d.workspace ?? "").toLowerCase().includes(q);

      const matchHeavy =
        heavyFilter === "all" ||
        (heavyFilter === "heavy" && isHeavy(d)) ||
        (heavyFilter === "normal" && !isHeavy(d));

      const matchWs =
        wsFilter === "all" ||
        (wsFilter === "set" && !!d.workspace) ||
        (wsFilter === "none" && !d.workspace);

      return matchSearch && matchHeavy && matchWs;
    });
  }, [dashboards, search, heavyFilter, wsFilter]);

  const sorted = useMemo(() => {
    if (!sortKey) return filtered;
    return [...filtered].sort((a, b) => {
      let av: string | number = "";
      let bv: string | number = "";
      switch (sortKey) {
        case "title":
          av = a.title;
          bv = b.title;
          break;
        case "user":
          av = a.user.username;
          bv = b.user.username;
          break;
        case "dataset":
          av = a.dataset.name;
          bv = b.dataset.name;
          break;
        case "size":
          av = a.dataset.file_size;
          bv = b.dataset.file_size;
          break;
        case "rows":
          av = a.dataset.row_count;
          bv = b.dataset.row_count;
          break;
        case "last":
          av = a.last_accessed ?? "";
          bv = b.last_accessed ?? "";
          break;
      }
      if (av < bv) return sortDir === "asc" ? -1 : 1;
      if (av > bv) return sortDir === "asc" ? 1 : -1;
      return 0;
    });
  }, [filtered, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const paginated = sorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  // ─── Stats ────────────────────────────────────────────────────────────────

  const stats = useMemo(() => {
    const heavy = dashboards.filter(isHeavy).length;
    const neverAccessed = dashboards.filter((d) => !d.last_accessed).length;
    const totalBytes = dashboards.reduce(
      (sum, d) => sum + d.dataset.file_size,
      0
    );
    return { heavy, neverAccessed, totalBytes };
  }, [dashboards]);

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-gray-900">
            Dashboard management
          </h2>
          <p className="text-sm text-gray-500 mt-0.5">
            Monitor, review, and manage user dashboards
          </p>
        </div>
        <button
          onClick={fetchDashboards}
          className="text-sm px-4 py-2 rounded-lg border border-gray-200 text-gray-600
            hover:bg-gray-50 hover:text-gray-900 transition-colors"
        >
          Refresh
        </button>
      </div>

      {/* Loading */}
      {loading && (
        <div className="text-sm text-gray-400 animate-pulse py-2">
          Loading dashboards…
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          <span className="font-medium">Error:</span> {error} —{" "}
          <button
            className="underline hover:no-underline"
            onClick={fetchDashboards}
          >
            Retry
          </button>
        </div>
      )}

      {/* Stats */}
      {!loading && !error && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <StatCard label="Total dashboards" value={dashboards.length} />
          <StatCard
            label="Heavy datasets"
            value={stats.heavy}
            variant={stats.heavy > 0 ? "warning" : "default"}
          />
          <StatCard
            label="Never accessed"
            value={stats.neverAccessed}
            variant={stats.neverAccessed > 0 ? "danger" : "default"}
          />
          <StatCard
            label="Total storage"
            value={formatSize(stats.totalBytes)}
            variant="info"
          />
        </div>
      )}

      {/* Toolbar */}
      {!loading && !error && (
        <div className="flex flex-wrap items-center gap-2">
          {/* Search */}
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <svg
              className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400 pointer-events-none"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
            >
              <circle cx="7" cy="7" r="5" />
              <path d="M11 11l3 3" strokeLinecap="round" />
            </svg>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, user, dataset…"
              className="w-full pl-8 pr-3 py-2 text-sm rounded-lg border border-gray-200
                focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-400
                placeholder-gray-400 bg-white"
            />
          </div>

          {/* Heavy filter */}
          <select
            value={heavyFilter}
            onChange={(e) => setHeavyFilter(e.target.value as HeavyFilter)}
            className="text-sm px-3 py-2 rounded-lg border border-gray-200 bg-white text-gray-700
              focus:outline-none focus:ring-2 focus:ring-blue-100 cursor-pointer"
          >
            <option value="all">All datasets</option>
            <option value="heavy">Heavy only</option>
            <option value="normal">Normal only</option>
          </select>

          {/* Workspace filter */}
          <select
            value={wsFilter}
            onChange={(e) => setWsFilter(e.target.value as WorkspaceFilter)}
            className="text-sm px-3 py-2 rounded-lg border border-gray-200 bg-white text-gray-700
              focus:outline-none focus:ring-2 focus:ring-blue-100 cursor-pointer"
          >
            <option value="all">All workspaces</option>
            <option value="set">Has workspace</option>
            <option value="none">No workspace</option>
          </select>

          {/* Result count */}
          <p className="ml-auto text-xs text-gray-400">
            {filtered.length} of {dashboards.length} dashboards
          </p>
        </div>
      )}

      {/* Table */}
      {!loading && !error && (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto w-full">
            <table className="w-full text-sm" style={{ minWidth: "760px", borderCollapse: "collapse" }}>
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <SortableHeader
                    label="Dashboard"
                    sortKey="title"
                    currentKey={sortKey}
                    currentDir={sortDir}
                    onSort={handleSort}
                  />
                  <SortableHeader
                    label="User"
                    sortKey="user"
                    currentKey={sortKey}
                    currentDir={sortDir}
                    onSort={handleSort}
                  />
                  <SortableHeader
                    label="Dataset"
                    sortKey="dataset"
                    currentKey={sortKey}
                    currentDir={sortDir}
                    onSort={handleSort}
                  />
                  <th className="px-3 py-2.5 text-xs font-medium text-gray-500 text-left whitespace-nowrap">
                    Workspace
                  </th>
                  <SortableHeader
                    label="Storage"
                    sortKey="size"
                    currentKey={sortKey}
                    currentDir={sortDir}
                    onSort={handleSort}
                  />
                  <SortableHeader
                    label="Last active"
                    sortKey="last"
                    currentKey={sortKey}
                    currentDir={sortDir}
                    onSort={handleSort}
                  />
                  <th className="px-3 py-2.5 text-xs font-medium text-gray-500 text-right whitespace-nowrap w-24">
                    Actions
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-100">
                {paginated.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-4 py-12 text-center text-sm text-gray-400"
                    >
                      No dashboards match your filters.
                    </td>
                  </tr>
                ) : (
                  paginated.map((d) => (
                    <tr
                      key={d.dashboard_id}
                      className="hover:bg-gray-50 transition-colors"
                    >
                      {/* Dashboard */}
                      <td className="px-3 py-3" style={{ maxWidth: "200px" }}>
                        <p
                          className="font-medium text-gray-900 truncate"
                          title={d.title}
                        >
                          {d.title}
                        </p>
                        <p className="text-xs text-gray-400 mt-0.5">
                          ID {d.dashboard_id}
                        </p>
                      </td>

                      {/* User */}
                      <td className="px-3 py-3" style={{ maxWidth: "160px" }}>
                        <p className="text-gray-800 truncate">
                          {d.user.username}
                        </p>
                        <p
                          className="text-xs text-gray-400 mt-0.5 truncate"
                          title={d.user.email}
                        >
                          {d.user.email}
                        </p>
                      </td>

                      {/* Dataset */}
                      <td className="px-3 py-3" style={{ maxWidth: "180px" }}>
                        <p
                          className="text-gray-800 truncate"
                          title={d.dataset.name}
                        >
                          {d.dataset.name}
                        </p>
                        <p className="text-xs text-gray-400 mt-0.5">
                          {d.dataset.row_count.toLocaleString()} rows
                        </p>
                        <div className="mt-1.5">
                          <Badge
                            label={isHeavy(d) ? "Heavy" : "Normal"}
                            variant={isHeavy(d) ? "heavy" : "normal"}
                          />
                        </div>
                      </td>

                      {/* Workspace */}
                      <td className="px-3 py-3 whitespace-nowrap">
                        {d.workspace ? (
                          <Badge label={d.workspace} variant="workspace" />
                        ) : (
                          <span className="text-xs text-gray-400 italic">
                            None
                          </span>
                        )}
                      </td>

                      {/* Storage */}
                      <td className="px-3 py-3" style={{ minWidth: "110px" }}>
                        <p className="text-gray-700 text-xs font-medium">
                          {formatSize(d.dataset.file_size)}
                        </p>
                        <SizeBar
                          bytes={d.dataset.file_size}
                          max={maxFileSize}
                        />
                      </td>

                      {/* Last active */}
                      <td className="px-3 py-3 whitespace-nowrap">
                        {d.last_accessed ? (
                          <>
                            <p className="text-xs text-gray-700 font-medium">
                              {relativeTime(d.last_accessed)}
                            </p>
                            <p
                              className="text-xs text-gray-400 mt-0.5"
                              title={d.last_accessed}
                            >
                              {formatDate(d.last_accessed)}
                            </p>
                          </>
                        ) : (
                          <Badge label="Never" variant="never" />
                        )}
                      </td>

                      {/* Actions */}
                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        <button
                          onClick={() => deleteDashboard(d.dashboard_id)}
                          disabled={deletingId === d.dashboard_id}
                          className="text-xs px-2.5 py-1.5 rounded-lg border border-red-200
                            text-red-500 bg-red-50 hover:bg-red-100 hover:text-red-700
                            disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                          title="Delete dashboard"
                        >
                          {deletingId === d.dashboard_id ? "Deleting…" : "Delete"}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination footer */}
          {sorted.length > PAGE_SIZE && (
            <div className="flex items-center justify-between px-4 py-2.5 border-t border-gray-100 bg-gray-50">
              <p className="text-xs text-gray-400">
                Page {page} of {totalPages}
              </p>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="text-xs px-3 py-1.5 rounded-lg border border-gray-200 text-gray-600
                    hover:bg-white disabled:opacity-30 disabled:cursor-not-allowed transition"
                >
                  Prev
                </button>
                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .filter(
                    (p) => p === 1 || p === totalPages || Math.abs(p - page) <= 1
                  )
                  .reduce<(number | "…")[]>((acc, p, i, arr) => {
                    if (i > 0 && p - (arr[i - 1] as number) > 1) acc.push("…");
                    acc.push(p);
                    return acc;
                  }, [])
                  .map((p, i) =>
                    p === "…" ? (
                      <span key={`ellipsis-${i}`} className="text-xs text-gray-300 px-1">
                        …
                      </span>
                    ) : (
                      <button
                        key={p}
                        onClick={() => setPage(p as number)}
                        className={`text-xs w-7 h-7 rounded-lg border transition
                          ${
                            page === p
                              ? "bg-gray-900 text-white border-gray-900"
                              : "border-gray-200 text-gray-600 hover:bg-white"
                          }`}
                      >
                        {p}
                      </button>
                    )
                  )}
                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages}
                  className="text-xs px-3 py-1.5 rounded-lg border border-gray-200 text-gray-600
                    hover:bg-white disabled:opacity-30 disabled:cursor-not-allowed transition"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Toast */}
      <Toast message={toast.message} visible={toast.visible} />
    </div>
  );
}
