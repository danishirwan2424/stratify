import { useEffect, useRef, useState, useCallback } from "react";
import {
  Loader2, Send, TrendingUp, TrendingDown, AlertTriangle,
  Lightbulb, BarChart2, Zap, ChevronRight, Sparkles,
  ArrowUpRight, Info, MessageSquare,
} from "lucide-react";
import type { Dashboard, Action } from "../../pages/dashboard/DashboardPage";

// ─── Types ────────────────────────────────────────────────────────────────────

type Role = "user" | "ai" | "system";

type Message = {
  role: Role;
  text: string;
  timestamp?: Date;
  id?: string;
};

type InsightSeverity = "positive" | "warning" | "neutral" | "critical";

type Insight = {
  id: number;
  type: string;
  context_text: string;
  action?: Action;
  severity?: InsightSeverity;
  metric?: string;
  delta?: string;
};

type Props = {
  dashboard: Dashboard | null;
  onAction: (action: Action) => void;
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function generateId() {
  return Math.random().toString(36).slice(2, 9);
}

function formatTime(date: Date) {
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function getSeverityFromType(type: string): InsightSeverity {
  if (!type) return "neutral";
  const t = type.toLowerCase();
  if (t.includes("warn") || t.includes("anomal") || t.includes("drop")) return "warning";
  if (t.includes("critical") || t.includes("error") || t.includes("loss")) return "critical";
  if (t.includes("trend") || t.includes("grow") || t.includes("increas")) return "positive";
  return "neutral";
}

const SEVERITY_CONFIG: Record<InsightSeverity, {
  icon: typeof TrendingUp;
  bg: string;
  border: string;
  iconColor: string;
  badge: string;
  label: string;
}> = {
  positive: {
    icon: TrendingUp,
    bg: "bg-emerald-50",
    border: "border-emerald-200",
    iconColor: "text-emerald-500",
    badge: "bg-emerald-100 text-emerald-700",
    label: "Opportunity",
  },
  warning: {
    icon: AlertTriangle,
    bg: "bg-amber-50",
    border: "border-amber-200",
    iconColor: "text-amber-500",
    badge: "bg-amber-100 text-amber-700",
    label: "Watch",
  },
  critical: {
    icon: TrendingDown,
    bg: "bg-red-50",
    border: "border-red-200",
    iconColor: "text-red-500",
    badge: "bg-red-100 text-red-700",
    label: "Alert",
  },
  neutral: {
    icon: Lightbulb,
    bg: "bg-blue-50",
    border: "border-blue-200",
    iconColor: "text-blue-500",
    badge: "bg-blue-100 text-blue-700",
    label: "Insight",
  },
};

// ─── ChatbotPanel ─────────────────────────────────────────────────────────────

export default function ChatbotPanel({ dashboard, onAction }: Props) {
  const [insights, setInsights] = useState<Insight[]>([]);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [activeTab, setActiveTab] = useState<"insights" | "chat">("insights");
  const [expandedInsight, setExpandedInsight] = useState<number | null>(null);
  const [appliedActions, setAppliedActions] = useState<Set<number>>(new Set());

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const [clickableColumns, setClickableColumns] = useState<string[]>([]);
  const [promptSuggestions, setPromptSuggestions] = useState<string[]>([
    "Show columns",
    "Show KPI",
    "Total revenue",
    "Show bar chart",
    "Add pie chart",
    "Scatter plot",
    "Visualize this data",
  ]);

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
    setInsights([]);

    fetch(`http://127.0.0.1:8000/analyze/${id}`, { method: "POST" })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        const enriched = (data.insights ?? []).map((ins: Insight) => ({
          ...ins,
          severity: ins.severity ?? getSeverityFromType(ins.type),
        }));
        setInsights(enriched);

        setMessages((prev) => {
          if (prev.length > 0) return prev;
          return [
            {
              id: generateId(),
              role: "ai",
              text: `I've finished analyzing your dataset and found ${enriched.length} insight${enriched.length !== 1 ? "s" : ""}. Switch to the Insights tab to explore them, or ask me anything about your data below.`,
              timestamp: new Date(),
            },
          ];
        });
      })
      .catch(() => {
        setMessages([{
          id: generateId(),
          role: "system",
          text: "Could not load insights for this dataset.",
          timestamp: new Date(),
        }]);
      })
      .finally(() => setInsightsLoading(false));
  }, [dashboard?.dataset_id, dashboard?.dashboard_id]);

  // ─── Send message ────────────────────────────────────────────────────────────

  const sendMessage = useCallback(async (overrideText?: string) => {
    const trimmed = (overrideText ?? input).trim();
    if (!trimmed || sending) return;

    setMessages((prev) => [
      ...prev,
      { id: generateId(), role: "user", text: trimmed, timestamp: new Date() },
    ]);
    setInput("");
    if (textareaRef.current) textareaRef.current.style.height = "auto";
    setSending(true);
    setActiveTab("chat");

    try {
      const res = await fetch("http://127.0.0.1:8000/ai-query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: trimmed, dashboard }),
      });

      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data.columns) {
  setClickableColumns(data.columns);
} else {
  setClickableColumns([]);
}
      if (data.suggestions) {
  setPromptSuggestions(data.suggestions);
}

      if (data.type === "action") {
        onAction(data as Action);
        setMessages((prev) => [
          ...prev,
          { id: generateId(), role: "ai", text: data.answer, timestamp: new Date() },
          { id: generateId(), role: "system", text: "✓ Dashboard updated", timestamp: new Date() },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          { id: generateId(), role: "ai", text: data.answer, timestamp: new Date() },
          
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: generateId(),
          role: "system",
          text: "Connection issue — please try again.",
          timestamp: new Date(),
        },
      ]);
    } finally {
      setSending(false);
    }
  }, [input, sending, dashboard, onAction]);

  const handleApplyAction = (insight: Insight) => {
    if (!insight.action) return;
    onAction(insight.action);
    setAppliedActions((prev) => new Set(prev).add(insight.id));
  };

  const unreadCount = messages.filter((m) => m.role !== "user").length;

  // ─── Render ──────────────────────────────────────────────────────────────────

  return (
    <div
      className="w-full h-full flex flex-col bg-white"
      style={{ fontFamily: "'DM Sans', 'Instrument Sans', system-ui, sans-serif" }}
    >
      {/* ── Header ── */}
      <div className="px-4 pt-4 pb-0 border-b border-gray-100">
<div className="flex items-center gap-2 mb-3">
  <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-violet-600 to-indigo-600 flex items-center justify-center shadow-sm">
    <Sparkles size={13} className="text-white" />
  </div>

  <div>
    <p className="text-[13px] font-semibold text-gray-900 leading-none">
      Data Intelligence
    </p>
    <p className="text-[10px] text-gray-400 mt-0.5">
      {insightsLoading
        ? "Analyzing…"
        : insights.length > 0
        ? `${insights.length} insights found`
        : "Ready"}
    </p>
  </div>
</div>

        {/* Tabs */}
        <div className="flex gap-0">
          {(["insights", "chat"] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`
                relative flex items-center gap-1.5 px-3 py-2 text-[11px] font-medium transition-all
                border-b-2 -mb-px
                ${activeTab === tab
                  ? "border-indigo-600 text-indigo-600"
                  : "border-transparent text-gray-400 hover:text-gray-600"
                }
              `}
            >
              {tab === "insights" ? <BarChart2 size={11} /> : <MessageSquare size={11} />}
              {tab.charAt(0).toUpperCase() + tab.slice(1)}
              {tab === "chat" && messages.length > 0 && (
                <span className="ml-0.5 bg-indigo-100 text-indigo-600 rounded-full px-1.5 py-px text-[9px] font-semibold">
                  {unreadCount}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* ── Body ── */}
      <div
        className="
          flex-1 overflow-y-auto
          [&::-webkit-scrollbar]:w-[5px]
          [&::-webkit-scrollbar-track]:bg-transparent
          [&::-webkit-scrollbar-thumb]:rounded-full
          [&::-webkit-scrollbar-thumb]:bg-gray-200
          [&::-webkit-scrollbar-thumb:hover]:bg-indigo-400
        "
      >
        {/* INSIGHTS TAB */}
        {activeTab === "insights" && (
          <div className="p-3 space-y-2">
            {insightsLoading && (
              <div className="flex flex-col items-center justify-center py-10 gap-3">
                <div className="relative">
                  <div className="w-10 h-10 rounded-full border-2 border-indigo-100 border-t-indigo-500 animate-spin" />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <BarChart2 size={14} className="text-indigo-400" />
                  </div>
                </div>
                <p className="text-xs text-gray-400 animate-pulse">Running deep analysis…</p>
              </div>
            )}

            {!insightsLoading && insights.length === 0 && (
              <div className="flex flex-col items-center justify-center py-12 gap-2 text-center px-4">
                <div className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center mb-1">
                  <Info size={16} className="text-gray-400" />
                </div>
                <p className="text-xs font-medium text-gray-600">No insights available</p>
                <p className="text-[11px] text-gray-400">Select a dataset to begin analysis</p>
              </div>
            )}

            {/* Summary strip */}
            {!insightsLoading && insights.length > 0 && (
              <div className="grid grid-cols-3 gap-1.5 mb-3">
                {(["positive", "warning", "critical"] as InsightSeverity[]).map((sev) => {
                  const count = insights.filter((i) => (i.severity ?? getSeverityFromType(i.type)) === sev).length;
                  const cfg = SEVERITY_CONFIG[sev];
                  return (
                    <div key={sev} className={`rounded-lg p-2 ${cfg.bg} ${cfg.border} border text-center`}>
                      <p className={`text-base font-bold ${cfg.iconColor}`}>{count}</p>
                      <p className={`text-[9px] font-semibold uppercase tracking-wide ${cfg.iconColor} opacity-80`}>{cfg.label}</p>
                    </div>
                  );
                })}
              </div>
            )}

            {!insightsLoading && insights.map((insight, index) => {
              const severity = insight.severity ?? getSeverityFromType(insight.type);
              const cfg = SEVERITY_CONFIG[severity];
              const Icon = cfg.icon;
              const isExpanded = expandedInsight === insight.id;
              const isApplied = appliedActions.has(insight.id);

              return (
                <div
                  key={`${insight.id}-${index}`}
                  className={`
                    rounded-xl border transition-all duration-200 overflow-hidden
                    ${cfg.bg} ${cfg.border}
                    ${isExpanded ? "shadow-sm" : ""}
                  `}
                  style={{ animationDelay: `${index * 60}ms` }}
                >
                  <button
                    className="w-full text-left p-3 flex items-start gap-2.5"
                    onClick={() => setExpandedInsight(isExpanded ? null : insight.id)}
                  >
                    <div className={`mt-0.5 shrink-0 w-6 h-6 rounded-md flex items-center justify-center bg-white/70 ${cfg.iconColor}`}>
                      <Icon size={12} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 mb-0.5">
                        <span className={`text-[9px] font-bold uppercase tracking-wider px-1.5 py-px rounded-full ${cfg.badge}`}>
                          {cfg.label}
                        </span>
                        {insight.type && (
                          <span className="text-[9px] text-gray-400 capitalize truncate">{insight.type.replace(/_/g, " ")}</span>
                        )}
                      </div>
                      <p className={`text-[11px] leading-relaxed text-gray-700 ${!isExpanded ? "line-clamp-2" : ""}`}>
                        {insight.context_text}
                      </p>
                    </div>
                    <ChevronRight
                      size={12}
                      className={`shrink-0 text-gray-400 transition-transform duration-200 mt-1 ${isExpanded ? "rotate-90" : ""}`}
                    />
                  </button>

                  {/* Expanded actions */}
                  {isExpanded && insight.action && (
                    <div className="px-3 pb-3 flex items-center gap-2">
                      <button
                        onClick={() => handleApplyAction(insight)}
                        disabled={isApplied}
                        className={`
                          flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium transition-all
                          ${isApplied
                            ? "bg-emerald-100 text-emerald-700 cursor-default"
                            : "bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm hover:shadow-md active:scale-[0.97]"
                          }
                        `}
                      >
                        {isApplied ? (
                          <><Zap size={10} /> Applied</>
                        ) : (
                          <><ArrowUpRight size={10} /> Apply to Dashboard</>
                        )}
                      </button>
                      <button
                        onClick={() => {
                          setActiveTab("chat");
                          sendMessage(`Tell me more about this insight: ${insight.context_text}`);
                        }}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-gray-600 hover:bg-white/80 transition-colors"
                      >
                        <MessageSquare size={10} /> Ask AI
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* CHAT TAB */}
        {activeTab === "chat" && (
          <div className="flex flex-col h-full">
            <div className="flex-1 p-3 space-y-3">
              {/* Welcome state */}
              {messages.length === 0 && !insightsLoading && (
                <div className="flex flex-col items-center justify-center py-8 gap-3 text-center px-3">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-violet-100 to-indigo-100 flex items-center justify-center">
                    <Sparkles size={20} className="text-indigo-500" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-gray-800">Ask me anything</p>
                    <p className="text-[11px] text-gray-400 mt-1">I understand your data deeply and can explain trends, flag anomalies, and suggest actions.</p>
                  </div>
                </div>
              )}

              {/* Messages */}
              {messages.map((msg) => (
                <ChatBubble key={msg.id ?? msg.text} message={msg} />
              ))}

              {sending && <TypingIndicator />}
              <div ref={messagesEndRef} />
            </div>

            {/* Suggestion chips */}
            {messages.length <= 1 && !sending && (
              <div className="px-3 pb-2">
                <p className="text-[10px] text-gray-400 font-medium mb-1.5 uppercase tracking-wide">Suggested questions</p>
                {clickableColumns.length > 0 && (
  <div className="px-3 pb-2">
    <p className="text-[10px] text-gray-400 font-medium mb-1.5 uppercase tracking-wide">
      Columns
    </p>

    <div className="flex flex-wrap gap-1.5">
      {clickableColumns.map((col) => (
        <button
          key={col}
          onClick={() => sendMessage(`Analyze ${col}`)}
          className="
            text-[10px] px-2.5 py-1.5 rounded-full
            border border-gray-200
            bg-white text-gray-700
            hover:border-indigo-300
            hover:bg-indigo-50
            hover:text-indigo-700
            transition-all font-medium
          "
        >
          {col}
        </button>
      ))}
    </div>
  </div>
)}
                <div className="flex flex-wrap gap-1.5">
{promptSuggestions.map((s) => (
  <button
    key={s}
    onClick={() => sendMessage(s)}
    className="
      text-[10px] px-2.5 py-1.5 rounded-full
      border border-gray-200
      bg-gray-50 text-gray-600
      hover:border-indigo-300
      hover:bg-indigo-50
      hover:text-indigo-700
      transition-all font-medium
    "
  >
    {s}
  </button>
))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Input ── */}
      <div className="p-3 border-t border-gray-100 bg-gray-50/50">
        <div className="flex gap-2 items-end bg-white rounded-xl border border-gray-200 px-3 py-2 shadow-sm focus-within:border-indigo-300 focus-within:ring-2 focus-within:ring-indigo-100 transition-all">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              e.target.style.height = "auto";
              e.target.style.height = `${e.target.scrollHeight}px`;
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
              }
            }}
            placeholder="Ask about your data…"
            rows={1}
            disabled={sending}
            className="
              flex-1 resize-none overflow-y-auto bg-transparent
              min-h-[22px] max-h-[100px]
              text-[12px] leading-relaxed text-gray-800 placeholder:text-gray-400
              focus:outline-none border-none
            "
          />
          <button
            onClick={() => sendMessage()}
            disabled={sending || !input.trim()}
            className="
              shrink-0 w-7 h-7 flex items-center justify-center
              bg-indigo-600 rounded-lg text-white
              hover:bg-indigo-700 active:scale-95
              disabled:opacity-30 disabled:cursor-not-allowed
              transition-all shadow-sm
              self-end mb-0.5
            "
          >
            {sending
              ? <Loader2 size={12} className="animate-spin" />
              : <Send size={12} />
            }
          </button>
        </div>
        <p className="text-[9px] text-gray-400 text-center mt-1.5">Enter to send · Shift+Enter for new line</p>
      </div>
    </div>
  );
}

// ─── ChatBubble ───────────────────────────────────────────────────────────────

function ChatBubble({ message }: { message: Message }) {
  if (message.role === "system") {
    return (
      <div className="flex items-center justify-center gap-1.5 py-1">
        <div className="h-px flex-1 bg-gray-100" />
        <span className="text-[10px] text-gray-400 bg-gray-100 px-2.5 py-1 rounded-full font-medium whitespace-nowrap">
          {message.text}
        </span>
        <div className="h-px flex-1 bg-gray-100" />
      </div>
    );
  }

  const isUser = message.role === "user";

  return (
    <div className={`flex flex-col gap-1 ${isUser ? "items-end" : "items-start"}`}>
      {!isUser && (
        <div className="flex items-center gap-1.5 ml-1">
          <div className="w-4 h-4 rounded-md bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center">
            <Sparkles size={8} className="text-white" />
          </div>
          <span className="text-[10px] text-gray-400 font-medium">AI Assistant</span>
        </div>
      )}

      <div
        className={`
          max-w-[88%] px-3 py-2.5 rounded-2xl text-[12px] leading-relaxed
          ${isUser
            ? "bg-indigo-600 text-white rounded-tr-sm shadow-sm shadow-indigo-200"
            : "bg-white text-gray-800 rounded-tl-sm border border-gray-100 shadow-sm"
          }
        `}
      >
        <FormattedMessage text={message.text} isUser={isUser} />
      </div>

      {message.timestamp && (
        <span className="text-[9px] text-gray-300 px-1">{formatTime(message.timestamp)}</span>
      )}
    </div>
  );
}

// ─── FormattedMessage: bolds numbers and key terms ───────────────────────────

function FormattedMessage({ text, isUser }: { text: string; isUser: boolean }) {
  // Bold percentages, numbers with units, and key BI terms
  const parts = text.split(/(\b\d[\d,]*\.?\d*\s?(?:%|x|X|k|K|M|B)?\b|\b(?:increased|decreased|grew|declined|outperformed|underperformed|significantly|critical|notable)\b)/gi);

  return (
    <>
      {parts.map((part, i) => {
        const isHighlight = /^\d|^(?:increased|decreased|grew|declined|outperformed|underperformed|significantly|critical|notable)$/i.test(part);
        return isHighlight ? (
          <strong key={i} className={`font-semibold ${isUser ? "text-indigo-100" : "text-indigo-700"}`}>
            {part}
          </strong>
        ) : (
          <span key={i}>{part}</span>
        );
      })}
    </>
  );
}

// ─── TypingIndicator ─────────────────────────────────────────────────────────

function TypingIndicator() {
  return (
    <div className="flex items-start gap-1.5">
      <div className="w-4 h-4 rounded-md bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center mt-0.5">
        <Sparkles size={8} className="text-white" />
      </div>
      <div className="bg-white border border-gray-100 rounded-2xl rounded-tl-sm px-3 py-2.5 shadow-sm flex items-center gap-1.5">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="w-1.5 h-1.5 rounded-full bg-indigo-400 inline-block"
            style={{
              animation: "bounce 1.2s ease-in-out infinite",
              animationDelay: `${i * 0.15}s`,
            }}
          />
        ))}
      </div>
      <style>{`
        @keyframes bounce {
          0%, 80%, 100% { transform: translateY(0); opacity: 0.5; }
          40% { transform: translateY(-5px); opacity: 1; }
        }
      `}</style>
    </div>
  );
}
