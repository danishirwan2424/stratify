import { useRef, useState } from "react";
import {
  Upload,
  FileSpreadsheet,
  Trash2,
  ArrowLeft,
  ArrowRight,
  Loader2,
} from "lucide-react";

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:5000/api";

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
}

export default function UploadDatasets({
  projectId,
  datasets,
  onDatasetsChange,
  onBack,
  onNext,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);

  const [uploading, setUploading] = useState(false);

  async function uploadFile(file: File) {
    const formData = new FormData();

    formData.append("file", file);
    formData.append("project_id", projectId.toString());

    try {
      setUploading(true);

      const response = await fetch(
        `${API_URL}/datasets/upload`,
        {
          method: "POST",
          body: formData,
        }
      );

      const data = await response.json();

      console.log("Upload Response:", data);

      if (!response.ok) {
        throw new Error(data.message || "Upload failed.");
      }

      onDatasetsChange([
        ...datasets,
        data,
      ]);

    } catch (err: any) {

      console.error(err);

      alert(err.message);

    } finally {

      setUploading(false);

      if (inputRef.current) {
        inputRef.current.value = "";
      }

    }
  }

  function handleFiles(files: FileList | null) {
    if (!files) return;

    Array.from(files).forEach(uploadFile);
  }

  function removeDataset(datasetId: number) {
    onDatasetsChange(
      datasets.filter(
        (dataset) => dataset.dataset_id !== datasetId
      )
    );
  }

  console.log(datasets);
  return (
    <div className="h-full bg-gray-50 p-8 flex flex-col overflow-hidden">

      {/* Header */}
      <div className="mb-6">

        <h1 className="text-3xl font-bold">
          Upload Datasets
        </h1>

        <p className="text-gray-500 mt-2">
          Add one or more datasets to your project.
        </p>

      </div>

      {/* Upload Area */}
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          handleFiles(e.dataTransfer.files);
        }}
        className="rounded-2xl border-2 border-dashed border-violet-300 bg-white p-10 flex flex-col items-center justify-center"
      >

        <Upload
          size={54}
          className="text-violet-600"
        />

        <h2 className="mt-5 text-xl font-semibold">
          Drag & Drop datasets here
        </h2>

        <p className="mt-2 text-gray-500">
          Excel (.xlsx, .xls) or CSV (.csv)
        </p>

        <button
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          className="mt-6 rounded-xl bg-violet-600 px-6 py-3 font-medium text-white hover:bg-violet-700 disabled:bg-gray-300"
        >
          {uploading ? "Uploading..." : "Choose Files"}
        </button>

        <input
          ref={inputRef}
          hidden
          multiple
          type="file"
          accept=".xlsx,.xls,.csv"
          onChange={(e) => handleFiles(e.target.files)}
        />

      </div>

      {/* Uploaded List */}
      <div className="mt-8 flex-1 overflow-y-auto">

        <h2 className="mb-4 text-xl font-semibold">
          Uploaded Datasets
        </h2>

        {datasets.length === 0 ? (

          <div className="rounded-xl border border-dashed bg-white p-10 text-center text-gray-400">
            No datasets uploaded yet.
          </div>

        ) : (

          <div className="space-y-3">

            {datasets.map((dataset) => (

              <div
                key={dataset.dataset_id}
                className="flex items-center justify-between rounded-xl border bg-white p-4"
              >

                <div className="flex items-center gap-4">

                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-green-100">

                    <FileSpreadsheet className="text-green-600" />

                  </div>

                  <div>

                    <h3 className="font-semibold">
                      {dataset.dataset_name}
                    </h3>

                    <p className="text-sm text-gray-500">
                      {(dataset.row_count ?? 0).toLocaleString()} rows •{" "}
                      {dataset.column_count ?? 0} columns
                    </p>

                  </div>

                </div>

                <button
                  onClick={() => removeDataset(dataset.dataset_id)}
                  className="text-red-500 hover:text-red-700"
                >
                  <Trash2 size={18} />
                </button>

              </div>

            ))}

          </div>

        )}

      </div>

      {/* Footer */}
      <div className="mt-6 flex justify-between">

        <button
          onClick={onBack}
          className="flex items-center gap-2 rounded-xl border px-5 py-3 hover:bg-gray-100"
        >
          <ArrowLeft size={18} />
          Back
        </button>

        <button
          disabled={datasets.length === 0 || uploading}
          onClick={onNext}
          className="flex items-center gap-2 rounded-xl bg-violet-600 px-6 py-3 text-white hover:bg-violet-700 disabled:bg-gray-300"
        >
          {uploading && <Loader2 className="animate-spin" size={18} />}
          Continue
          <ArrowRight size={18} />
        </button>

      </div>

    </div>
  );
}