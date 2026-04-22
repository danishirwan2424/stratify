import { useEffect, useState } from "react";

export default function DashboardsPage() {
  const [dashboards, setDashboards] = useState([]);

  const fetchDashboards = async () => {
    const res = await fetch("http://localhost:8000/admin/dashboards");
    const data = await res.json();
    setDashboards(data);
  };

  useEffect(() => {
    fetchDashboards();
  }, []);

  const deleteDashboard = async (id: number) => {
    if (!confirm("Delete this dashboard?")) return;

    await fetch(`http://localhost:8000/admin/delete-dashboard/${id}`, {
      method: "DELETE",
    });

    fetchDashboards();
  };

  return (
    <div>
      <h3 className="text-xl font-semibold mb-4">Dashboard Control</h3>

      {dashboards.map((d: any) => (
        <div key={d.dashboard_id} className="flex justify-between border p-3 mb-2 bg-white rounded">
          <p>{d.title}</p>

          <button
            onClick={() => deleteDashboard(d.dashboard_id)}
            className="text-xs bg-red-600 text-white px-2 py-1 rounded"
          >
            Delete
          </button>
        </div>
      ))}
    </div>
  );
}