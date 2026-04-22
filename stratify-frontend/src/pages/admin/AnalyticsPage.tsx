import { useEffect, useState } from "react";

export default function AnalyticsPage() {
  const [stats, setStats] = useState<any>(null);

  useEffect(() => {
    fetch("http://localhost:5000/api/admin/stats")
      .then((res) => res.json())
      .then(setStats);
  }, []);

  if (!stats) return <p>Loading...</p>;

  return (
    <div>
      <h3 className="text-xl font-semibold mb-4">System Analytics</h3>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded shadow">
          <p>Users</p>
          <p className="text-xl font-bold">{stats.users}</p>
        </div>

        <div className="bg-white p-4 rounded shadow">
          <p>Workspaces</p>
          <p className="text-xl font-bold">{stats.workspaces}</p>
        </div>

        <div className="bg-white p-4 rounded shadow">
          <p>Dashboards</p>
          <p className="text-xl font-bold">{stats.dashboards}</p>
        </div>
      </div>
    </div>
  );
}