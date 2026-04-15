import { useEffect, useRef, useState, useCallback } from "react";
import { Loader2, Send } from "lucide-react";
import type { Dashboard, Action } from "../../pages/dashboard/DashboardPage";

// ─── Types ────────────────────────────────────────────────────────────────────

type Role = "user" | "ai" | "system";

type Message = {
  role: Role;
  text: string;
};

type Insight = {
  id: number;
  type: string;
  context_text: string;
  action?: Action;
};

type Props = {
  dashboard: Dashboard | null;
  onAction: (action: Action) => void;
};

// ─── ChatbotPanel ─────────────────────────────────────────────────────────────

export default function ChatbotPanel({ dashboard, onAction }: Props) {
  const [insights, setInsights] = useState<Insight[]>([]);
  const [insightsLoading, setInsightsLoading] = useState(false);

  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // ─── Auto-scroll ────────────────────────────────────────────────────────────

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  // ─── Load insights ───────────────────────────────────────────────────────────

  useEffect(() => {
    if (!dashboard) return;

    const id = dashboard?.dataset_id ?? dashboard?.dashboard_id;
    if (!id) return;

    setInsightsLoading(true);

    fetch(`http://127.0.0.1:8000/analyze/${id}`, { method: "POST" })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        setInsights(data.insights ?? []);
      
        setMessages((prev) => {
          if (prev.length > 0) return prev;
        
          return [
            {
              role: "ai",
              text: "I've analyzed your dataset. Here are some key insights.",
            },
          ];
        });
      })
      .catch(() => {
        setMessages([{ role: "system", text: "Could not load insights for this dataset." }]);
      })
      .finally(() => setInsightsLoading(false));
  }, [dashboard?.dataset_id]);

  // ─── Send message ────────────────────────────────────────────────────────────

  const sendMessage = useCallback(async () => {
    const trimmed = input.trim();
    if (!trimmed || sending) return;

    setMessages((prev) => [...prev, { role: "user", text: trimmed }]);
    setInput("");
    setSending(true);

    try {
      const res = await fetch("http://127.0.0.1:8000/ai-query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: trimmed, dashboard }),
      });

      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const data = await res.json();

      if (data.type === "action") {
        onAction(data as Action);
        setMessages((prev) => [
          ...prev,
          { role: "ai", text: data.answer },
          { role: "system", text: "Action applied to dashboard" },
        ]);
      } else {
        setMessages((prev) => [...prev, { role: "ai", text: data.answer }]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "system", text: "Something went wrong. Please try again." },
      ]);
    } finally {
      setSending(false);
    }
  }, [input, sending, dashboard, onAction]);

  // ─── Render ──────────────────────────────────────────────────────────────────

  return (
    <div className="w-full h-full border-l flex flex-col bg-white">
      {/* Header */}
      <div className="px-4 py-3 border-b">
        <p className="text-sm font-semibold text-gray-800">AI Assistant</p>
      </div>

      {/* Scrollable content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* Insights section */}
        <section>
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
            Insights
          </p>

          {insightsLoading && (
            <div className="flex items-center gap-2 text-xs text-gray-400">
              <Loader2 size={12} className="animate-spin" />
              Analyzing dataset…
            </div>
          )}

          {!insightsLoading && insights.length === 0 && (
            <p className="text-xs text-gray-400">No insights available</p>
          )}

          {insights.map((insight, index) => (
            <div
              key={`${insight.id}-${index}`}
              className="mb-2 p-3 rounded-lg border border-gray-100 bg-gray-50 text-xs text-gray-700"
            >
              <p>{insight.context_text}</p>
              {insight.action && (
                <button
                  onClick={() => onAction(insight.action!)}
                  className="mt-2 px-2 py-1 bg-indigo-600 text-white rounded text-xs hover:bg-indigo-700 transition-colors"
                >
                  Apply
                </button>
              )}
            </div>
          ))}
        </section>

        {/* Chat section */}
        <section>
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
            Chat
          </p>

          <div className="space-y-2">
            {messages.map((msg, i) => (
              <ChatBubble key={i} message={msg} />
            ))}

            {sending && (
              <div className="flex items-center gap-1.5 text-xs text-gray-400">
                <Loader2 size={10} className="animate-spin" />
                AI is thinking…
              </div>
            )}
          </div>

          <div ref={messagesEndRef} />
        </section>
      </div>

      {/* Input */}
      <div className="p-3 border-t flex gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              sendMessage();
            }
          }}
          placeholder="Ask about your data…"
          className="flex-1 border border-gray-200 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-300"
          disabled={sending}
        />
        <button
          onClick={sendMessage}
          disabled={sending || !input.trim()}
          className="px-3 py-1.5 bg-indigo-600 text-white rounded-lg text-xs hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center gap-1"
        >
          <Send size={12} />
        </button>
      </div>
    </div>
  );
}

// ─── ChatBubble ───────────────────────────────────────────────────────────────

function ChatBubble({ message }: { message: Message }) {
  if (message.role === "system") {
    return (
      <div className="text-center">
        <span className="inline-block text-[10px] text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">
          {message.text}
        </span>
      </div>
    );
  }

  const isUser = message.role === "user";

  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[85%] px-3 py-2 rounded-2xl text-xs leading-relaxed ${
          isUser
            ? "bg-indigo-600 text-white rounded-br-sm"
            : "bg-gray-100 text-gray-800 rounded-bl-sm"
        }`}
      >
        {message.text}
      </div>
    </div>
  );
}
