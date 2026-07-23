interface ActivityCardProps {
  title: string;
  subtitle: string;
  time: string;
}

export default function ActivityCard({
  title,
  subtitle,
  time,
}: ActivityCardProps) {
  return (
    <div className="flex justify-between items-start gap-3 py-3.5">
      <div className="min-w-0">
        <h3 className="text-sm font-medium text-gray-900 truncate">{title}</h3>
        <p className="text-xs text-gray-500 mt-0.5 truncate">{subtitle}</p>
      </div>

      <span className="shrink-0 text-xs text-gray-400 mt-0.5">{time}</span>
    </div>
  );
}