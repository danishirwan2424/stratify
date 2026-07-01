import { useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Upload,
  FileSpreadsheet,
  Trash2,
  ArrowLeft,
  ArrowRight,
  Loader2,
} from "lucide-react";
import WizardSteps from "./WizardSteps";

interface Dataset {
  dataset_id: number;
  project_id?: number;
  dataset_name: string;
  row_count?: number;
  column_count?: number;
  preview?: any[];
}

interface Props {
  projectId: number;
  datasets: Dataset[];
  onDatasetsChange: (datasets: Dataset[]) => void;
  onBack: () => void;
  onNext: () => void;
  onRawFileChange?: (file: File | null) => void;
}

export default function UploadDatasets({
  projectId,
  datasets,
  onDatasetsChange,
  onBack,
  onNext,
  onRawFileChange,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [searchParams] = useSearchParams();
  const [uploading, setUploading] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("project_id", String(projectId));

      const workspaceId = searchParams.get("workspace_id");
      if (workspaceId) {
        formData.append("workspace_id", workspaceId);
      }

      const initialTags = ["Medical", "Cleaned"];
      formData.append("tags", JSON.stringify(initialTags));

      const response = await fetch(`http://localhost:5000/api/datasets/upload`, {
        method: "POST",
        body: formData,
      });

      if (!response.ok) throw new Error("Upload failed.");
      const savedDataset = await response.json();

      onDatasetsChange([...datasets, savedDataset]);
      onRawFileChange?.(file);
    } catch (err) {
      console.error("Upload error:", err);
      alert("Failed to complete upload request.");
    } finally {
      setUploading(false);
    }
  };

  const handleContinue = () => {
    if (datasets.length === 0) return;
    onNext();
  };

  const removeDataset = (id: number) => {
    onDatasetsChange(datasets.filter((d) => d.dataset_id !== id));
    if (datasets.length <= 1) {
      onRawFileChange?.(null);
    }
  };

  return (
    <div className="h-full p-8 bg-gray-50 flex flex-col overflow-y-auto">
      {/* Header */}
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-3 text-gray-900">
            Upload Your Datasets
          </h1>
          <p className="text-gray-500 mt-2">
            Import CSV or Excel files — Stratify will clean, normalize, and profile them automatically.
          </p>
        </div>

        <WizardSteps currentStep={2} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Main column */}
        <div className="lg:col-span-2">
          <div className="bg-white rounded-2xl border border-gray-200 p-6">
            <input
              type="file"
              ref={inputRef}
              onChange={handleFileChange}
              accept=".csv,.xlsx,.xls"
              className="hidden"
            />

            {datasets.length === 0 ? (
              <div
                onClick={() => inputRef.current?.click()}
                className="flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-gray-200 py-16 transition hover:border-violet-400 hover:bg-violet-50/20 cursor-pointer group"
              >
                <div className="rounded-xl bg-gray-50 p-3 text-gray-400 transition group-hover:bg-violet-100 group-hover:text-violet-600">
                  {uploading ? <Loader2 className="animate-spin" size={24} /> : <Upload size={24} />}
                </div>
                <div className="text-center">
                  <p className="font-medium text-gray-700">
                    {uploading ? "Uploading…" : "Click to upload or drag & drop"}
                  </p>
                  <p className="text-xs text-gray-400 mt-1">CSV, XLSX up to 50MB</p>
                </div>
              </div>
            ) : (
              <div>
                <div className="flex items-center justify-between border-b border-gray-100 pb-3 mb-3">
                  <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
                    Attached Sources ({datasets.length})
                  </span>
                  <button
                    onClick={() => inputRef.current?.click()}
                    className="text-xs font-medium text-violet-600 hover:text-violet-700"
                  >
                    + Add another file
                  </button>
                </div>

                <div className="flex flex-col gap-2">
                  {datasets.map((dataset) => (
                    <div
                      key={dataset.dataset_id}
                      className="flex items-center justify-between rounded-xl border border-gray-100 bg-gray-50/50 p-4"
                    >
                      <div className="flex items-center gap-3">
                        <div className="rounded-lg bg-green-50 p-2 text-green-600">
                          <FileSpreadsheet size={20} />
                        </div>
                        <div>
                          <h3 className="font-semibold text-gray-800 text-sm">
                            {dataset.dataset_name}
                          </h3>
                          <p className="text-xs text-gray-500 mt-0.5">
                            {(dataset.row_count ?? 0).toLocaleString()} rows • {dataset.column_count ?? 0} columns
                          </p>
                        </div>
                      </div>
                      <button
                        onClick={() => removeDataset(dataset.dataset_id)}
                        className="text-gray-400 hover:text-red-500 transition p-1 rounded-lg hover:bg-white"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-gray-200 p-6 space-y-6 sticky top-6">
            <div>
              <h3 className="font-semibold text-gray-900 mb-1">Target Project</h3>
              <p className="text-sm font-mono text-gray-500">Project ID: #{projectId}</p>
            </div>

            <hr className="border-gray-100" />

            <div>
              <h3 className="font-semibold text-gray-900 mb-2">Guidelines</h3>
              <ul className="text-sm text-gray-500 space-y-2 list-disc list-inside">
                <li>CSV or Excel files, up to 50MB each</li>
                <li>Keep a single header row per sheet</li>
                <li>You can attach multiple files to one project</li>
              </ul>
            </div>

            <div className="pt-4 border-t border-gray-100 flex flex-col gap-3">
              <button
                disabled={datasets.length === 0 || uploading}
                onClick={handleContinue}
                className="w-full bg-violet-600 hover:bg-violet-700 disabled:bg-gray-200 disabled:text-gray-400 text-white font-medium rounded-xl py-3 flex items-center justify-center gap-2 shadow-sm transition"
              >
                Configure AI Rules
                <ArrowRight size={16} />
              </button>

              <button
                onClick={onBack}
                className="w-full border border-gray-200 hover:bg-gray-50 text-gray-600 font-medium rounded-xl py-3 flex items-center justify-center gap-2 transition"
              >
                <ArrowLeft size={16} />
                Back
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}