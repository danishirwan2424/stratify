import { useEffect, useState, useCallback } from "react";
import DashboardRenderer from "../../dashboard/DashboardRenderer";
import { MoreVertical, Trash2, Pencil, Share2, RefreshCw, WifiOff } from "lucide-react";
import Swal from "sweetalert2";
import { motion, AnimatePresence } from "framer-motion";

type Dashboard = {
  dashboard_id: number;
  title: string;
  created_at: string;
  layout_config: any;
  user_id: number;
  workspace_id: number;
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
function ProjectCard({ project, currentUserId, handleDelete, handleRename, handleShare }: any) {
  const [openMenu, setOpenMenu] = useState(false);

  const charts = project.layout_config?.charts || [];
  const data = project.layout_config?.data || [];
  
  const isCreator = project.user_id === currentUserId; // ✅ Check if user is the author
  const isShared = project.user_id !== currentUserId;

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
            <span className="text-[10px] bg-blue-50 text-blue-600 border border-blue-100 px-2 py-0.5 rounded-full font-medium shrink-0">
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
            onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
          >
            <DashboardRenderer charts={charts} data={data} />
          </div>
        ) : (
          <div className="flex items-center justify-center h-full text-gray-400 text-sm bg-gray-50">
            No preview
          </div>
        )}
      </div>

      {/* Context Menu Trigger */}
      <button
        onClick={(e) => { e.stopPropagation(); setOpenMenu(!openMenu); }}
        className="absolute top-2 right-2 p-2 rounded opacity-0 group-hover:opacity-100 hover:bg-gray-100 transition-opacity"
      >
        <MoreVertical size={16} />
      </button>

      {openMenu && (
        <div
          className="absolute top-10 right-2 w-36 bg-white border rounded-lg shadow-lg z-50"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            onClick={() => { handleShare(project.dashboard_id); setOpenMenu(false); }}
            className="flex items-center gap-2 w-full px-3 py-2 hover:bg-gray-100 text-sm"
          >
            <Share2 size={14} /> Share
          </button>

          {/* ✅ FIX 1: Only allow creators to mutate dashboard properties */}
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
        </div>
      )}
    </motion.div>
  );
}

// =========================
// MAIN VIEW
// =========================
// ✅ FIX 2: Accept workspaceId from parent state hook context
export default function RecentView({ workspaceId }: { workspaceId: number | null }) {
  const [projects, setProjects] = useState<Dashboard[]>([]);
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  const [fetchState, setFetchState] = useState<FetchState>("idle");
  const [errorMessage, setErrorMessage] = useState<string>("");

  useEffect(() => {
    const user = getCurrentUser();
    if (!user) {
      console.warn("❌ No valid user in sessionStorage.");
      return;
    }
    setCurrentUserId(user.user_id);
  }, []);

  // ✅ FIX 3: Dynamic parameter signature incorporating active workspace context
  const fetchProjects = useCallback(async (userId: number, wsId: number | null) => {
    setFetchState("loading");
    setErrorMessage("");

    try {
      const token = sessionStorage.getItem("token");

      // ✅ FIX 4: Build dynamic query parameters incorporating active workspace scope
      let url = `http://127.0.0.1:8000/dashboards?user_id=${userId}`;
      if (wsId) {
        url += `&workspace_id=${wsId}`;
      }

      const res = await fetch(url, {
        method: "GET",
        headers: {
          "Authorization": `Bearer ${token}`
        }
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

  // ✅ FIX 5: Automatically re-run effect thread when workspace switches
  useEffect(() => {
    if (!currentUserId) return;
    fetchProjects(currentUserId, workspaceId);
  }, [currentUserId, workspaceId, fetchProjects]);

  const handleRename = async (id: number) => {
    const newName = prompt("Enter new project name:");
    if (!newName) return;

    setProjects((prev) =>
      prev.map((p) => (p.dashboard_id === id ? { ...p, title: newName } : p))
    );

    try {
      await fetch(`http://127.0.0.1:8000/dashboards/${id}?user_id=${currentUserId}`, {
        method: "PATCH",
        headers: { 
          "Content-Type": "application/json",
          "Authorization": `Bearer ${sessionStorage.getItem("token")}` 
        },
        body: JSON.stringify({ title: newName }),
      });
    } catch (err) {
      console.error("Failed to save renamed title to backend", err);
    }
  };

  const handleDelete = async (id: number) => {
    if (!currentUserId) return;

    const result = await Swal.fire({
      title: "Are you sure?",
      text: "This project will be permanently deleted!",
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
          headers: {
            "Authorization": `Bearer ${sessionStorage.getItem("token")}`
          }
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
    navigator.clipboard.writeText(url);
    alert("Link copied!");
  };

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
          Run in your backend folder:<br />
          <span className="text-blue-600">uvicorn main:app --port 8000</span>
        </div>
        <button
          onClick={() => fetchProjects(currentUserId, workspaceId)}
          className="mt-2 flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 transition"
        >
          <RefreshCw size={14} /> Retry
        </button>
      </div>
    );
  }

  return (
    <div>
      <h3 className="text-lg font-semibold mb-4">Recent Projects</h3>

      {projects.length === 0 ? (
        <p className="text-gray-500">No projects yet.</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <AnimatePresence>
            {projects.map((project) => (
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
      )}
    </div>
  );
}