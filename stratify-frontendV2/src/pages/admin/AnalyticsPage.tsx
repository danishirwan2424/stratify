import { useEffect, useState } from "react";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Tooltip,
  Legend,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";

type AnalyticsStats = {
  users: number;
  workspaces: number;
  dashboards: number;
  datasets: number;
  members: number;
  pendingInvites: number;
  storageUsed: number;
};

export default function AnalyticsPage() {
  const [stats, setStats] = useState<AnalyticsStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("http://127.0.0.1:8000/admin/analytics")
      .then((res) => {
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }

        return res.json();
      })
      .then((data) => {
        setStats(data);
      })
      .catch((err) => {
        console.error("Failed to load analytics:", err);
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  if (loading) {
    return (
      <div className="p-6">
        <p>Loading analytics...</p>
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="p-6">
        <p className="text-red-500">
          Failed to load analytics data.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold">
          Platform Analytics
        </h2>

        <p className="text-gray-500">
          Real-time platform statistics from Stratify.
        </p>
      </div>

      {/* Overview */}
      <div>
        <h3 className="font-semibold mb-3">
          Platform Overview
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card title="Users" value={stats.users} />
          <Card title="Workspaces" value={stats.workspaces} />
          <Card title="Dashboards" value={stats.dashboards} />
          <Card title="Datasets" value={stats.datasets} />
        </div>
      </div>

      {/* Collaboration */}
      <div>
        <h3 className="font-semibold mb-3">
          Collaboration Analytics
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card
            title="Workspace Members"
            value={stats.members}
          />

          <Card
            title="Pending Invites"
            value={stats.pendingInvites}
          />

          <Card
            title="Storage Used"
            value={`${stats.storageUsed} MB`}
          />
        </div>
      </div>

      
      {/* Charts */}
<div className="grid grid-cols-1 xl:grid-cols-2 gap-6">

  {/* Platform Asset Distribution */}
  <div className="bg-white border rounded-xl p-5 shadow-sm">
    <h3 className="font-semibold mb-4">
      Platform Asset Distribution
    </h3>

    <ResponsiveContainer width="100%" height={320}>
      <PieChart>
        <Pie
          data={[
            { name: "Users", value: stats.users },
            { name: "Workspaces", value: stats.workspaces },
            { name: "Dashboards", value: stats.dashboards },
            { name: "Datasets", value: stats.datasets },
          ]}
          dataKey="value"
          nameKey="name"
          outerRadius={110}
          label
        />

        <Tooltip />
        <Legend />
      </PieChart>
    </ResponsiveContainer>
  </div>

  {/* Collaboration Analytics */}
  <div className="bg-white border rounded-xl p-5 shadow-sm">
    <h3 className="font-semibold mb-4">
      Collaboration Overview
    </h3>

    <ResponsiveContainer width="100%" height={320}>
      <BarChart
        data={[
          {
            metric: "Members",
            value: stats.members,
          },
          {
            metric: "Invites",
            value: stats.pendingInvites,
          },
        ]}
      >
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis dataKey="metric" />
        <YAxis />
        <Tooltip />

        <Bar dataKey="value" radius={[6, 6, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  </div>

</div>
    </div>
  );
}

function Card({
  title,
  value,
}: {
  title: string;
  value: string | number;
}) {
  return (
    <div className="bg-white border rounded-xl p-5 shadow-sm hover:shadow-md transition">
      <p className="text-sm text-gray-500">
        {title}
      </p>

      <h3 className="text-3xl font-bold mt-2">
        {value}
      </h3>
    </div>
  );
}