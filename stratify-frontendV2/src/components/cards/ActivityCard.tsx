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
    <div className="flex justify-between items-start py-4">

      <div>

        <h3 className="font-medium">
          {title}
        </h3>

        <p className="text-sm text-gray-500">
          {subtitle}
        </p>

      </div>

      <span className="text-xs text-gray-400">
        {time}
      </span>

    </div>
  );
}