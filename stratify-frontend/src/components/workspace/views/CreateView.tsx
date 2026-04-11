import { useState } from "react";
import { Plus } from "lucide-react";

type ProjectType = "strategic" | "operational" | "analytical" | "";

type Props = {
  onUpload: (data: {
    file: File;
    projectName: string;
    projectType: ProjectType;
  }) => void;

  projectName: string;
  setProjectName: (v: string) => void;

  projectType: ProjectType;
  setProjectType: (v: ProjectType) => void;
};

export default function CreateView({
  onUpload,
  projectName,
  setProjectName,
  projectType,
  setProjectType,
}: Props) {
  const [file, setFile] = useState<File | null>(null);

  const handleCreate = () => {
    if (!projectName.trim() || !projectType || !file) return;

    onUpload({
      file,
      projectName,
      projectType,
    });
  };

  const getCardClass = (type: ProjectType) =>
    `text-left p-4 border rounded-lg transition ${
      projectType === type
        ? "bg-black text-white border-black"
        : "hover:bg-gray-50"
    }`;

  const getDescClass = (type: ProjectType) =>
    `text-xs mt-1 ${
      projectType === type ? "text-gray-300" : "text-gray-500"
    }`;

  return (
    <div className="flex flex-col items-center justify-center h-[70vh] text-center">

      <div className="p-4 bg-gray-100 rounded-full mb-4">
        <Plus size={28} />
      </div>

      <h3 className="text-lg font-semibold">Create New Project</h3>

      <p className="text-sm text-gray-500 mt-2 max-w-md">
        Choose type + upload dataset
      </p>

      {/* PROJECT NAME */}
      <input
        type="text"
        placeholder="Project name..."
        value={projectName}
        onChange={(e) => setProjectName(e.target.value)}
        className="mt-4 px-3 py-2 border rounded-lg w-72 text-sm"
      />

      {/* FILE */}
      <input
        type="file"
        accept=".xlsx,.xls"
        onChange={(e) => setFile(e.target.files?.[0] || null)}
        className="mt-3 text-sm"
      />

      {/* TYPE */}
      <div className="mt-6 grid gap-3 w-full max-w-md">

        <button onClick={() => setProjectType("strategic")} className={getCardClass("strategic")}>
          <p className="font-semibold">Strategic</p>
          <p className={getDescClass("strategic")}>
            KPI tracking • Executive dashboards
          </p>
        </button>

        <button onClick={() => setProjectType("operational")} className={getCardClass("operational")}>
          <p className="font-semibold">Operational</p>
          <p className={getDescClass("operational")}>
            Daily operations • Workflow tracking
          </p>
        </button>

        <button onClick={() => setProjectType("analytical")} className={getCardClass("analytical")}>
          <p className="font-semibold">Analytical</p>
          <p className={getDescClass("analytical")}>
            ML insights • Deep analysis
          </p>
        </button>

      </div>

      {/* CREATE */}
      <button
        onClick={handleCreate}
        className="mt-6 px-5 py-2 bg-black text-white rounded-lg"
      >
        Create Dashboard
      </button>
    </div>
  );
}