import type { LucideIcon } from "lucide-react";
import { ArrowUp, ArrowDown } from "lucide-react";

interface StatCardProps {
  title: string;
  value: string | number;
  change?: string;
  icon: LucideIcon;
  iconColor?: string;
}

// A change string like "+12%" or "-4%" tells us the direction; anything
// without a leading sign (e.g. "New") just renders as a neutral badge.
function getChangeTone(change: string): "up" | "down" | "neutral" {
  if (change.trim().startsWith("+")) return "up";
  if (change.trim().startsWith("-")) return "down";
  return "neutral";
}

export default function StatCard({
  title,
  value,
  change,
  icon: Icon,
  iconColor = "text-violet-600",
}: StatCardProps) {
  const tone = change ? getChangeTone(change) : "neutral";

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm hover:shadow-md transition">
      <div className="flex justify-between items-start">
        <div>
          <p className="text-xs font-medium text-gray-500">{title}</p>
          <h2 className="text-2xl font-bold mt-1.5 text-gray-900">{value}</h2>

          {change && (
            <div
              className={`inline-flex items-center gap-1 mt-2 text-xs font-medium px-1.5 py-0.5 rounded-md ${
                tone === "up"
                  ? "text-emerald-700 bg-emerald-50"
                  : tone === "down"
                  ? "text-rose-700 bg-rose-50"
                  : "text-gray-500 bg-gray-50"
              }`}
            >
              {tone === "up" && <ArrowUp className="w-3 h-3" />}
              {tone === "down" && <ArrowDown className="w-3 h-3" />}
              <span>{change}</span>
            </div>
          )}
        </div>

        <div className="w-10 h-10 rounded-lg bg-gray-100 flex items-center justify-center shrink-0">
          <Icon className={iconColor} size={18} />
        </div>
      </div>
    </div>
  );
}