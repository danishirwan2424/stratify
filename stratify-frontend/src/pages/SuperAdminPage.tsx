import { useCallback, useEffect, useState } from "react";
import AdminSidebar from "../components/admin/AdminSidebar";
import UsersPage from "./admin/UsersPage";
import WorkspacesPage from "./admin/WorkspacesPage";
import DashboardsPage from "./admin/DashboardsPage";
import AnalyticsPage from "./admin/AnalyticsPage";
import DatabaseBackup from "./admin/DatabaseBackup";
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

type Tab =
  | "users"
  | "workspaces"
  | "dashboards"
  | "analytics"
  | "database";

export default function SuperAdminPage() {
  const [activeTab, setActiveTab] = useState<Tab>("users");
  const [users, setUsers] = useState<User[]>([]);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [dashboards, setDashboards] = useState<Dashboard[]>([]);
  const [stats, setStats] = useState<any>(null);

  const currentUser = JSON.parse(
    sessionStorage.getItem("user") || "{}"
  );

  if (
    currentUser.role !== "superadmin" &&
    currentUser.role !== "admin"
  ) {
    return (
      <p className="text-red-500 p-6">
        Access Denied
      </p>
    );
  }

  const fetchUsers = useCallback(async () => {
    const res = await fetch(
      "http://localhost:5000/api/admin/users"
    );
    const data = await res.json();
    setUsers(data);
  }, []);

  const fetchWorkspaces = useCallback(async () => {
    const res = await fetch(
      "http://localhost:5000/api/admin/workspaces"
    );
    const data = await res.json();
    setWorkspaces(data);
  }, []);

  const fetchDashboards = useCallback(async () => {
    const res = await fetch(
      "http://localhost:8000/admin/dashboards"
    );
    const data = await res.json();
    setDashboards(data);
  }, []);

  const fetchStats = useCallback(async () => {
    const res = await fetch(
      "http://localhost:5000/api/admin/stats"
    );
    const data = await res.json();
    setStats(data);
  }, []);

  const promote = useCallback(
    async (userId: number) => {
      await fetch(
        "http://localhost:5000/api/admin/promote",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            user_id: userId,
            admin_user_id: currentUser.user_id,
          }),
        }
      );

      fetchUsers();
    },
    [fetchUsers]
  );

  const deleteDashboard = useCallback(
    async (id: number) => {
      if (!confirm("Delete this dashboard?")) return;

      await fetch(
        `http://localhost:8000/admin/delete-dashboard/${id}`,
        {
          method: "DELETE",
        }
      );

      fetchDashboards();
    },
    [fetchDashboards]
  );

  useEffect(() => {
    if (activeTab === "users") {
      fetchUsers();
    }

    if (activeTab === "workspaces") {
      fetchWorkspaces();
    }

    if (activeTab === "dashboards") {
      fetchDashboards();
    }

    if (activeTab === "analytics") {
      fetchStats();
    }
  }, [
    activeTab,
    fetchUsers,
    fetchWorkspaces,
    fetchDashboards,
    fetchStats,
  ]);

  return (
    <div className="h-screen flex flex-col bg-gray-100">

      {/* TOP BAR */}
      <div className="bg-white border-b">
        <TopBar />
      </div>

      <div className="flex flex-1 overflow-hidden">

        {/* SIDEBAR */}
        <div className="w-64 bg-white border-r p-4">
          <AdminSidebar
            activeTab={activeTab}
            setActiveTab={setActiveTab}
          />
        </div>

        {/* MAIN CONTENT */}
        <div className="flex-1 p-6 overflow-auto">

          {/* USERS */}
          {activeTab === "users" && (
            <UsersPage
              users={users}
              currentUser={currentUser}
              refresh={fetchUsers}
              promote={promote}
            />
          )}

          {/* WORKSPACES */}
          {activeTab === "workspaces" && (
            <WorkspacesPage
              workspaces={workspaces}
              refresh={fetchWorkspaces}
            />
          )}

          {/* DASHBOARDS */}
          {activeTab === "dashboards" && (
            <DashboardsPage
              dashboards={dashboards}
              deleteDashboard={deleteDashboard}
            />
          )}

          {/* ANALYTICS */}
          {activeTab === "analytics" && (
            <AnalyticsPage stats={stats} />
          )}

          {/* DATABASE BACKUP */}
          {activeTab === "database" && (
            <DatabaseBackup />
          )}

        </div>
      </div>
    </div>
  );
}