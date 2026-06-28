import { ReactNode } from "react";

type Props = {
  title: string;
  value: number | string;
  change?: string;
  positive?: boolean;
  icon?: ReactNode;
};

export default function StatsCard({
  title,
  value,
  change,
  positive = true,
  icon,
}: Props) {
  return (
    <div className="relative bg-white border rounded-2xl p-5 shadow-sm hover:shadow-md transition">

      {/* FADED ICON */}
      <div className="absolute right-4 top-4 opacity-10 text-5xl">
        {icon}
      </div>

      {/* TITLE */}
      <p className="text-sm text-gray-500">{title}</p>

      {/* VALUE */}
      <p className="text-2xl font-semibold text-gray-900 mt-1">
        {value}
      </p>

      {/* CHANGE BADGE */}
      {change && (
        <span
          className={`inline-block mt-3 text-xs px-2 py-1 rounded-full ${
            positive
              ? "bg-green-100 text-green-600"
              : "bg-red-100 text-red-600"
          }`}
        >
          {change}
        </span>
      )}
    </div>
  );
}