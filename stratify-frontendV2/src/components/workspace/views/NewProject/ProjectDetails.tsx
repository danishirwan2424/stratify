import { useState } from "react";
import { ArrowLeft, ArrowRight, ChevronRight, Loader2 } from "lucide-react";
import WizardSteps from "./WizardSteps";

interface Props {
  workspaceId: number;
  onCancel: () => void;
  onNext: (projectId: number, projectName: string) => void;
}

const API_URL = import.meta.env.VITE_API_URL ?? "";

const PROJECT_TYPES = [
  "Business Analytics",
  "Sales Analytics",
  "Marketing Analytics",
  "Financial Analytics",
];

export default function ProjectDetails({
  workspaceId,
  onCancel,
  onNext,
}: Props) {
  const [projectName, setProjectName] = useState("");
  const [description, setDescription] = useState("");
  const [projectType, setProjectType] = useState(PROJECT_TYPES[0]);
  const [loading, setLoading] = useState(false);

  async function handleContinue() {
    if (!projectName.trim()) {
      alert("Project name is required.");
      return;
    }

    try {
      setLoading(true);

      const token = sessionStorage.getItem("token");

      const res = await fetch(`${API_URL}/api/projects`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          project_name: projectName,
          description,
          project_type: projectType,
          workspace_id: Number(workspaceId),
        }),
      });

      if (!res.ok) {
        throw new Error(`Server returned HTTP code ${res.status}`);
      }

      const data = await res.json();

      if (!data.project_id) {
        throw new Error("No project ID returned from server.");
      }

      onNext(data.project_id, projectName);
    } catch (err) {
      console.error("Project creation error:", err);
      alert("Failed to create project. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="h-full p-8 bg-gray-50 flex flex-col overflow-y-auto">
      {/* Header */}
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">New Project</h1>
          <div className="flex items-center gap-2 mt-2 text-sm text-gray-500">
            <span>Projects</span>
            <ChevronRight size={14} />
            <span>Project Details</span>
          </div>
        </div>

        <WizardSteps currentStep={1} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Main column */}
        <div className="lg:col-span-2">
          <div className="bg-white rounded-2xl border border-gray-200 p-6 space-y-6">
            <div>
              <label className="text-sm font-medium text-gray-700">
                Project Name
              </label>
              <input
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                placeholder="e.g., Q3 Regional Sales Review"
                className="mt-2 w-full border border-gray-200 rounded-xl px-4 py-3 text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-600 transition"
              />
            </div>

            <div>
              <label className="text-sm font-medium text-gray-700">
                Description
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={5}
                placeholder="What is this project about?"
                className="mt-2 w-full border border-gray-200 rounded-xl px-4 py-3 text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-600 transition resize-none"
              />
            </div>

            <div>
              <label className="text-sm font-medium text-gray-700">
                Project Type
              </label>
              <select
                value={projectType}
                onChange={(e) => setProjectType(e.target.value)}
                className="mt-2 w-full border border-gray-200 rounded-xl px-4 py-3 text-gray-800 focus:outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-600 transition bg-white"
              >
                {PROJECT_TYPES.map((type) => (
                  <option key={type}>{type}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-gray-200 p-6 space-y-6 sticky top-6">
            <div>
              <h3 className="font-semibold text-gray-900 mb-1">Workspace</h3>
              <p className="text-sm font-mono text-gray-500">Workspace ID: #{workspaceId}</p>
            </div>

            <hr className="border-gray-100" />

            <div>
              <h3 className="font-semibold text-gray-900 mb-2">Guidelines</h3>
              <ul className="text-sm text-gray-500 space-y-2 list-disc list-inside">
                <li>Choose a clear, descriptive project name</li>
                <li>Project type helps tailor AI recommendations</li>
                <li>You can edit these details later</li>
              </ul>
            </div>

            <div className="pt-4 border-t border-gray-100 flex flex-col gap-3">
              <button
                disabled={loading}
                onClick={handleContinue}
                className="w-full bg-violet-600 hover:bg-violet-700 disabled:bg-violet-400 text-white font-medium rounded-xl py-3 flex items-center justify-center gap-2 shadow-sm transition"
              >
                {loading ? (
                  <>
                    <Loader2 className="animate-spin" size={18} />
                    Creating...
                  </>
                ) : (
                  <>
                    Continue
                    <ArrowRight size={16} />
                  </>
                )}
              </button>

              <button
                disabled={loading}
                onClick={onCancel}
                className="w-full border border-gray-200 hover:bg-gray-50 disabled:bg-gray-100 text-gray-600 font-medium rounded-xl py-3 flex items-center justify-center gap-2 transition"
              >
                <ArrowLeft size={16} />
                Cancel
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}