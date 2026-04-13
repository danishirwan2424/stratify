import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import DashboardRenderer from "../../components/dashboard/DashboardRenderer";
import TopBar from "../layout/TopBar";

export default function DashboardPage() {
  const { id } = useParams();
  const [dashboard, setDashboard] = useState<any>(null);

  useEffect(() => {
    fetch(`http://127.0.0.1:8000/dashboards/${id}`)
      .then(res => res.json())
      .then(data => {
        setDashboard(data.dashboard);
      });
  }, [id]);

  if (!dashboard) {
    return (
      <div className="h-screen flex items-center justify-center">
        Loading dashboard...
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-gray-50">

      {/* 🔝 TOP BAR */}
      <TopBar />

      {/* 🧰 TOOLBAR (Canva-style) */}
      <div className="h-14 bg-white border-b flex items-center px-4 justify-between">
        <h2 className="font-semibold">Dashboard Editor</h2>
        <button
          onClick={() => window.history.back()}
          className="px-3 py-1 text-sm bg-gray-100 rounded hover:bg-gray-200"
        >
          Back
        </button>
      </div>

      {/* 🧠 WORK AREA (20 / 60 / 20 layout) */}
      <div className="flex-1 flex overflow-auto">

        {/* LEFT (20%) */}
        <div className="w-1/5 bg-gray-50"></div>

        {/* CENTER (60%) */}
        <div className="w-3/5 p-6">
          <div className="bg-white rounded-xl shadow-sm p-4 min-h-full">
            <DashboardRenderer
              charts={dashboard.charts || []}
              data={dashboard.data || []}
            />
          </div>
        </div>

        {/* RIGHT (20%) */}
        <div className="w-1/5 bg-gray-50"></div>

      </div>
    </div>
  );
}