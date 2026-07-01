import { useState, useEffect } from "react";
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
  const [workspaceId, setWorkspaceId] = useState<number | null>(1);
  const [showSettings, setShowSettings] = useState(false);
 
  useEffect(() => {
    const storedUser = sessionStorage.getItem("user");
    const token = sessionStorage.getItem("token");
    if (!storedUser || !token) return;

    const user = JSON.parse(storedUser);

    fetch(`http://127.0.0.1:8000/workspaces?user_id=${user.user_id}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => {
        if (!res.ok) {
          throw new Error(`Failed to fetch workspaces: ${res.status} ${res.statusText}`);
        }
        return res.json();
      })
      .then((data) => {
        console.log("Selected workspace:", workspaceId);
        if (Array.isArray(data) && data.length > 0) {
          // Pick the first non-pending workspace they own or belong to
          const active = data.find((w) => !w.is_pending);
          if (active) {
            setWorkspaceId(active.workspace_id);
          } else {
            console.warn("No active workspace found for user.");
          }
        } else {
          console.warn("No workspaces found for user.");
        }
      })
      .catch((err: unknown) => console.error("Failed to fetch workspaces:", err));
  }, []);

const handleUpload = async (payload: {
    file: File;
    projectName: string;
    projectType: string;
  }) => {
    try {
      // 1. Authenticate user before doing anything else
      const storedUser = sessionStorage.getItem("user");
      const user = storedUser ? JSON.parse(storedUser) : null;

      if (!user?.user_id) {
        alert("User not logged in");
        return;
      }

      // 2. Initialize a single FormData object cleanly
      const formData = new FormData();
      formData.append("file", payload.file);
      formData.append("project_name", payload.projectName);
      formData.append("project_type", payload.projectType);
      formData.append("user_id", String(user.user_id));

      // 3. Conditionally append workspace tracking parameters if active
      if (workspaceId) {
        formData.append("workspace_id", workspaceId.toString());
      }

      // 🚀 Option C Tags Integration: 
      // If your backend endpoint (http://127.0.0.1:8000/upload-excel) expects optional tagging strings,
      // you can safely append them here under your fresh formData instance like this:
      // formData.append("tags", "Medical, Cleaned");

      const endpoint = "http://127.0.0.1:8000/upload-excel";
      const res = await fetch(endpoint, {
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
          <WorkspaceSideBar activeView={activeView} setActiveView={setActiveView} />
        </div>

        <div className="flex-1 p-6 overflow-auto bg-white">
          {activeView === "trash" && <TrashView />}
          {activeView === "recent" && <RecentView />}
          {activeView === "team" && <TeamView workspaceId={workspaceId ? Number(workspaceId) : null} />}
          {activeView === "personal" && <PersonalView />}
          {showSettings && <SettingsView onClose={() => setShowSettings(false)} />}
          {activeView === "account" && <UserProfile />}
          {activeView === "create" && (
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