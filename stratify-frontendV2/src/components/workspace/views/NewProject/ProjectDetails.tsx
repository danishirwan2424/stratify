import { useState } from "react";
import { ArrowRight, ChevronRight } from "lucide-react";

interface Props {
  workspaceId: number;
  onCancel: () => void;
  onNext: (projectId: number) => void;
}

const API_URL = import.meta.env.VITE_API_URL ?? "";

export default function ProjectDetails({
  workspaceId,
  onCancel,
  onNext,
}: Props) {
  const [projectName, setProjectName] = useState("");
  const [description, setDescription] = useState("");
  const [projectType, setProjectType] = useState("Business Analytics");
  const [loading, setLoading] = useState(false);

  async function handleContinue() {
    if (!projectName.trim()) {
      alert("Project name is required.");
      return;
    }

    try {
      setLoading(true);

      const token = sessionStorage.getItem("token");

      const res = await fetch(`${API_URL}/projects`, {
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

      const data = await res.json();

      onNext(data.project_id);

    } catch (err) {
      console.error(err);
      alert("Failed to create project.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="h-full p-6 bg-gray-50">

      <div className="flex justify-between">

        <div>
          <h1 className="text-3xl font-bold">
            New Project
          </h1>

          <div className="flex items-center gap-2 mt-2 text-sm text-gray-500">
            <span>Projects</span>
            <ChevronRight size={14}/>
            <span>Project Details</span>
          </div>
        </div>

        <button
          onClick={onCancel}
          className="border rounded-xl px-4 py-2"
        >
          Cancel
        </button>

      </div>

      <div className="bg-white rounded-2xl border mt-6 p-8 space-y-6">

        <div>
          <label className="font-medium">
            Project Name
          </label>

          <input
            value={projectName}
            onChange={(e)=>setProjectName(e.target.value)}
            className="mt-2 w-full border rounded-xl px-4 py-3"
          />
        </div>

        <div>
          <label className="font-medium">
            Description
          </label>

          <textarea
            value={description}
            onChange={(e)=>setDescription(e.target.value)}
            rows={5}
            className="mt-2 w-full border rounded-xl px-4 py-3"
          />
        </div>

        <div>
          <label className="font-medium">
            Project Type
          </label>

          <select
            value={projectType}
            onChange={(e)=>setProjectType(e.target.value)}
            className="mt-2 w-full border rounded-xl px-4 py-3"
          >
            <option>Business Analytics</option>
            <option>Sales Analytics</option>
            <option>Marketing Analytics</option>
            <option>Financial Analytics</option>
          </select>
        </div>

        <div className="flex justify-end">

          <button
            disabled={loading}
            onClick={handleContinue}
            className="bg-violet-600 hover:bg-violet-700 text-white rounded-xl px-6 py-3 flex items-center gap-2"
          >
            Continue
            <ArrowRight size={18}/>
          </button>

        </div>

      </div>

    </div>
  );
}