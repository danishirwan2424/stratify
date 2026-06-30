import { FolderOpen, MoreVertical } from "lucide-react";

interface ProjectCardProps {
  title: string;
  updated: string;
  datasets: number;
  status: string;
}

export default function ProjectCard({
  title,
  updated,
  datasets,
  status,
}: ProjectCardProps) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-gray-200 bg-white px-5 py-3 hover:shadow-sm transition">

      {/* Left */}
      <div className="flex items-center gap-4">

        {/* Icon */}
        <div className="w-12 h-12 rounded-xl bg-violet-100 flex items-center justify-center">
          <FolderOpen className="w-6 h-6 text-violet-600" />
        </div>

        {/* Project Info */}
        <div>
          <h3 className="font-semibold text-gray-900">
            {title}
          </h3>

          <p className="text-sm text-gray-500 mt-1">
            Updated {updated}
            <span className="mx-2">•</span>
            {datasets} datasets
          </p>
        </div>

      </div>

      {/* Right */}
      <div className="flex items-center gap-6">

        {/* Status */}
        <span
          className={`px-4 py-1 rounded-full text-xs font-semibold ${
            status === "Active"
              ? "bg-green-100 text-green-700"
              : status === "In Progress"
              ? "bg-blue-100 text-blue-700"
              : "bg-gray-100 text-gray-600"
          }`}
        >
          {status}
        </span>

        {/* Team Members */}
        <div className="flex -space-x-2">

          <img
            src="https://i.pravatar.cc/40?img=1"
            className="w-8 h-8 rounded-full border-2 border-white"
          />

          <img
            src="https://i.pravatar.cc/40?img=2"
            className="w-8 h-8 rounded-full border-2 border-white"
          />

          <img
            src="https://i.pravatar.cc/40?img=3"
            className="w-8 h-8 rounded-full border-2 border-white"
          />

          <div className="w-8 h-8 rounded-full bg-gray-100 border-2 border-white flex items-center justify-center text-xs font-medium text-gray-600">
            +2
          </div>

        </div>

        {/* More Menu */}
        <button className="text-gray-400 hover:text-gray-700">
          <MoreVertical size={18} />
        </button>

      </div>

    </div>
  );
}