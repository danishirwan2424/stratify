import type { LucideIcon } from "lucide-react";

interface StatCardProps {
  title: string;
  value: string | number;
  change?: string;
  icon: LucideIcon;
  iconColor?: string;
}

export default function StatCard({
  title,
  value,
  change,
  icon: Icon,
  iconColor = "text-violet-600",
}: StatCardProps) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm hover:shadow-md transition">

      <div className="flex justify-between items-start">

        <div>

          <p className="text-xs font-medium text-gray-500">
            {title}
          </p>

          <h2 className="text-2xl font-bold mt-1">
            {value}
          </h2>

          {change && (
            <p className="text-xs text-green-600 mt-1">
              ↑ {change}
            </p>
          )}

        </div>

        <div className="w-10 h-10 rounded-lg bg-gray-100 flex items-center justify-center">
          <Icon
            className={iconColor}
            size={18}
          />
        </div>

      </div>

    </div>
  );
}