import { useState } from "react";
import { ArrowLeft, Sparkles, Loader2, CheckCircle2 } from "lucide-react";
import WizardSteps from "./WizardSteps";

interface Dataset {
  dataset_id: number;
  dataset_name: string;
  row_count?: number;
  column_count?: number;
}

interface Props {
  projectId: number;
  projectName?: string;
  datasets: Dataset[];
  onBack: () => void;
  onFinish: (config: { objective: string; instructions: string }) => void;
  rawFileObject: File | null;
}

const OBJECTIVES = [
  { 
    id: "analytical", 
    title: "Analytical Dashboard", 
    desc: "Use vast historical data to identify trends, compare variables, and predict outcomes." 
  },
  { 
    id: "strategic", 
    title: "Strategic Dashboard", 
    desc: "Monitor long-term business strategies and high-level KPIs for executives and stakeholders." 
  },
  { 
    id: "tactical", 
    title: "Tactical Dashboard", 
    desc: "Help mid-level managers track the performance of specific departments, campaigns, or projects." 
  },
];

export default function AISetup({
  projectId,
  projectName,
  datasets,
  onBack,
  onFinish,
  rawFileObject,
}: Props) {
  const [selectedObjective, setSelectedObjective] = useState("analytical");
  const [customInstructions, setCustomInstructions] = useState("");
  const [generating, setGenerating] = useState(false);

  // Helper to safely write heavy payloads to storage
  function safeSaveAnalyticsState(key: string, payload: unknown) {
    const jsonString = JSON.stringify(payload);

    try {
      localStorage.setItem(key, jsonString);
    } catch (error) {
      if (error instanceof DOMException && (error.name === "QuotaExceededError" || error.code === 22)) {
        console.warn("localStorage quota exceeded! Cleaning up old analytics states...");

        // Prune old analytics states to free up room
        Object.keys(localStorage).forEach((k) => {
          if (k.startsWith("analytics_state_")) {
            localStorage.removeItem(k);
          }
        });

        // Retry after cleanup
        try {
          localStorage.setItem(key, jsonString);
        } catch (retryErr) {
          console.warn("Storage still full after cleanup. Using sessionStorage as fallback.");
          sessionStorage.setItem(key, jsonString);
        }
      } else {
        throw error;
      }
    }
  }

  async function handleGenerateDashboard() {
    if (!rawFileObject) {
      alert("No uploaded file found. Please go back and re-add your dataset.");
      return;
    }

    try {
      setGenerating(true);

      // Open the canvas early so it's ready the moment analysis completes.
      const canvasUrl = `/projects/${projectId}/canvas?objective=${selectedObjective}`;
      window.open(canvasUrl, "_blank");

      const formData = new FormData();
      formData.append("objective", selectedObjective);
      formData.append("instructions", customInstructions);
      formData.append("file", rawFileObject);

      const response = await fetch("http://localhost:8000/analytics/analyze-and-layout", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const errBody = await response.json().catch(() => null);
        throw new Error(`Server returned HTTP code ${response.status}: ${errBody?.message || "Unknown error"}`);
      }
      const data = await response.json();

      if (data.status === "success" || data.status === "no_chartable_columns") {
        // Safe storage write with automatic quota cleanup
        safeSaveAnalyticsState(`analytics_state_${projectId}`, {
          widgets: data.widgets || [],
          rows: data.rows || [], 
          projectName: projectName || "Untitled Dashboard",
          objective: selectedObjective,
          projectId,
        });

        onFinish({ objective: selectedObjective, instructions: customInstructions });
      } else {
        alert("AI processing error. Please try again.");
      }
    } catch (err) {
      console.error("Dashboard generation error:", err);
      alert("Analysis failed. Please check your connection and try again.");
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="h-full p-8 bg-gray-50 flex flex-col overflow-y-auto">
      {/* Header */}
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-3 text-gray-900">
            AI Analysis Setup
            <Sparkles className="text-violet-600 fill-violet-100" size={26} />
          </h1>
          <p className="text-gray-500 mt-2">
            Configure how Stratify AI parses, cross-references, and models your data.
          </p>
        </div>

        <WizardSteps currentStep={3} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left/Middle column */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white rounded-2xl border border-gray-200 p-6 space-y-4">
            <h2 className="text-lg font-semibold text-gray-900">1. Select Analysis Objective</h2>
            <div className="grid grid-cols-1 gap-3">
              {OBJECTIVES.map((obj) => {
                const isSelected = selectedObjective === obj.id;
                return (
                  <div
                    key={obj.id}
                    onClick={() => setSelectedObjective(obj.id)}
                    className={`p-4 rounded-xl border-2 text-left cursor-pointer transition-all flex items-start gap-4 ${
                      isSelected
                        ? "border-violet-600 bg-violet-50/40 shadow-sm"
                        : "border-gray-200 hover:border-gray-300 bg-white"
                    }`}
                  >
                    <div className={`mt-0.5 rounded-full p-0.5 ${isSelected ? "text-violet-600" : "text-gray-300"}`}>
                      <CheckCircle2 size={20} className={isSelected ? "fill-violet-100" : ""} />
                    </div>
                    <div>
                      <h3 className="font-semibold text-gray-900">{obj.title}</h3>
                      <p className="text-sm text-gray-500 mt-1">{obj.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-gray-200 p-6 space-y-3">
            <h2 className="text-lg font-semibold text-gray-900">2. Additional Context / Instructions</h2>
            <p className="text-sm text-gray-500">
              Mention specific target columns, anomalies you expect, or business questions you need answers to.
            </p>
            <textarea
              value={customInstructions}
              onChange={(e) => setCustomInstructions(e.target.value)}
              placeholder="e.g., Focus on customer churn patterns correlated against monthly spend. Disregard internal test data codes from Row H."
              rows={4}
              className="w-full border border-gray-200 rounded-xl px-4 py-3 text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-600 transition"
            />
          </div>
        </div>

        {/* Right column */}
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-gray-200 p-6 space-y-6 sticky top-6">
            <div>
              <h3 className="font-semibold text-gray-900 mb-1">Target Project</h3>
              <p className="text-sm font-mono text-gray-500">Project ID: #{projectId}</p>
            </div>

            <hr className="border-gray-100" />

            <div>
              <h3 className="font-semibold text-gray-900 mb-3">Datasets in Scope</h3>
              <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
                {datasets.map((dataset) => (
                  <div
                    key={dataset.dataset_id}
                    className="border border-gray-100 rounded-xl p-3 bg-gray-50/50 flex flex-col"
                  >
                    <span className="text-sm font-medium text-gray-800 truncate">
                      {dataset.dataset_name}
                    </span>
                    <span className="text-xs text-gray-400 mt-1">
                      {dataset.row_count?.toLocaleString()} rows × {dataset.column_count} cols
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-gray-100 flex flex-col gap-3">
              <button
                disabled={generating}
                onClick={handleGenerateDashboard}
                className="w-full bg-violet-600 hover:bg-violet-700 disabled:bg-violet-400 text-white font-medium rounded-xl py-3 flex items-center justify-center gap-2 shadow-sm transition"
              >
                {generating ? (
                  <>
                    <Loader2 className="animate-spin" size={18} />
                    Processing Data...
                  </>
                ) : (
                  <>
                    <Sparkles size={18} className="fill-white/20" />
                    Generate Dashboard
                  </>
                )}
              </button>

              <button
                disabled={generating}
                onClick={onBack}
                className="w-full border border-gray-200 hover:bg-gray-50 disabled:bg-gray-100 text-gray-700 rounded-xl py-3 flex items-center justify-center gap-2 transition"
              >
                <ArrowLeft size={18} />
                Back to Datasets
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}