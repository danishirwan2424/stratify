interface InsightCardProps {
  message: string;
}

export default function InsightCard({ message }: InsightCardProps) {
  return (
    <div className="border-l-2 border-violet-400 bg-violet-50/40 rounded-r-lg py-2.5 pl-4 pr-3">
      <p className="text-sm text-gray-700 leading-relaxed">{message}</p>
    </div>
  );
}