import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import TopBar from "../components/layout/TopBar";
import WorkspaceSideBar from "../components/workspace/WorksapceSideBar";
import TrashView from "../components/workspace/views/TrashView";
import RecentView from "../components/workspace/views/RecentView";
import TeamView from "../components/workspace/views/TeamView";
import PersonalView from "../components/workspace/views/PersonalView";
import CreateView from "../components/workspace/views/CreateView";
import SettingsView from "../components/workspace/views/SettingsView";
import UserProfile from "./UserProfile";

type ProjectType = "" | "strategic" | "operational" | "analytical";

type Workspace = {
  workspace_id: number;
  name: string;
  owner_user_id: number;
  is_pending: boolean;
};

export default function DataWorkspace() {
  const navigate = useNavigate();

  // 🛡️ Mount guard — redirect immediately if no session
  useEffect(() => {
    const token = sessionStorage.getItem("token");
    const storedUser = sessionStorage.getItem("user");
    if (!token || !storedUser) {
      navigate("/login", { replace: true });
    }
  }, [navigate]);

  const [activeView, setActiveView] = useState<
    | "create"
    | "recent"
    | "team"
    | "personal"
    | "trash"
    | "settings"
    | "account"
  >("recent");

  const [projectName, setProjectName] = useState("");
  const [projectType, setProjectTypeState] = useState<ProjectType>("strategic");
  const [workspaceId, setWorkspaceId] = useState<number | null>(null);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [showSettings, setShowSettings] = useState(false);

  // ── Workspace fetch — extracted so it can be called from multiple places ──
  const fetchWorkspaces = useCallback(async () => {
    const storedUser = sessionStorage.getItem("user");
    const token = sessionStorage.getItem("token");
    if (!storedUser || !token) return;

    const user = JSON.parse(storedUser);

    try {
      const res = await fetch(
        `http://127.0.0.1:8000/workspaces?user_id=${user.user_id}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );

      if (!res.ok) {
        throw new Error(`Failed to fetch workspaces: ${res.status} ${res.statusText}`);
      }

      const data: Workspace[] = await res.json();

      if (Array.isArray(data) && data.length > 0) {
        setWorkspaces(data);

        // Keep the currently selected workspace if it's still in the list.
        // If none selected yet, pick the first non-pending workspace the user
        // owns or belongs to.
        setWorkspaceId((prev) => {
          if (prev && data.some((w) => w.workspace_id === prev)) {
            return prev; // already valid — keep it
          }
          const active = data.find((w) => !w.is_pending);
          return active ? active.workspace_id : null;
        });
      } else {
        console.warn("No workspaces found for user.");
        setWorkspaces([]);
      }
    } catch (err: unknown) {
      console.error("Failed to fetch workspaces:", err);
    }
  }, []);

  // ── Initial workspace load on mount ───────────────────────────────────────
  useEffect(() => {
    fetchWorkspaces();
  }, [fetchWorkspaces]);

  // ── Listen for invite-accepted so the new workspace appears immediately ───
  //
  // When TeamView dispatches window.dispatchEvent(new CustomEvent("invite-accepted"))
  // after a successful accept, we re-fetch the workspace list. The newly joined
  // workspace now exists in workspace_members so GET /workspaces will include it.
  // We then auto-switch the active view to "recent" so the user lands directly
  // inside their new workspace instead of staring at the invites panel.
  useEffect(() => {
    const handleInviteAccepted = () => {
      console.log("🎉 invite-accepted event received — refreshing workspaces");
      fetchWorkspaces().then(() => {
        // Switch to recent so the user immediately sees the new workspace's dashboards
        setActiveView("recent");
      });
    };

    window.addEventListener("invite-accepted", handleInviteAccepted);
    return () => window.removeEventListener("invite-accepted", handleInviteAccepted);
  }, [fetchWorkspaces]);

  // ── Also check for pendingDashboardRefresh set by TeamView ────────────────
  useEffect(() => {
    const pending = sessionStorage.getItem("pendingDashboardRefresh");
    if (pending === "1") {
      sessionStorage.removeItem("pendingDashboardRefresh");
      fetchWorkspaces();
    }
  }, [activeView, fetchWorkspaces]);

  // ── Upload handler ────────────────────────────────────────────────────────
  const handleUpload = async (payload: {
    file: File;
    projectName: string;
    projectType: string;
  }) => {
    try {
      const storedUser = sessionStorage.getItem("user");
      const user = storedUser ? JSON.parse(storedUser) : null;

      if (!user?.user_id) {
        alert("User not logged in");
        return;
      }

      const formData = new FormData();
      formData.append("file", payload.file);
      formData.append("project_name", payload.projectName);
      formData.append("project_type", payload.projectType);
      formData.append("user_id", String(user.user_id));

      if (workspaceId) {
        formData.append("workspace_id", workspaceId.toString());
      }

      const res = await fetch("http://127.0.0.1:8000/upload-excel", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${sessionStorage.getItem("token")}`,
        },
        body: formData,
      });

      if (!res.ok) {
        const errorText = await res.text();
        throw new Error(`Upload failed: ${res.status} ${res.statusText} - ${errorText}`);
      }

      const data = await res.json();
      console.log("✅ Dashboard created:", data);

      // Refresh workspace list so any auto-created workspace appears in sidebar
      await fetchWorkspaces();

      window.open(`/dashboard/${data.dashboard_id}`, "_blank");
    } catch (error: any) {
      console.error("❌ Upload error:", error);
      alert(`Upload failed!\n${error.message}`);
    }
  };

  // Prevent flicker while redirecting
  if (!sessionStorage.getItem("token") || !sessionStorage.getItem("user")) {
    return null;
  }

  return (
    <div className="h-screen flex flex-col bg-gray-50">
      <TopBar
        onOpenSettings={() => setShowSettings(true)}
        onNavigateAccount={() => setActiveView("account")}
      />

      <div className="flex flex-1 overflow-hidden">
        <div className="bg-white p-0 flex-shrink-0">
          <WorkspaceSideBar
            activeView={activeView}
            setActiveView={setActiveView}
            workspaces={workspaces}
            selectedWorkspaceId={workspaceId}
            onSelectWorkspace={setWorkspaceId}
            onRefreshWorkspaces={fetchWorkspaces}
          />
        </div>

        <div className="flex-1 p-6 overflow-auto bg-white">
          {activeView === "trash"    && <TrashView />}
          {activeView === "recent"   && <RecentView workspaceId={workspaceId} />}
          {activeView === "team"     && (
            <TeamView workspaceId={workspaceId} />
          )}
          {activeView === "personal" && <PersonalView />}
          {showSettings              && <SettingsView onClose={() => setShowSettings(false)} />}
          {activeView === "account"  && <UserProfile />}
          {activeView === "create"   && (
            <CreateView
              onUpload={handleUpload}
              projectName={projectName}
              setProjectName={setProjectName}
              projectType={projectType}
              setProjectType={(v: ProjectType) => setProjectTypeState(v)}
            />
          )}
        </div>
      </div>
    </div>
  );
}