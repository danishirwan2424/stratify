import { useEffect, useState } from "react";

type Insight = {
  id: number;
  type: string;
  context_text: string;
  action?: any;
};

export default function ChatbotPanel({ dashboard, onAction }: any) {
  const [insights, setInsights] = useState<Insight[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!dashboard?.dataset_id) return;

    setLoading(true);

    fetch(`http://127.0.0.1:8000/analyze/${dashboard.dataset_id}`, {
      method: "POST",
    })
      .then(res => res.json())
      .then(data => {
        setInsights(data.insights || []);
      })
      .finally(() => setLoading(false));
  }, [dashboard?.dataset_id]);

return (
  <div className="w-72 bg-white border-l p-4 overflow-y-auto">
    <h3 className="text-sm font-semibold mb-3">AI Suggestions</h3>

    {loading && <p className="text-xs text-gray-400">Analyzing...</p>}

    {insights.map((insight) => (
      <div key={insight.id} className="mb-3 p-3 border rounded-lg">
        <p className="text-xs text-gray-700">
          {insight.context_text}
        </p>

        {insight.action && (
          <button
            onClick={() => {
              // 1. Apply action to dashboard
              onAction(insight.action);

              // 2. Save action to backend
              fetch("http://127.0.0.1:8000/analytics-actions", {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({
                  dashboard_id: dashboard?.id,
                  action: insight.action,
                }),
              });
            }}
            className="mt-2 text-xs bg-indigo-600 text-white px-2 py-1 rounded"
          >
            Apply
          </button>
        )}
      </div>
    ))}
  </div>
);
}