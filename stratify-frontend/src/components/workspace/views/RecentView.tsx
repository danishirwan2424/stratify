import { useEffect, useState, useCallback } from "react";
import DashboardRenderer from "../../dashboard/DashboardRenderer";
import { MoreVertical, Trash2, Pencil, Share2, RefreshCw, WifiOff } from "lucide-react";
import Swal from "sweetalert2";

type Dashboard = {
  dashboard_id: number;
  title: string;
  created_at: string;
  layout_config: any;
  user_id: number;
};

type FetchState = "idle" | "loading" | "success" | "error";

// =========================
// HELPER: safely parse user from localStorage
// =========================
function getCurrentUser(): { user_id: number } | null {
  try {
    const raw = localStorage.getItem("user");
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
function ProjectCard({ project, handleDelete, handleRename, handleShare }: any) {
  const [openMenu, setOpenMenu] = useState(false);

  const charts = project.layout_config?.charts || [];
  const data = project.layout_config?.data || [];

  return (
    <div
      className="group relative p-4 border rounded-lg bg-white hover:shadow-md transition cursor-pointer flex flex-col justify-between select-none"
      onClick={() => window.open(`/dashboard/${project.dashboard_id}`, "_blank")}
    >
      <div>
        <h4 className="font-semibold pr-6 truncate">{project.title}</h4>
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
            onClick={() => { handleRename(project.dashboard_id); setOpenMenu(false); }}
            className="flex items-center gap-2 w-full px-3 py-2 hover:bg-gray-100 text-sm"
          >
            <Pencil size={14} /> Rename
          </button>
          <button
            onClick={() => { handleShare(project.dashboard_id); setOpenMenu(false); }}
            className="flex items-center gap-2 w-full px-3 py-2 hover:bg-gray-100 text-sm"
          >
            <Share2 size={14} /> Share
          </button>
          <button
            onClick={() => { handleDelete(project.dashboard_id); setOpenMenu(false); }}
            className="flex items-center gap-2 w-full px-3 py-2 hover:bg-red-50 text-red-600 text-sm"
          >
            <Trash2 size={14} /> Delete
          </button>
        </div>
      )}
    </div>
  );
}

// =========================
// MAIN VIEW
// =========================
export default function RecentView() {
  const [projects, setProjects] = useState<Dashboard[]>([]);
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  const [fetchState, setFetchState] = useState<FetchState>("idle");
  const [errorMessage, setErrorMessage] = useState<string>("");

  // Read user once on mount
  useEffect(() => {
    const user = getCurrentUser();
    if (!user) {
      console.warn("❌ No valid user in localStorage.");
      return;
    }
    setCurrentUserId(user.user_id);
  }, []);

  // Fetch dashboards — wrapped in useCallback so retry button can call it too
  const fetchProjects = useCallback(async (userId: number) => {
    setFetchState("loading");
    setErrorMessage("");

    try {
      const res = await fetch(`http://127.0.0.1:8000/dashboards?user_id=${userId}`);

      if (!res.ok) throw new Error(`Server returned ${res.status}`);

      const data: Dashboard[] = await res.json();

      // Client-side safety filter: never render another user's projects
      const ownProjects = data.filter((p) => p.user_id === userId);
      if (ownProjects.length !== data.length) {
        console.warn(
          `⚠️ Filtered out ${data.length - ownProjects.length} project(s) belonging to other users.`
        );
      }

      setProjects(ownProjects);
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

  // Trigger fetch when userId is ready
  useEffect(() => {
    if (!currentUserId) return;
    fetchProjects(currentUserId);
  }, [currentUserId, fetchProjects]);

  // =========================
  // RENAME (UI only)
  // =========================
const handleRename = async (id: number) => {
  const newName = prompt("Enter new project name:");
  if (!newName) return;

  // 1. Update UI Instantly (Optimistic UI Update)
  setProjects((prev) =>
    prev.map((p) => (p.dashboard_id === id ? { ...p, title: newName } : p))
  );

  // 2. ⚠️ Make sure to persist this to your database!
  try {
    await fetch(`http://127.0.0.1:8000/dashboards/${id}?user_id=${currentUserId}`, {
      method: "PATCH", // or PUT depending on your FastAPI setup
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: newName }),
    });
  } catch (err) {
    console.error("Failed to save renamed title to backend", err);
  }
};

  // =========================
  // DELETE
  // =========================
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
        { method: "DELETE" }
      );

      if (!res.ok) throw new Error("Delete failed");

      setProjects((prev) => prev.filter((p) => p.dashboard_id !== id));

      Swal.fire({ title: "Deleted!", icon: "success", timer: 1500, showConfirmButton: false });
    } catch (err) {
      console.error("❌ Delete error:", err);
      Swal.fire("Error!", "Failed to delete project.", "error");
    }
  };

  // =========================
  // SHARE
  // =========================
  const handleShare = (id: number) => {
    const url = `${window.location.origin}/dashboard/${id}`;
    navigator.clipboard.writeText(url);
    alert("Link copied!");
  };

  // =========================
  // RENDER STATES
  // =========================
  if (!currentUserId) {
    return <p className="text-gray-500">Please log in to view your projects.</p>;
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
          onClick={() => fetchProjects(currentUserId)}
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
          {projects.map((project) => (
            <ProjectCard
              key={project.dashboard_id}
              project={project}
              handleDelete={handleDelete}
              handleRename={handleRename}
              handleShare={handleShare}
            />
          ))}
        </div>
      )}
    </div>
  );
}
