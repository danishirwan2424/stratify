import { useEffect, useState, useCallback, useRef } from "react";
import DashboardRenderer from "../../dashboard/DashboardRenderer";
import { MoreVertical, Trash2, Pencil, Share2, RefreshCw, WifiOff, Users } from "lucide-react";
import Swal from "sweetalert2";
import { motion, AnimatePresence } from "framer-motion";

type Dashboard = {
  dashboard_id: number;
  title: string;
  created_at: string;
  layout_config: any;
  user_id: number;
  workspace_id: number | null;
};

type FetchState = "idle" | "loading" | "success" | "error";

function getCurrentUser(): { user_id: number } | null {
  try {
    const raw = sessionStorage.getItem("user");
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.user_id || typeof parsed.user_id !== "number") return null;
    return parsed;
  } catch {
    return null;
  }
}

// =========================
// PROJECT CARD
// =========================
function ProjectCard({
  project,
  currentUserId,
  handleDelete,
  handleRename,
  handleShare,
}: {
  project: Dashboard;
  currentUserId: number;
  handleDelete: (id: number) => void;
  handleRename: (id: number) => void;
  handleShare: (id: number) => void;
}) {
  const [openMenu, setOpenMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const charts = project.layout_config?.charts || [];
  const data = project.layout_config?.data || [];
  const isCreator = project.user_id === currentUserId;
  const isShared = project.user_id !== currentUserId;

  useEffect(() => {
    if (!openMenu) return;
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpenMenu(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [openMenu]);

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.2 } }}
      className="group relative p-4 border rounded-lg bg-white hover:shadow-md transition cursor-pointer flex flex-col justify-between select-none"
      onClick={() => window.open(`/dashboard/${project.dashboard_id}`, "_blank")}
    >
      <div>
        <div className="flex items-start justify-between gap-2 pr-6">
          <h4 className="font-semibold truncate">{project.title}</h4>
          {isShared && (
            <span className="flex items-center gap-1 text-[10px] bg-blue-50 text-blue-600 border border-blue-100 px-2 py-0.5 rounded-full font-medium shrink-0">
              <Users size={9} />
              Shared
            </span>
          )}
        </div>
        <p className="text-sm text-gray-500">
          {new Date(project.created_at).toLocaleString()}
        </p>
      </div>

      {/* Mini Preview */}
      <div className="mt-3 h-40 bg-[#f8f8fc] rounded-xl border border-gray-100 overflow-hidden relative w-full select-none pointer-events-none">
        {charts.length > 0 ? (
          <div
            className="absolute origin-top-left"
            style={{
              width: "250%",
              height: "250%",
              transform: "scale(0.40)",
              pointerEvents: "none",
              userSelect: "none",
              WebkitUserSelect: "none",
            }}
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
          >
            <DashboardRenderer charts={charts} data={data} />
          </div>
        ) : (
          <div className="flex items-center justify-center h-full text-gray-400 text-sm bg-gray-50">
            No preview
          </div>
        )}
      </div>

      {/* Context Menu */}
      <div ref={menuRef}>
        <button
          onClick={(e) => {
            e.stopPropagation();
            setOpenMenu((prev) => !prev);
          }}
          className="absolute top-2 right-2 p-2 rounded opacity-0 group-hover:opacity-100 hover:bg-gray-100 transition-opacity"
        >
          <MoreVertical size={16} />
        </button>

        <AnimatePresence>
          {openMenu && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: -4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: -4 }}
              transition={{ duration: 0.1 }}
              className="absolute top-10 right-2 w-36 bg-white border rounded-lg shadow-lg z-50"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                onClick={() => { handleShare(project.dashboard_id); setOpenMenu(false); }}
                className="flex items-center gap-2 w-full px-3 py-2 hover:bg-gray-100 text-sm"
              >
                <Share2 size={14} /> Share
              </button>

              {isCreator && (
                <>
                  <button
                    onClick={() => { handleRename(project.dashboard_id); setOpenMenu(false); }}
                    className="flex items-center gap-2 w-full px-3 py-2 hover:bg-gray-100 text-sm"
                  >
                    <Pencil size={14} /> Rename
                  </button>
                  <button
                    onClick={() => { handleDelete(project.dashboard_id); setOpenMenu(false); }}
                    className="flex items-center gap-2 w-full px-3 py-2 hover:bg-red-50 text-red-600 text-sm"
                  >
                    <Trash2 size={14} /> Delete
                  </button>
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}

// =========================
// SECTION HEADER
// =========================
function SectionHeader({ title, count }: { title: string; count: number }) {
  return (
    <div className="flex items-center gap-3 mb-4">
      <h3 className="text-base font-semibold text-gray-800">{title}</h3>
      <span className="text-xs bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full font-medium">
        {count}
      </span>
    </div>
  );
}

// =========================
// MAIN VIEW
// =========================
export default function RecentView({ workspaceId }: { workspaceId: number | null }) {
  const [projects, setProjects] = useState<Dashboard[]>([]);
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  const [fetchState, setFetchState] = useState<FetchState>("idle");
  const [errorMessage, setErrorMessage] = useState<string>("");

  // Ref holds the latest args so the event listener never captures stale values
  const latestArgs = useRef<{ userId: number | null; wsId: number | null }>({
    userId: null,
    wsId: workspaceId,
  });

  useEffect(() => {
    const user = getCurrentUser();
    if (!user) {
      console.warn("❌ No valid user in sessionStorage.");
      return;
    }
    setCurrentUserId(user.user_id);
  }, []);

  // Stable fetch — userId and wsId passed as args, never stale
  const fetchProjects = useCallback(async (userId: number, wsId: number | null) => {
    setFetchState("loading");
    setErrorMessage("");

    try {
      const token = sessionStorage.getItem("token");

      let url = `http://127.0.0.1:8000/dashboards?user_id=${userId}`;
      if (wsId !== null && wsId !== undefined) {
        url += `&workspace_id=${wsId}`;
      }

      const res = await fetch(url, {
        method: "GET",
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) throw new Error(`Server returned ${res.status}`);
      const data: Dashboard[] = await res.json();

      setProjects(Array.isArray(data) ? data : []);
      setFetchState("success");
    } catch (err: any) {
      console.error("❌ Fetch error:", err);
      const isConnectionRefused =
        err?.message?.includes("Failed to fetch") ||
        err?.message?.includes("ERR_CONNECTION_REFUSED");

      setErrorMessage(
        isConnectionRefused
          ? "Cannot reach the backend server. Make sure it's running on port 8000."
          : err?.message || "Unknown error"
      );
      setFetchState("error");
    }
  }, []);

  // Keep latestArgs current so the event listener always reads fresh values
  useEffect(() => {
    latestArgs.current = { userId: currentUserId, wsId: workspaceId };
  }, [currentUserId, workspaceId]);

  // Normal fetch on mount / userId / workspaceId change
  useEffect(() => {
    if (currentUserId === null) return;
    fetchProjects(currentUserId, workspaceId);
  }, [currentUserId, workspaceId, fetchProjects]);

  // ✅ KEY FIX: Two-path refresh after invite acceptance.
  //
  // PATH 1 — window event (RecentView IS mounted while TeamView fires):
  // TeamView dispatches 'invite-accepted' after a successful accept.
  // We re-fetch immediately so shared dashboards appear without a page reload.
  //
  // PATH 2 — sessionStorage flag (RecentView was NOT mounted when the
  // event fired, e.g. user was on the Team tab and then switched to Recent):
  // TeamView also sets sessionStorage.setItem('pendingDashboardRefresh', '1').
  // On mount / tab-switch, RecentView checks for this flag and re-fetches
  // if found, then clears it.
  useEffect(() => {
    const handleInviteAccepted = () => {
      const { userId, wsId } = latestArgs.current;
      if (userId !== null) {
        console.log("📬 invite-accepted event — re-fetching dashboards");
        sessionStorage.removeItem("pendingDashboardRefresh");
        fetchProjects(userId, wsId);
      }
    };

    window.addEventListener("invite-accepted", handleInviteAccepted);
    return () => window.removeEventListener("invite-accepted", handleInviteAccepted);
  }, [fetchProjects]);

  // PATH 2: on every mount (e.g. user switches to Recent tab after accepting
  // an invite on the Team tab), check the sessionStorage flag and re-fetch.
  useEffect(() => {
    if (currentUserId === null) return;
    const pending = sessionStorage.getItem("pendingDashboardRefresh");
    if (pending === "1") {
      console.log("📬 pendingDashboardRefresh flag found — re-fetching on mount");
      sessionStorage.removeItem("pendingDashboardRefresh");
      fetchProjects(currentUserId, workspaceId);
    }
  }, [currentUserId, workspaceId, fetchProjects]);

  const myProjects = projects.filter((p) => p.user_id === currentUserId);
  const sharedProjects = projects.filter((p) => p.user_id !== currentUserId);

  // =========================
  // HANDLERS
  // =========================
  const handleRename = async (id: number) => {
    const newName = prompt("Enter new project name:");
    if (!newName?.trim()) return;

    setProjects((prev) =>
      prev.map((p) => (p.dashboard_id === id ? { ...p, title: newName.trim() } : p))
    );

    try {
      await fetch(`http://127.0.0.1:8000/dashboards/${id}?user_id=${currentUserId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${sessionStorage.getItem("token")}`,
        },
        body: JSON.stringify({ title: newName.trim() }),
      });
    } catch (err) {
      console.error("Failed to save renamed title to backend", err);
    }
  };

  const handleDelete = async (id: number) => {
    if (!currentUserId) return;

    const result = await Swal.fire({
      title: "Are you sure?",
      text: "This project will be moved to trash.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#d33",
      confirmButtonText: "Yes, delete it",
    });

    if (!result.isConfirmed) return;

    try {
      const res = await fetch(
        `http://127.0.0.1:8000/dashboards/${id}?user_id=${currentUserId}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${sessionStorage.getItem("token")}` },
        }
      );

      if (!res.ok) throw new Error("Delete failed");
      setProjects((prev) => prev.filter((p) => p.dashboard_id !== id));
      Swal.fire({ title: "Deleted!", icon: "success", timer: 1500, showConfirmButton: false });
    } catch (err) {
      console.error("❌ Delete error:", err);
      Swal.fire("Error!", "Failed to delete project.", "error");
    }
  };

  const handleShare = (id: number) => {
    const url = `${window.location.origin}/dashboard/${id}`;
    navigator.clipboard.writeText(url).then(() => {
      Swal.fire({
        title: "Link copied!",
        text: "Share this link with your collaborators.",
        icon: "success",
        timer: 1500,
        showConfirmButton: false,
      });
    });
  };

  // =========================
  // RENDER STATES
  // =========================
  if (!currentUserId) {
    return <p className="text-gray-500 p-4">Please log in to view your projects.</p>;
  }

  if (fetchState === "loading") {
    return (
      <div className="flex flex-col items-center justify-center py-16 gap-3 text-gray-400">
        <RefreshCw size={28} className="animate-spin" />
        <p className="text-sm">Loading your projects...</p>
      </div>
    );
  }

  if (fetchState === "error") {
    return (
      <div className="flex flex-col items-center justify-center py-16 gap-4 text-gray-500">
        <WifiOff size={36} className="text-red-400" />
        <p className="font-semibold text-red-500">Could not connect to the server</p>
        <p className="text-sm text-center max-w-xs">{errorMessage}</p>
        <div className="bg-gray-100 rounded-md px-4 py-2 text-xs text-gray-600 font-mono text-center">
          Run in your backend folder:
          <br />
          <span className="text-blue-600">uvicorn main:app --port 8000</span>
        </div>
        <button
          onClick={() => currentUserId && fetchProjects(currentUserId, workspaceId)}
          className="mt-2 flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 transition"
        >
          <RefreshCw size={14} /> Retry
        </button>
      </div>
    );
  }

  if (fetchState === "success" && projects.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-3 text-gray-400">
        <div className="w-14 h-14 rounded-2xl bg-gray-100 flex items-center justify-center">
          <Share2 size={24} className="text-gray-300" />
        </div>
        <p className="font-medium text-gray-500">No projects yet</p>
        <p className="text-sm text-center max-w-xs">
          Upload a dataset to create your first dashboard, or ask a teammate to invite you to a workspace.
        </p>
      </div>
    );
  }

  // =========================
  // MAIN GRID
  // =========================
  return (
    <div className="space-y-10">

      {myProjects.length > 0 && (
        <section>
          <SectionHeader title="My Projects" count={myProjects.length} />
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <AnimatePresence>
              {myProjects.map((project) => (
                <ProjectCard
                  key={project.dashboard_id}
                  project={project}
                  currentUserId={currentUserId}
                  handleDelete={handleDelete}
                  handleRename={handleRename}
                  handleShare={handleShare}
                />
              ))}
            </AnimatePresence>
          </div>
        </section>
      )}

      {sharedProjects.length > 0 && (
        <section>
          <SectionHeader title="Shared with Me" count={sharedProjects.length} />
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <AnimatePresence>
              {sharedProjects.map((project) => (
                <ProjectCard
                  key={project.dashboard_id}
                  project={project}
                  currentUserId={currentUserId}
                  handleDelete={handleDelete}
                  handleRename={handleRename}
                  handleShare={handleShare}
                />
              ))}
            </AnimatePresence>
          </div>
        </section>
      )}

    </div>
  );
}