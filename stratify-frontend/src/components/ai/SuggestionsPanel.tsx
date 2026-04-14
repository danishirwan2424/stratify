import { Sparkles } from "lucide-react";

type Insight = {
  id: number;
  type: string;
  context_text: string;
  action?: any;
};

type Props = {
  insights: Insight[];
  onAction: (action: any) => void;
};

export default function SuggestionsPanel({ insights, onAction }: Props) {
  const recommendations = insights.filter(i => i.type === "recommendation");

  if (recommendations.length === 0) return null;

  return (
    <div className="p-3 border-t">

      <div className="flex items-center gap-2 mb-2 text-xs font-semibold text-gray-500">
        <Sparkles size={14} />
        Suggestions
      </div>

      <div className="space-y-2">
        {recommendations.map((item) => (
          <button
            key={item.id}
            onClick={() => item.action && onAction(item.action)}
            className="w-full text-left text-xs p-2 bg-gray-50 rounded hover:bg-indigo-50"
          >
            {item.context_text}
          </button>
        ))}
      </div>

    </div>
  );
}