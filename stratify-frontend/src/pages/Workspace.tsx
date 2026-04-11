import { useState } from "react";
import { Input } from "@/components/ui/input";
import { HelpCircle, Settings, User } from "lucide-react";
import logo from "../assets/STRATIFY_3.svg";

import WorkspaceSideBar from "../components/workspace/WorksapceSideBar";

import TrashView from "../components/workspace/views/TrashView";
import RecentView from "../components/workspace/views/RecentView";
import TeamView from "../components/workspace/views/TeamView";
import PersonalView from "../components/workspace/views/PersonalView";
import CreateView from "../components/workspace/views/CreateView";

import DashboardRenderer from "../components/dashboard/DashboardRenderer";

export default function DataWorkspace() {
  const [activeView, setActiveView] = useState<
    "create" | "recent" | "team" | "personal" | "trash"
  >("recent");

  const [dashboardData, setDashboardData] = useState<any>(null);

  const [projectName, setProjectName] = useState("");
  const [projectType, setProjectType] = useState("");

  // 🔥 upload handler (used by CreateView)
const handleUpload = async (payload: {
  file: File;
  projectName: string;
  projectType: string;
}) => {
  const formData = new FormData();

  formData.append("file", payload.file);
  formData.append("project_name", payload.projectName);
  formData.append("project_type", payload.projectType);

  const res = await fetch("http://127.0.0.1:8000/upload-excel", {
    method: "POST",
    body: formData,
  });

  const data = await res.json();

  setDashboardData(data.dashboard);
  setActiveView("recent");
};

  return (
    <div className="h-screen flex flex-col bg-gray-50">

      {/* TOP BAR */}
      <div className="h-16 w-full bg-white border-b flex items-center px-4">
        <div className="flex items-center w-1/4">
          <img src={logo} className="h-12 pl-5" />
        </div>

        <div className="flex-1 flex justify-center">
          <Input placeholder="Search datasets..." className="max-w-md" />
        </div>

        <div className="w-1/4 flex justify-end gap-4">
          <button><HelpCircle size={20} /></button>
          <button><Settings size={20} /></button>
          <button><User size={20} /></button>
        </div>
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

          {/* 🧠 DASHBOARD VIEW (IMPORTANT) */}
          {dashboardData && (
            <div className="mb-6">
              <DashboardRenderer data={dashboardData} />
            </div>
          )}

          {/* UI Views */}
          {activeView === "trash" && <TrashView />}
          {activeView === "recent" && <RecentView />}
          {activeView === "team" && <TeamView />}
          {activeView === "personal" && <PersonalView />}

          {/* pass upload handler */}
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