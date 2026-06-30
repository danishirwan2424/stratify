import { useState, useEffect } from "react";

import WorkspaceSidebar from "../components/workspace/WorksapceSideBar";
import TopBar from "../components/layout/TopBar";

import type { HomeStats, ProjectItem, ActivityItem, InsightItem,} from "../components/workspace/views/Home";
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
 
export default function WorkspaceDashboard() {
  const user = JSON.parse(sessionStorage.getItem("user") || "{}");
  const [activeView, setActiveView] = useState("home");
  const [stats, setStats] = useState<HomeStats | null>(null);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [insights, setInsights] = useState<InsightItem[]>([]);
  const [loading, setLoading] = useState(true);

  const renderView = () => {
    switch (activeView) {
      case "projects":
        return <MyProjects />;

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
            onCancel={() => setActiveView("home")}
          />
        );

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
          />
        );
    }
  };

useEffect(() => {
  async function loadHome() {
    try {
      setLoading(true);

      const [
        statsRes,
        projectsRes,
        activityRes,
        insightsRes,
      ] = await Promise.all([
        fetch("http://localhost:5000/api/home/stats"),
        fetch("http://localhost:5000/api/home/projects"),
        fetch("http://localhost:5000/api/home/activity"),
        fetch("http://localhost:5000/api/home/insights"),
      ]);

      setStats(await statsRes.json());
      setProjects(await projectsRes.json());
      setActivities(await activityRes.json());
      setInsights(await insightsRes.json());

    } catch (err) {
      console.error("Failed to load Home:", err);
    } finally {
      setLoading(false);
    }
  }

  loadHome();
}, []);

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