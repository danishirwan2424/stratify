import { ArrowLeft, Sparkles } from "lucide-react";

interface Props {
  projectId: number;
  datasets: any[];
  onBack: () => void;
}

export default function AISetup({
  projectId,
  datasets,
  onBack,
}: Props) {

  return (
    <div className="h-full p-6 bg-gray-50">

      <h1 className="text-3xl font-bold">
        AI Analysis Setup
      </h1>

      <p className="text-gray-500 mt-2">
        Configure how Stratify AI will analyze your uploaded datasets.
      </p>

      <div className="bg-white rounded-2xl border mt-6 p-8">

        <div className="flex items-center gap-3">

          <Sparkles className="text-violet-600"/>

          <div>

            <h2 className="font-semibold">
              Ready for Analysis
            </h2>

            <p className="text-gray-500 text-sm">
              Project ID: {projectId}
            </p>

          </div>

        </div>

        <div className="mt-8">

          <p className="font-medium mb-3">
            Uploaded Datasets
          </p>

          <div className="space-y-2">

            {datasets.map((dataset:any)=>(
              <div
                key={dataset.id}
                className="border rounded-xl p-3"
              >
                {dataset.name}
              </div>
            ))}

          </div>

        </div>

        <div className="flex justify-between mt-8">

          <button
            onClick={onBack}
            className="border rounded-xl px-5 py-2 flex items-center gap-2"
          >
            <ArrowLeft size={18}/>
            Back
          </button>

          <button
            className="bg-violet-600 text-white rounded-xl px-6 py-3"
          >
            Generate Dashboard
          </button>

        </div>

      </div>

    </div>
  );
}