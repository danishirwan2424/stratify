import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import DashboardRenderer from "../../components/dashboard/DashboardRenderer";
import TopBar from "../layout/TopBar";
import ChatbotPanel from "../../components/ai/ChatbotPanel";

export default function DashboardPage() {
  const { id } = useParams();
  const [dashboard, setDashboard] = useState<any>(null);

  useEffect(() => {
    fetch(`http://127.0.0.1:8000/dashboards/${id}`)
      .then(res => res.json())
      .then(data => setDashboard(data.dashboard));
  }, [id]);

  if (!dashboard) {
    return (
      <div className="h-screen flex items-center justify-center">
        Loading...
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-gray-50">

      {/* 🔝 TOP BAR */}
      <TopBar />

      {/* 🧰 TOOLBAR */}
      <div className="h-14 bg-white border-b flex items-center px-4 justify-between">
        <h2 className="font-semibold">Dashboard Editor</h2>
        <button
          onClick={() => window.history.back()}
          className="px-3 py-1 bg-gray-100 rounded"
        >
          Back
        </button>
      </div>

      {/* 🧠 WORK AREA */}
      <div className="flex-1 flex overflow-hidden">

        {/* LEFT (20%) */}
        <div className="w-1/5 bg-white border-r p-4">
          <h3 className="font-semibold mb-3">Tools</h3>
          <button className="w-full mb-2 p-2 bg-gray-100 rounded">
            Add Chart
          </button>
          <button className="w-full mb-2 p-2 bg-gray-100 rounded">
            Add KPI
          </button>
        </div>

        {/* CENTER (60%) */}
        <div className="w-3/5 bg-gray-100 p-6 overflow-auto flex justify-center">
          <div className="w-full max-w-5xl bg-white rounded-xl shadow-sm p-6">
            <DashboardRenderer
              charts={dashboard.charts || []}
              data={dashboard.data || []}
            />
          </div>
        </div>

        {/* RIGHT (20%) — AI */}
  
        <ChatbotPanel
          dashboard={dashboard}
          onAction={(action) => {

            // 🔥 ADD CHART
            if (action.action === "add_chart") {
              setDashboard(prev => ({
                ...prev,
                charts: [...prev.charts, action.chart],
              }));
            }

            // 🔥 ADD KPI
            if (action.action === "add_kpi") {
              setDashboard(prev => ({
                ...prev,
                charts: [
                  ...prev.charts,
                  {
                    type: "kpi_card",
                    metric: action.metric,
                    title: `Total ${action.metric}`
                  }
                ],
              }));
            }

            // 🔥 UPDATE CHART TYPE
            if (action.action === "update_chart_type") {
              setDashboard(prev => ({
                ...prev,
                charts: prev.charts.map(c => ({
                  ...c,
                  type: action.chart_type,
                })),
              }));
            }

            // 🔥 REMOVE LAST CHART
            if (action.action === "remove_last_chart") {
              setDashboard(prev => ({
                ...prev,
                charts: prev.charts.slice(0, -1),
              }));
            }

          }}
        />

      </div>
    </div>
  );
}