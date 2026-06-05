import { useEffect, useState } from "react";
import DashboardRenderer from "../../dashboard/DashboardRenderer";
import { MoreVertical, Trash2, Pencil, Share2 } from "lucide-react";
import Swal from "sweetalert2";

type Dashboard = {
  dashboard_id: number;
  title: string;
  created_at: string;
  layout_config: any;
  user_id: number;
};

// =========================
// HELPER: safely parse user from localStorage
// Returns null if missing, malformed, or missing user_id
// =========================
function getCurrentUser(): { user_id: number } | null {
  try {
    const raw = localStorage.getItem("user");
    if (!raw) return null;

    const parsed = JSON.parse(raw);

    // Must have a valid numeric user_id
    if (!parsed?.user_id || typeof parsed.user_id !== "number") return null;

    return parsed;
  } catch {
    return null;
  }
}

// =========================
// PROJECT CARD
// =========================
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

      {/* Mini Preview Container Box */}
      <div className="mt-3 h-40 bg-[#f8f8fc] rounded-xl border border-gray-100 overflow-hidden relative w-full select-none pointer-events-none">
        {charts.length > 0 ? (
          <div 
            className="absolute origin-top-left"
            style={{
              width: "250%", 
              height: "250%",
              transform: "scale(0.40)",
              // CRUCIAL: Absolute interface blocking overrides
              pointerEvents: "none",
              userSelect: "none",
              WebkitUserSelect: "none",
            }}
            // CRUCIAL: Blocks any remaining native event captures out of the grid engine
            onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
          >
            {/* 
              We omit 'onRemove' and 'onLayoutChange' here! 
              Without these callbacks, DashboardRenderer will naturally lock down 
              and won't fire mutations or expose interaction handles.
            */}
            <DashboardRenderer charts={charts} data={data} />
          </div>
        ) : (
          <div className="flex items-center justify-center h-full text-gray-400 text-sm bg-gray-50">
            No preview
          </div>
        )}
      </div>

      {/* Context Action Triggers */}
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

  // ✅ Read user ONCE on mount into state.
  // Avoids stale closure bugs if localStorage changes mid-session.
  useEffect(() => {
    const user = getCurrentUser();
    if (!user) {
      console.warn("❌ No valid user in localStorage.");
      return;
    }
    setCurrentUserId(user.user_id);
  }, []);

  // ✅ Fetch only after currentUserId is confirmed
  useEffect(() => {
    if (!currentUserId) return;

    fetch(`http://127.0.0.1:8000/dashboards?user_id=${currentUserId}`)
      .then(res => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data: Dashboard[]) => {
        // ✅ CLIENT-SIDE SAFETY FILTER:
        // Even if the API misbehaves, never render another user's projects.
        const ownProjects = data.filter(p => p.user_id === currentUserId);

        if (ownProjects.length !== data.length) {
          console.warn(
            `⚠️ Filtered out ${data.length - ownProjects.length} project(s) belonging to other users.`
          );
        }

        setProjects(ownProjects);
      })
      .catch(err => console.error("❌ Fetch error:", err));
  }, [currentUserId]);

  // =========================
  // RENAME (UI only)
  // =========================
  const handleRename = (id: number) => {
    const newName = prompt("Enter new project name:");
    if (!newName) return;
    setProjects(prev =>
      prev.map(p => p.dashboard_id === id ? { ...p, title: newName } : p)
    );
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

      setProjects(prev => prev.filter(p => p.dashboard_id !== id));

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
  // UI
  // =========================
  if (!currentUserId) {
    return <p className="text-gray-500">Please log in to view your projects.</p>;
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
