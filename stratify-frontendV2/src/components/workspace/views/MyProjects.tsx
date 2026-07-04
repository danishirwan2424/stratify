import { useState, useEffect, useCallback, useMemo } from "react";
import { Search, Plus, FolderOpen, Trash2, X, RotateCw, Check } from "lucide-react";
import ProjectCard from "../../cards/ProjectCard";

interface ProjectMember {
  user_id: string;
  username: string;
  avatar_url?: string | null;
}

interface ProjectItem {
  project_id: string;
  workspace_id: string;
  name: string;
  status: string;
  project_type: string | null;
  datasets: number;
  updated_at: string;
  members?: ProjectMember[];
}

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";
const STATUS_FILTERS = ["all", "active", "draft", "completed", "archived", "paused"];

interface MyProjectsProps {
  onCreateProject?: () => void;
}

function getAuthHeaders() {
  const token = sessionStorage.getItem("token");
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export default function MyProjects({ onCreateProject }: MyProjectsProps) {
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [deleting, setDeleting] = useState(false);

  const loadProjects = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const res = await fetch(`${API_BASE_URL}/api/projects`, {
        headers: getAuthHeaders(),
      });

      if (res.status === 401) {
        sessionStorage.removeItem("token");
        sessionStorage.removeItem("user");
        window.location.replace("/login");
        return;
      }

      if (!res.ok) {
        throw new Error(`Failed to load projects (status ${res.status})`);
      }

      const data = await res.json();
      setProjects(data);
    } catch (err) {
      console.error("Failed to load projects:", err);
      setError("Couldn't load your projects. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const filteredProjects = useMemo(() => {
    return projects.filter((project) => {
      const matchesSearch = project.name
        .toLowerCase()
        .includes(searchTerm.trim().toLowerCase());

      const matchesStatus =
        statusFilter === "all" ||
        project.status?.toLowerCase() === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [projects, searchTerm, statusFilter]);

  // Clear selections that are no longer visible under the current filter
  useEffect(() => {
    const visibleIds = new Set(filteredProjects.map((p) => p.project_id));
    setSelectedIds((prev) => {
      const next = new Set([...prev].filter((id) => visibleIds.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [filteredProjects]);

  const allVisibleSelected =
    filteredProjects.length > 0 &&
    filteredProjects.every((p) => selectedIds.has(p.project_id));

  const someVisibleSelected = selectedIds.size > 0 && !allVisibleSelected;

  const toggleSelectAll = () => {
    if (allVisibleSelected || someVisibleSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredProjects.map((p) => p.project_id)));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const clearSelection = () => setSelectedIds(new Set());

  const handleDeleteSelected = async () => {
    if (selectedIds.size === 0) return;

    const count = selectedIds.size;
    const confirmed = window.confirm(
      `Delete ${count} project${count > 1 ? "s" : ""}? This can't be undone.`
    );
    if (!confirmed) return;

    try {
      setDeleting(true);

      const res = await fetch(`${API_BASE_URL}/api/projects`, {
        method: "DELETE",
        headers: getAuthHeaders(),
        body: JSON.stringify({ project_ids: Array.from(selectedIds) }),
      });

      if (res.status === 401) {
        sessionStorage.removeItem("token");
        sessionStorage.removeItem("user");
        window.location.replace("/login");
        return;
      }

      if (!res.ok) {
        throw new Error(`Failed to delete projects (status ${res.status})`);
      }

      setProjects((prev) => prev.filter((p) => !selectedIds.has(p.project_id)));
      setSelectedIds(new Set());
    } catch (err) {
      console.error("Failed to delete projects:", err);
      alert("Couldn't delete the selected projects. Please try again.");
    } finally {
      setDeleting(false);
    }
  };

  const isSelectionMode = selectedIds.size > 0;

  return (
    <div className="h-full flex flex-col bg-gray-50">
      {/* Page header */}
      <div className="px-6 pt-6 pb-4 shrink-0">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-gray-900">My Projects</h1>
            <p className="text-sm text-gray-500 mt-1">
              Manage all of your Stratify projects in one place.
            </p>
          </div>

          <button
            onClick={onCreateProject}
            className="shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-700 active:bg-violet-800 transition-colors"
          >
            <Plus className="w-4 h-4" />
            New project
          </button>
        </div>
      </div>

      {/* Card containing toolbar + list — the Gmail-style panel */}
      <div className="flex-1 min-h-0 mx-6 mb-6 bg-white rounded-xl border border-gray-200 flex flex-col overflow-hidden">
        {/* Toolbar — swaps entirely into a selection bar, Gmail-style,
            instead of stacking a second bar underneath. */}
        <div className="shrink-0 border-b border-gray-100">
          {isSelectionMode ? (
            <div className="flex items-center gap-3 px-4 h-14">
              <button
                onClick={clearSelection}
                title="Clear selection"
                className="shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-gray-500 hover:bg-gray-100 transition-colors"
              >
                <X className="w-4.5 h-4.5" />
              </button>

              <span className="text-sm font-medium text-gray-700">
                {selectedIds.size} selected
              </span>

              <div className="flex-1" />

              <button
                onClick={handleDeleteSelected}
                disabled={deleting}
                title="Delete selected"
                className="shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-gray-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-gray-500 transition-colors"
              >
                {deleting ? (
                  <RotateCw className="w-4.5 h-4.5 animate-spin" />
                ) : (
                  <Trash2 className="w-4.5 h-4.5" />
                )}
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-3 px-4 h-14">
              {/* Select-all checkbox lives in the toolbar itself, Gmail-style */}
              <button
                onClick={toggleSelectAll}
                disabled={filteredProjects.length === 0}
                title={filteredProjects.length === 0 ? "No projects to select" : "Select all"}
                className="shrink-0 w-5 h-5 rounded-md border border-gray-300 flex items-center justify-center hover:border-violet-400 disabled:opacity-40 disabled:hover:border-gray-300 transition-colors"
              >
                {someVisibleSelected && <span className="w-2.5 h-0.5 rounded-full bg-violet-600" />}
                {allVisibleSelected && filteredProjects.length > 0 && (
                  <Check className="w-3.5 h-3.5 text-violet-600" strokeWidth={3} />
                )}
              </button>

              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search projects"
                  className="w-full pl-9 pr-3 py-1.5 text-sm rounded-lg bg-gray-100 border border-transparent focus:outline-none focus:bg-white focus:border-violet-300 transition-colors"
                />
              </div>

              <div className="flex-1" />

              <div className="flex items-center gap-1">
                {STATUS_FILTERS.map((status) => (
                  <button
                    key={status}
                    onClick={() => setStatusFilter(status)}
                    className={`text-xs font-medium px-3 py-1.5 rounded-full capitalize transition-colors ${
                      statusFilter === status
                        ? "bg-violet-100 text-violet-700"
                        : "text-gray-500 hover:bg-gray-100"
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* List */}
        <div className="flex-1 min-h-0 overflow-y-auto">
          {loading ? (
            <div className="h-full flex items-center justify-center text-sm text-gray-400">
              Loading projects…
            </div>
          ) : error ? (
            <div className="h-full flex flex-col items-center justify-center gap-3 text-sm text-gray-400">
              <p>{error}</p>
              <button
                onClick={loadProjects}
                className="text-violet-600 font-medium hover:underline"
              >
                Try again
              </button>
            </div>
          ) : filteredProjects.length > 0 ? (
            filteredProjects.map((project, idx) => (
              <ProjectCard
                key={project.project_id || `project-fallback-${idx}`}
                id={project.project_id}
                name={project.name}
                status={project.status}
                datasets={project.datasets}
                projectType={project.project_type}
                members={project.members}
                selectable
                selected={selectedIds.has(project.project_id)}
                onToggleSelect={toggleSelectOne}
              />
            ))
          ) : projects.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center gap-3 text-sm text-gray-400">
              <FolderOpen className="w-8 h-8 text-gray-300" />
              <p>No projects yet. Create one to get started.</p>
            </div>
          ) : (
            <div className="h-full flex items-center justify-center text-sm text-gray-400">
              No projects match your search or filter.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
