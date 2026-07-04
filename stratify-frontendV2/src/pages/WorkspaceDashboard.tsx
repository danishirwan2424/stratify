import { useState, useEffect, useCallback } from "react";

import WorkspaceSidebar from "../components/workspace/WorksapceSideBar";
import TopBar from "../components/layout/TopBar";

import type { HomeStats, ProjectItem, ActivityItem, InsightItem } from "../components/workspace/views/Home";
import Home from "../components/workspace/views/Home";
import MyProjects from "../components/workspace/views/MyProjects";
import Datasets from "../components/workspace/views/Datasets";
import Dashboard from "../components/workspace/views/Dashboard";
import AIAssistant from "../components/workspace/views/AIAssistant";
import Reports from "../components/workspace/views/Reports";
import Members from "../components/workspace/views/Members";
import Invites from "../components/workspace/views/Invites";
import Settings from "../components/workspace/views/Settings";
import NewProject from "../components/workspace/views/NewProject/NewProject";
 
type WorkspaceView =
  | "home"
  | "projects"
  | "datasets"
  | "dashboard"
  | "ai"
  | "reports"
  | "members"
  | "invites"
  | "settings"
  | "newProject";
 
export default function WorkspaceDashboard() {
  const user = JSON.parse(sessionStorage.getItem("user") || "{}");
  const currentWorkspaceId = user.workspace_id || 1;

  const [activeView, setActiveView] = useState<WorkspaceView>("home");
  const [stats, setStats] = useState<HomeStats | null>(null);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [insights, setInsights] = useState<InsightItem[]>([]);
  const [loading, setLoading] = useState(true);

  // 1. Wrapped in a useCallback so it can be called cleanly from inside inner views
  const loadHomeData = useCallback(async () => {
    try {
      setLoading(true);
      const token = user?.token || sessionStorage.getItem("token");

      const authHeaders = {
        "Content-Type": "application/json",
        ...(token ? { "Authorization": `Bearer ${token}` } : {}) // ⚡ Dynamically inject the token if it exists
      };

      const [
        statsRes,
        projectsRes,
        activityRes,
        insightsRes,
      ] = await Promise.all([
        fetch("http://localhost:5000/api/home/stats", { headers: authHeaders }),
        fetch("http://localhost:5000/api/home/projects", { headers: authHeaders }),
        fetch("http://localhost:5000/api/home/activity", { headers: authHeaders }),
        fetch("http://localhost:5000/api/home/insights", { headers: authHeaders }),
      ]);

      if (projectsRes.status === 401) {
         console.warn("Session expired or token mismatch returned from gateway.");
      }

      setStats(await statsRes.json());
      setProjects(await projectsRes.json());
      setActivities(await activityRes.json());
      setInsights(await insightsRes.json());

    } catch (err) {
      console.error("Failed to load Home data context metrics:", err);
    } finally {
      setLoading(false);
    }
  }, [user?.token]);

  // 2. Initial execution hook on mount
  useEffect(() => {
    loadHomeData();
  }, [loadHomeData]);

  // 3. Callback execution trigger when wizard completes
const handleProjectCreatedComplete = (config: { objective: string; instructions: string }) => {
  // 1. Refresh home panel metrics behind the scenes
  loadHomeData(); 
  
  // 2. Format query string and open Canvas window in a clean tab instance
  const queryParams = new URLSearchParams({
    objective: config.objective,
    instructions: config.instructions
  }).toString();

  // Target dynamic ID (grabs the latest active project item context)
  const targetId = projects[0]?.project_id || 1; 
  
  window.open(`/canvas/${targetId}?${queryParams}`, "_blank");

  // 3. Keep current parent view anchored on 'home' dashboard
  setActiveView("home"); 
};

  const renderView = () => {
    switch (activeView) {
      case "datasets":
        return <Datasets />;

      case "dashboard":
        return <Dashboard />;

      case "ai":
        return <AIAssistant />;

      case "reports":
        return <Reports />;

      case "members":
        return <Members />;

      case "invites":
        return <Invites />;

      case "settings":
        return <Settings />;
      
      case "newProject":
        return (
          <NewProject
            workspaceId={currentWorkspaceId}
            onCancel={() => setActiveView("home")}
            onProjectCreated={handleProjectCreatedComplete} // Automatically handles database re-querying
          />
        );

      case "projects":
        return (
          <MyProjects 
            onCreateProject={() => setActiveView("newProject")} />);

      default:
        return (
          <Home
            userName={user.username}
            stats={stats}
            projects={projects}
            activities={activities}
            insights={insights}
            isLoading={loading}
            onCreateProject={() => setActiveView("newProject")}
            onUploadDataset={() => setActiveView("newProject")}
            onViewAllProjects={() => setActiveView("projects")}
          />
        );
    }
  };

  return (
    <div className="flex h-screen bg-gray-100">
      <WorkspaceSidebar
        activeView={activeView}
        setActiveView={setActiveView}
      />

      <div className="flex flex-col flex-1">
        <TopBar />
        <main className="flex-1 overflow-y-auto">
          {renderView()}
        </main>
      </div>
    </div>
  );
}