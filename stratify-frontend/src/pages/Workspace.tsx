import { useState } from "react";
import { Input } from "@/components/ui/input";
import { HelpCircle, Settings, User } from "lucide-react";
import TopBar from "../components/layout/TopBar";

import WorkspaceSideBar from "../components/workspace/WorksapceSideBar";

import TrashView from "../components/workspace/views/TrashView";
import RecentView from "../components/workspace/views/RecentView";
import TeamView from "../components/workspace/views/TeamView";
import PersonalView from "../components/workspace/views/PersonalView";
import CreateView from "../components/workspace/views/CreateView";

export default function DataWorkspace() {
  const [activeView, setActiveView] = useState<
    "create" | "recent" | "team" | "personal" | "trash"
  >("recent");

  const [projectName, setProjectName] = useState("");
  const [projectType, setProjectType] = useState("");

  // 🔥 upload handler
  const handleUpload = async (payload: {
    file: File;
    projectName: string;
    projectType: string;
  }) => {
    try {
      const formData = new FormData();
      formData.append("file", payload.file);
      formData.append("project_name", payload.projectName);
      formData.append("project_type", payload.projectType);

      const res = await fetch("http://127.0.0.1:8000/upload-excel", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        const errorText = await res.text();
        throw new Error(`Upload failed: ${res.status} ${res.statusText} - ${errorText}`);
      }

      const data = await res.json();

      console.log("✅ Dashboard created:", data);

      // 🚀 OPEN NEW TAB (Canva-style)
      window.open(`/dashboard/${data.dashboard_id}`, "_blank");

    } catch (error: any) {
      console.error("❌ Upload error:", error);
      alert(`Upload failed!\n${error.message}`);
    }
  };

  return (
    <div className="h-screen flex flex-col bg-gray-50">

      {/* TOP BAR */}
      <div className="h-16 w-full bg-white border-b flex items-center px-4">
        <TopBar />
      </div>

      {/* MAIN */}
      <div className="flex flex-1 overflow-hidden">

        {/* Sidebar */}
        <div className="w-1/4 bg-white p-4">
          <WorkspaceSideBar
            activeView={activeView}
            setActiveView={setActiveView}
          />
        </div>

        {/* CONTENT */}
        <div className="flex-1 p-6 overflow-auto bg-white">

          {activeView === "trash" && <TrashView />}
          {activeView === "recent" && <RecentView />}
          {activeView === "team" && <TeamView />}
          {activeView === "personal" && <PersonalView />}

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