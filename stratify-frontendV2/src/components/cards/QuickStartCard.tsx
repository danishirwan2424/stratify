import type { LucideIcon } from "lucide-react";

interface QuickStartCardProps {
  title: string;
  subtitle: string;
  icon: LucideIcon;
  iconColor?: string;
  bgColor?: string;
  onClick?: () => void;
}

export default function QuickStartCard({
  title,
  subtitle,
  icon: Icon,
  iconColor = "text-violet-600",
  bgColor = "bg-violet-50",
  onClick,
}: QuickStartCardProps) {
  return (
    <button
      onClick={onClick}
      className="w-full bg-white border border-gray-200 rounded-xl p-5 hover:shadow-md hover:border-gray-300 transition text-left"
    >
      <div className="flex items-center gap-3.5">
        <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${bgColor}`}>
          <Icon className={iconColor} size={22} />
        </div>

        <div className="min-w-0">
          <h3 className="font-semibold text-gray-900 truncate">{title}</h3>
          <p className="text-sm text-gray-500 truncate">{subtitle}</p>
        </div>
      </div>
    </button>
  );
}