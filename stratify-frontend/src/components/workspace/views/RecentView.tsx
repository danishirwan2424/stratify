import { useEffect, useState } from "react";
import DashboardRenderer from "../../dashboard/DashboardRenderer";
import { MoreVertical, Trash2, Pencil, Share2 } from "lucide-react";
import Swal from "sweetalert2";

type Dashboard = {
  dashboard_id: number;
  title: string;
  created_at: string;
  layout_config: any;
};

// =========================
// 🔥 PROJECT CARD COMPONENT
// =========================
function ProjectCard({
  project,
  handleDelete,
  handleRename,
  handleShare,
}: any) {
  const [openMenu, setOpenMenu] = useState(false);

  const firstChart = project.layout_config?.charts?.[0];
  const data = project.layout_config?.data || [];

  return (
    <div
      className="group relative p-4 border rounded-lg bg-white hover:shadow-md transition cursor-pointer"
      onClick={() =>
        window.open(`/dashboard/${project.dashboard_id}`, "_blank")
      }
    >
      {/* TITLE */}
      <h4 className="font-semibold">{project.title}</h4>

      {/* DATE */}
      <p className="text-sm text-gray-500">
        {new Date(project.created_at).toLocaleString()}
      </p>

      {/* PREVIEW */}
      <div className="mt-3 h-32 bg-gray-50 rounded overflow-hidden">
        {firstChart ? (
          <DashboardRenderer charts={[firstChart]} data={data} />
        ) : (
          <div className="flex items-center justify-center h-full text-gray-400 text-sm">
            No preview
          </div>
        )}
      </div>

      {/* ⋮ MENU BUTTON */}
      <button
        onClick={(e) => {
          e.stopPropagation();
          setOpenMenu(!openMenu);
        }}
        className="absolute top-2 right-2 p-2 rounded opacity-0 group-hover:opacity-100 hover:bg-gray-100"
      >
        <MoreVertical size={16} />
      </button>

      {/* 🔥 DROPDOWN MENU */}
      {openMenu && (
        <div
          className="absolute top-10 right-2 w-36 bg-white border rounded-lg shadow-lg z-10"
          onClick={(e) => e.stopPropagation()}
        >
          {/* RENAME */}
          <button
            onClick={() => handleRename(project.dashboard_id)}
            className="flex items-center gap-2 w-full px-3 py-2 hover:bg-gray-100 text-sm"
          >
            <Pencil size={14} /> Rename
          </button>

          {/* SHARE */}
          <button
            onClick={() => handleShare(project.dashboard_id)}
            className="flex items-center gap-2 w-full px-3 py-2 hover:bg-gray-100 text-sm"
          >
            <Share2 size={14} /> Share
          </button>

          {/* DELETE */}
          <button
            onClick={() => handleDelete(project.dashboard_id)}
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
// 🔥 MAIN VIEW
// =========================
export default function RecentView() {
  const [projects, setProjects] = useState<Dashboard[]>([]);

  useEffect(() => {
    fetch("http://127.0.0.1:8000/dashboards")
      .then(res => res.json())
      .then(data => setProjects(data))
      .catch(err => console.error("❌ Fetch error:", err));
  }, []);
  

  // RENAME (UI only)
const handleRename = (id: number) => {
  const newName = prompt("Enter new project name:");
  if (!newName) return;

  setProjects(prev =>
    prev.map(p =>
      p.dashboard_id === id ? { ...p, title: newName } : p
    )
  );
};


  // DELETE (UI only)
const handleDelete = async (id: number) => {
  const result = await Swal.fire({
    title: "Are you sure?",
    text: "This project will be permanently deleted!",
    icon: "warning",
    showCancelButton: true,
    confirmButtonColor: "#d33",
    cancelButtonColor: "#3085d6",
    confirmButtonText: "Yes, delete it",
  });

  if (!result.isConfirmed) return;

  try {
    const res = await fetch(`http://127.0.0.1:8000/dashboards/${id}`, {
      method: "DELETE",
    });

    if (!res.ok) throw new Error("Delete failed");

    // ✅ Update UI
    setProjects(prev => prev.filter(p => p.dashboard_id !== id));

    // ✅ SUCCESS ALERT
    Swal.fire({
      title: "Deleted!",
      text: "Your project has been deleted.",
      icon: "success",
      timer: 1500,
      showConfirmButton: false,
    });

  } catch (err) {
    console.error("❌ Delete error:", err);

    // ❌ ERROR ALERT
    Swal.fire({
      title: "Error!",
      text: "Failed to delete project.",
      icon: "error",
    });
  }
};

  // SHARE
  const handleShare = (id: number) => {
    const url = `${window.location.origin}/dashboard/${id}`;
    navigator.clipboard.writeText(url);
    alert("Link copied to clipboard!");
  };

  return (
    <div>
      <h3 className="text-lg font-semibold mb-4">Recent Projects</h3>

      {projects.length === 0 ? (
        <p className="text-gray-500">No projects yet</p>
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