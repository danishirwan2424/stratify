import { useState } from "react";
import TopBar from "../components/layout/TopBar";

import WorkspaceSideBar from "../components/workspace/WorksapceSideBar";

import TrashView from "../components/workspace/views/TrashView";
import RecentView from "../components/workspace/views/RecentView";
import TeamView from "../components/workspace/views/TeamView";
import PersonalView from "../components/workspace/views/PersonalView";
import CreateView from "../components/workspace/views/CreateView";
import SettingsView from "../components/workspace/views/SettingsView";

export default function DataWorkspace() {
  const [activeView, setActiveView] = useState<
    "create" | "recent" | "team" | "personal" | "trash"| "settings"
  >("recent");

  const [projectName, setProjectName] = useState("");
  const [projectType, setProjectType] = useState("");
  const [workspaceId, setWorkspaceId] = useState<number | null>(1);
  const [showSettings, setShowSettings] = useState(false);

  // 🔥 upload handler
const handleUpload = async (payload: {
  file: File;
  projectName: string;
  projectType: string;
}) => {
  try {
    const storedUser = sessionStorage.getItem("user");
    const user = storedUser ? JSON.parse(storedUser) : null;

    console.log("UPLOAD USER:", user);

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
      // Ensure this is not null/undefined when uploading from a workspace tab view!
      formData.append("workspace_id", workspaceId.toString()); 
    }

    // Select endpoint based on project type
    let endpoint = "";

    switch (payload.projectType) {
      case "strategic":
        endpoint = "http://127.0.0.1:8000/upload-strategic";
        break;

      case "operational":
        endpoint = "http://127.0.0.1:8000/upload-operational";
        break;

      case "analytical":
        endpoint = "http://127.0.0.1:8000/upload-analytical";
        break;

      default:
        alert("Please select a project type");
        return;
    }

    console.log("Sending to:", endpoint);

const res = await fetch(endpoint, {
  method: "POST",
  headers: {
    // ✅ Attaches your tab-isolated token to your upload API request
    "Authorization": `Bearer ${sessionStorage.getItem("token")}`
  },
  body: formData,
});

    if (!res.ok) {
      const errorText = await res.text();
      throw new Error(
        `Upload failed: ${res.status} ${res.statusText} - ${errorText}`
      );
    }

    const data = await res.json();

    console.log("✅ Dashboard created:", data);

    window.open(`/dashboard/${data.dashboard_id}`, "_blank");

  } catch (error: any) {
    console.error("❌ Upload error:", error);
    alert(`Upload failed!\n${error.message}`);
  }
};


  return (
    <div className="h-screen flex flex-col bg-gray-50">

      {/* TOP BAR */}
      <TopBar onOpenSettings={() => setShowSettings(true)} />

      {/* MAIN */}
      <div className="flex flex-1 overflow-hidden">

        {/* Sidebar */}
        <div className="bg-white p-0 flex-shrink-0">
          <WorkspaceSideBar
            activeView={activeView}
            setActiveView={setActiveView}
          />
        </div>

        {/* CONTENT */}
        <div className="flex-1 p-6 overflow-auto bg-white">

          {activeView === "trash" && <TrashView />}
          {activeView === "recent" && <RecentView />}
          {activeView === "team" && (<TeamView workspaceId={workspaceId} />)}
          {activeView === "personal" && <PersonalView />}
          {showSettings && (<SettingsView onClose={() => setShowSettings(false)} />)}
 
          {activeView === "create" && (
            <CreateView
              onUpload={handleUpload}
              projectName={projectName}
              setProjectName={setProjectName}
              projectType={projectType}
              setProjectType={setProjectType}
            />
          )}

        </div>
      </div>
    </div>
  );
}