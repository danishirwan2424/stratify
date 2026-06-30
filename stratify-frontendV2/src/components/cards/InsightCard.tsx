interface InsightCardProps {
  message: string;
}

export default function InsightCard({
  message,
}: InsightCardProps) {
  return (
    <div className="bg-violet-50 border border-violet-100 rounded-xl p-4">

      <p className="text-sm text-gray-700">
        {message}
      </p>

    </div>
  );
}