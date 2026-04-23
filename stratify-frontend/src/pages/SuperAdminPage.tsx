import { useEffect, useState } from "react";
import AdminSidebar from "../components/admin/AdminSidebar";
import UsersPage from "./admin/UsersPage";
import WorkspacesPage from "./admin/WorkspacesPage";
import DashboardsPage from "./admin/DashboardsPage";
import AnalyticsPage from "./admin/AnalyticsPage";
import TopBar from "../components/layout/TopBar";

type User = {
  user_id: number;
  username: string;
  email: string;
  role: string;
};

type Workspace = {
  workspace_id: number;
  name: string;
};

type Dashboard = {
  dashboard_id: number;
  title: string;
};

export default function SuperAdminPage() {
  const [activeTab, setActiveTab] = useState<
    "users" | "workspaces" | "dashboards" | "analytics"
  >("users");

  const [users, setUsers] = useState<User[]>([]);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [dashboards, setDashboards] = useState<Dashboard[]>([]);
  const [stats, setStats] = useState<any>(null);

  const currentUser = JSON.parse(localStorage.getItem("user") || "{}");

  // 🔐 PROTECT PAGE
  if (currentUser.role !== "superadmin") {
    return <p className="text-red-500 p-6">Access Denied</p>;
  }

  // =========================
  // FETCH FUNCTIONS
  // =========================

  const fetchUsers = async () => {
    const res = await fetch("http://localhost:5000/api/admin/users");
    const data = await res.json();
    setUsers(data);
  };

  const fetchWorkspaces = async () => {
    const res = await fetch("http://localhost:5000/api/admin/workspaces");
    const data = await res.json();
    console.log("🔥 WORKSPACES FROM API:", data);
    setWorkspaces(data);
  };

  const fetchDashboards = async () => {
    const res = await fetch("http://localhost:8000/admin/dashboards");
    const data = await res.json();
    console.log("🔥 DASHBOARDS FROM API:", data);
    setDashboards(data);
  };

  const fetchStats = async () => {
    const res = await fetch("http://localhost:5000/api/admin/stats");
    const data = await res.json();
    setStats(data);
  };

  // =========================
  // ACTIONS
  // =========================

  const promote = async (userId: number) => {
    await fetch("http://localhost:5000/api/admin/promote", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        user_id: userId,
        admin_user_id: currentUser.user_id,
      }),
    });

    fetchUsers();
  };

  const deleteDashboard = async (id: number) => {
    if (!confirm("Delete this dashboard?")) return;

    await fetch(`http://localhost:8000/admin/delete-dashboard/${id}`, {
      method: "DELETE",
    });

    fetchDashboards();
  };

  // =========================
  // LOAD DATA BASED ON TAB
  // =========================

  useEffect(() => {
    if (activeTab === "users") fetchUsers();
    if (activeTab === "workspaces") fetchWorkspaces();
    if (activeTab === "dashboards") fetchDashboards();
    if (activeTab === "analytics") fetchStats();
  }, [activeTab]);

  // =========================
  // UI
  // =========================

return (
  <div className="h-screen flex flex-col bg-gray-100">

    {/* TOPBAR (FULL WIDTH) */}
    <div className="bg-white border-b">
      <TopBar />
    </div>

    {/* BELOW TOPBAR */}
    <div className="flex flex-1 overflow-hidden">

      {/* SIDEBAR */}
      <div className="w-64 bg-white border-r p-4">
        <AdminSidebar
          activeTab={activeTab}
          setActiveTab={setActiveTab}
        />
      </div>

      {/* CONTENT */}
<div className="flex-1 p-6 overflow-auto">

  {activeTab === "users" && (
    <UsersPage
      users={users}
      currentUser={currentUser}
      refresh={fetchUsers}
    />
  )}

  {activeTab === "workspaces" && (
    <WorkspacesPage
      workspaces={workspaces}
      refresh={fetchWorkspaces}
    />
  )}

  {activeTab === "dashboards" && (
    <DashboardsPage
      dashboards={dashboards}
      deleteDashboard={deleteDashboard}
    />
  )}

  {activeTab === "analytics" && (
    <AnalyticsPage stats={stats} />
  )}

</div>

    </div>
  </div>
);
}