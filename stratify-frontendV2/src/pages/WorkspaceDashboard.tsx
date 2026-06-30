import { useNavigate } from "react-router-dom";

export default function WorkspaceDashboard() {
  const navigate = useNavigate();

  const user = JSON.parse(sessionStorage.getItem("user") || "{}");

  return (
    <main className="flex-1 bg-gray-50 min-h-screen overflow-y-auto">
 
      {/* Hero */}
      <section className="px-10 pt-10">
        <h1 className="text-4xl font-bold text-gray-900">
          Welcome back,
          <span className="text-indigo-600"> {user.username || "User"} 👋</span>
        </h1>

        <p className="text-gray-500 mt-3 text-lg">
          What would you like to analyze today?
        </p>

        <div className="flex gap-4 mt-8">
          <button
            onClick={() => navigate("/workspace")}
            className="px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold transition"
          >
            + New Project
          </button>

          <button
            className="px-6 py-3 rounded-xl border border-gray-300 hover:bg-gray-100 font-medium transition"
          >
            Upload Dataset
          </button>
        </div>
      </section>

      {/* Recent Projects */}
      <section className="px-10 mt-12">
        <div className="flex justify-between items-center mb-5">
          <h2 className="text-2xl font-bold text-gray-800">
            Recent Projects
          </h2>

          <button className="text-indigo-600 hover:underline">
            View All
          </button>
        </div>

        <div className="grid grid-cols-4 gap-6">

          {[1, 2, 3, 4].map((project) => (
            <div
              key={project}
              className="bg-white rounded-2xl shadow-sm border hover:shadow-lg transition cursor-pointer"
            >
              <div className="h-36 rounded-t-2xl bg-gradient-to-br from-indigo-500 to-purple-600"></div>

              <div className="p-5">
                <h3 className="font-semibold text-lg">
                  Project {project}
                </h3>

                <p className="text-gray-500 text-sm mt-2">
                  Last opened 2 hours ago
                </p>

                <div className="flex justify-between mt-5 text-sm text-gray-600">
                  <span>📊 6 Charts</span>
                  <span>📁 Excel</span>
                </div>
              </div>
            </div>
          ))}

        </div>
      </section>

      {/* AI Suggestions */}
      <section className="px-10 mt-12">
        <h2 className="text-2xl font-bold text-gray-800 mb-5">
          Stratify AI Suggestions
        </h2>

        <div className="rounded-2xl bg-gradient-to-r from-indigo-600 to-purple-600 text-white p-8">

          <h3 className="text-xl font-semibold">
            Build dashboards faster with AI
          </h3>

          <p className="mt-3 text-indigo-100 max-w-3xl">
            Upload your Excel dataset and let Stratify automatically
            generate KPIs, visualizations, trend analysis, and
            actionable business insights in seconds.
          </p>

          <button className="mt-6 bg-white text-indigo-600 px-6 py-3 rounded-xl font-semibold hover:bg-gray-100 transition">
            Start with AI
          </button>

        </div>
      </section>

      {/* Recent Activity */}
      <section className="px-10 mt-12 pb-12">
        <h2 className="text-2xl font-bold text-gray-800 mb-5">
          Recent Activity
        </h2>

        <div className="bg-white rounded-2xl shadow-sm border divide-y">

          <div className="p-5 flex justify-between">
            <span>📊 Student Performance Dashboard created</span>
            <span className="text-gray-500">Today</span>
          </div>

          <div className="p-5 flex justify-between">
            <span>📁 Sales Dataset uploaded</span>
            <span className="text-gray-500">Yesterday</span>
          </div>

          <div className="p-5 flex justify-between">
            <span>🤖 AI generated Executive Summary</span>
            <span className="text-gray-500">2 days ago</span>
          </div>

        </div>
      </section>

    </main>
  );
}