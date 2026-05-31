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
  // Isolate targeted visualization structural recommendation targets
  const recommendations = insights.filter(i => i.type === "recommendation");

  if (recommendations.length === 0) return null;

  return (
    <div className="p-3 border-t border-gray-100 bg-white">
      <div className="flex items-center gap-1.5 mb-2 text-[10px] font-bold uppercase tracking-wider text-gray-400">
        <Sparkles size={12} className="text-indigo-500" />
        Automated Board Recommendations
      </div>

      <div className="flex flex-wrap gap-1.5">
        {recommendations.map((item) => (
          <button
            key={item.id}
            onClick={() => item.action && onAction(item.action)}
            className="text-left text-[11px] font-medium px-2.5 py-1.5 bg-gray-50 border border-gray-100 text-gray-700 rounded-lg hover:bg-indigo-50/50 hover:border-indigo-200 hover:text-indigo-600 transition-all"
          >
            {item.context_text}
          </button>
        ))}
      </div>
    </div>
  );
}