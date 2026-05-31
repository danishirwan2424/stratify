import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import {
  Loader2, Send, TrendingUp, TrendingDown, AlertTriangle,
  Lightbulb, BarChart2, Zap, ChevronRight, Sparkles,
  ArrowUpRight, Info, MessageSquare, Table
} from "lucide-react";
import type { Dashboard, Action } from "../../pages/dashboard/DashboardPage";

// ─── Types ────────────────────────────────────────────────────────────────────

type Role = "user" | "ai" | "system";

type Message = {
  role: Role;
  text: string;
  timestamp?: Date;
  id?: string;
  hasTableData?: boolean;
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
    bg: "bg-emerald-50/60",
    border: "border-emerald-100",
    iconColor: "text-emerald-600",
    badge: "bg-emerald-100 text-emerald-700",
    label: "Opportunity",
  },
  warning: {
    icon: AlertTriangle,
    bg: "bg-amber-50/60",
    border: "border-amber-100",
    iconColor: "text-amber-600",
    badge: "bg-amber-100 text-amber-700",
    label: "Watch",
  },
  critical: {
    icon: TrendingDown,
    bg: "bg-red-50/60",
    border: "border-red-100",
    iconColor: "text-red-600",
    badge: "bg-red-100 text-red-700",
    label: "Alert",
  },
  neutral: {
    icon: Lightbulb,
    bg: "bg-blue-50/60",
    border: "border-blue-100",
    iconColor: "text-blue-600",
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
    "Provide executive dataset overview",
    "Identify trends & anomalies",
    "Calculate global key metrics",
    "What chart can I build with this?",
    "Show column structural integrity"
  ]);

  const API_BASE_URL = "http://127.0.0.1:8000";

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

    fetch(`${API_BASE_URL}/analyze/${id}`, { method: "POST" })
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
              text: `Deep analysis complete! Found **${enriched.length} context insights** across the dataset infrastructure. Choose a tab to get started, or run structural requests below.`,
              timestamp: new Date(),
            },
          ];
        });
      })
      .catch((err) => {
        console.error("Dashboard Insight Fetch Exception: ", err);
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
      const structuredPayload = {
        question: trimmed,
        dashboard_meta: {
          title: dashboard?.title,
          type: dashboard?.dashboard_type,
          columns_available: dashboard?.data && dashboard.data.length > 0 ? Object.keys(dashboard.data[0]) : [],
          sample_size: dashboard?.data?.length ?? 0
        },
        dashboard: {
          data: dashboard?.data ?? []
        }
      };

      const res = await fetch(`${API_BASE_URL}/ai-query`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(structuredPayload),
      });

      if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
      const data = await res.json();
      
      if (data.columns) setClickableColumns(data.columns);
      if (data.suggestions) setPromptSuggestions(data.suggestions);

      const hasTable = data.answer?.includes("|") && data.answer?.includes("-");

      if (data.type === "action") {
        onAction(data as Action);
        setMessages((prev) => [
          ...prev,
          { id: generateId(), role: "ai", text: data.answer, timestamp: new Date(), hasTableData: hasTable },
          { id: generateId(), role: "system", text: "✓ Dashboard updated", timestamp: new Date() },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          { id: generateId(), role: "ai", text: data.answer, timestamp: new Date(), hasTableData: hasTable },
        ]);
      }
    } catch (error) {
      console.error("AI Assistant Pipeline Connection Crash Details: ", error);
      setMessages((prev) => [
        ...prev,
        {
          id: generateId(),
          role: "system",
          text: "Connection issue — please verify local endpoint server matrix status.",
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

  const severityCounts = useMemo(() => {
    return {
      positive: insights.filter((i) => (i.severity ?? getSeverityFromType(i.type)) === "positive").length,
      warning: insights.filter((i) => (i.severity ?? getSeverityFromType(i.type)) === "warning").length,
      critical: insights.filter((i) => (i.severity ?? getSeverityFromType(i.type)) === "critical").length,
    };
  }, [insights]);

  return (
    <div
      className="w-full h-full flex flex-col bg-white"
      style={{ fontFamily: "'DM Sans', 'Instrument Sans', system-ui, sans-serif" }}
    >
      {/* ── Header ── */}
      <div className="px-4 pt-4 pb-0 border-b border-gray-100 shrink-0">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-violet-600 to-indigo-600 flex items-center justify-center shadow-sm">
              <Sparkles size={13} className="text-white" />
            </div>
            <div>
              <p className="text-[13px] font-semibold text-gray-900 leading-none">Data Intelligence</p>
              <p className="text-[10px] text-gray-400 mt-0.5">
                {insightsLoading ? "Analyzing matrix…" : `${insights.length} data items surfaced`}
              </p>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-2">
          {(["insights", "chat"] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`
                relative flex items-center gap-1.5 px-3 py-2 text-[11px] font-medium transition-all
                border-b-2 -mb-px
                ${activeTab === tab
                  ? "border-indigo-600 text-indigo-600 font-semibold"
                  : "border-transparent text-gray-400 hover:text-gray-600"
                }
              `}
            >
              {tab === "insights" ? <BarChart2 size={11} /> : <MessageSquare size={11} />}
              {tab.charAt(0).toUpperCase() + tab.slice(1)}
              {tab === "chat" && messages.length > 0 && (
                <span className="ml-0.5 bg-indigo-50 text-indigo-600 rounded-full px-1.5 py-px text-[9px] font-semibold">
                  {messages.filter((m) => m.role !== "user").length}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* ── Body ── */}
      <div className="flex-1 overflow-y-auto bg-gray-50/30">
        {activeTab === "insights" && (
          <div className="p-3 space-y-2">
            {insightsLoading && (
              <div className="flex flex-col items-center justify-center py-14 gap-3">
                <div className="relative">
                  <div className="w-10 h-10 rounded-full border-2 border-indigo-100 border-t-indigo-500 animate-spin" />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <BarChart2 size={14} className="text-indigo-400" />
                  </div>
                </div>
                <p className="text-xs text-gray-400 animate-pulse">Running deep multi-variant profile analysis…</p>
              </div>
            )}

            {!insightsLoading && insights.length === 0 && (
              <div className="flex flex-col items-center justify-center py-16 gap-2 text-center px-4">
                <div className="w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center mb-1">
                  <Info size={16} className="text-gray-400" />
                </div>
                <p className="text-xs font-medium text-gray-600">No profile insights parsed</p>
                <p className="text-[11px] text-gray-400">Select an analytics workbook dashboard matrix frame to begin.</p>
              </div>
            )}

            {!insightsLoading && insights.length > 0 && (
              <div className="grid grid-cols-3 gap-1.5 mb-3">
                {(["positive", "warning", "critical"] as InsightSeverity[]).map((sev) => {
                  const count = severityCounts[sev];
                  const cfg = SEVERITY_CONFIG[sev];
                  return (
                    <div key={sev} className={`rounded-xl p-2 bg-white border border-gray-100 shadow-sm text-center`}>
                      <p className={`text-base font-bold ${cfg.iconColor}`}>{count}</p>
                      <p className="text-[9px] font-medium text-gray-400 uppercase tracking-wide">{cfg.label}</p>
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
                    bg-white rounded-xl border border-gray-200/60 shadow-sm transition-all duration-200 overflow-hidden
                    ${isExpanded ? "ring-1 ring-indigo-100 border-indigo-200" : "hover:border-gray-300"}
                  `}
                >
                  <button
                    className="w-full text-left p-3 flex items-start gap-2.5"
                    onClick={() => setExpandedInsight(isExpanded ? null : insight.id)}
                  >
                    <div className={`mt-0.5 shrink-0 w-6 h-6 rounded-lg flex items-center justify-center ${cfg.bg} ${cfg.iconColor}`}>
                      <Icon size={12} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 mb-1">
                        <span className={`text-[9px] font-bold uppercase tracking-wider px-1.5 py-px rounded-md ${cfg.badge}`}>
                          {cfg.label}
                        </span>
                        {insight.type && (
                          <span className="text-[9px] text-gray-400 capitalize truncate">{insight.type.replace(/_/g, " ")}</span>
                        )}
                      </div>
                      <p className={`text-[11px] leading-relaxed text-gray-700 font-medium ${!isExpanded ? "line-clamp-2" : ""}`}>
                        {insight.context_text}
                      </p>
                    </div>
                    <ChevronRight
                      size={12}
                      className={`shrink-0 text-gray-400 transition-transform duration-200 mt-1 ${isExpanded ? "rotate-90" : ""}`}
                    />
                  </button>

                  {isExpanded && insight.action && (
                    <div className="px-3 pb-3 pt-1 border-t border-gray-50 bg-gray-50/30 flex items-center gap-2">
                      <button
                        onClick={() => handleApplyAction(insight)}
                        disabled={isApplied}
                        className={`
                          flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium transition-all
                          ${isApplied
                            ? "bg-emerald-100 text-emerald-700 cursor-default"
                            : "bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm active:scale-[0.97]"
                          }
                        `}
                      >
                        {isApplied ? <><Zap size={10} /> Framework Applied</> : <><ArrowUpRight size={10} /> Render to Board</>}
                      </button>
                      <button
                        onClick={() => {
                          setActiveTab("chat");
                          sendMessage(`Deconstruct this insight data point for me: ${insight.context_text}`);
                        }}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-gray-600 hover:bg-gray-100 transition-colors"
                      >
                        <MessageSquare size={10} /> Explanatory Deepdive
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
          <div className="flex flex-col min-h-full justify-between">
            <div className="p-3 space-y-3 flex-1">
              {messages.length === 0 && !insightsLoading && (
                <div className="flex flex-col items-center justify-center py-12 gap-3 text-center px-3">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-violet-100 to-indigo-100 flex items-center justify-center">
                    <Sparkles size={20} className="text-indigo-500" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-gray-800">Advanced Assistant Engine</p>
                    <p className="text-[11px] text-gray-400 mt-1 max-w-[240px] mx-auto leading-relaxed">
                      Equipped to process standard structural queries, build matrix tables, compute trends, and execute schema modifications.
                    </p>
                  </div>
                </div>
              )}

              {messages.map((msg) => (
                <ChatBubble key={msg.id ?? msg.text} message={msg} />
              ))}

              {sending && <TypingIndicator />}
              <div ref={messagesEndRef} />
            </div>

            {/* Dynamic context conditional chip wrappers */}
            {!sending && (
              <div className="p-3 bg-white border-t border-gray-100 space-y-3">
                {clickableColumns.length > 0 && (
                  <div>
                    <p className="text-[9px] text-gray-400 font-semibold mb-1.5 uppercase tracking-wider flex items-center gap-1">
                      <Table size={10} /> Available Dataset Columns
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {clickableColumns.map((col) => (
                        <button
                          key={col}
                          onClick={() => sendMessage(`Analyze column metrics: "${col}"`)}
                          className="text-[10px] px-2.5 py-1 rounded-md border border-gray-200 bg-white text-gray-600 hover:border-indigo-300 hover:bg-indigo-50/50 hover:text-indigo-700 transition-all font-medium"
                        >
                          {col}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                
                <div>
                  <p className="text-[9px] text-gray-400 font-semibold mb-1.5 uppercase tracking-wider">Suggested Actions</p>
                  <div className="flex flex-wrap gap-1.5">
                    {promptSuggestions.map((s) => (
                      <button
                        key={s}
                        onClick={() => sendMessage(s)}
                        className="text-[10px] px-2.5 py-1 rounded-md border border-gray-200 bg-gray-50 text-gray-600 hover:border-indigo-300 hover:bg-indigo-50/50 hover:text-indigo-700 transition-all font-medium"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Input ── */}
      <div className="p-3 border-t border-gray-100 bg-white shrink-0">
        <div className="flex gap-2 items-end bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 transition-all focus-within:bg-white focus-within:border-indigo-400 focus-within:ring-2 focus-within:ring-indigo-100">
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
            placeholder="Ask about this dashboard data…"
            rows={1}
            disabled={sending}
            className="flex-1 resize-none overflow-y-auto bg-transparent min-h-[22px] max-h-[100px] text-[12px] leading-relaxed text-gray-800 placeholder:text-gray-400 focus:outline-none"
          />
          <button
            onClick={() => sendMessage()}
            disabled={sending || !input.trim()}
            className="shrink-0 w-7 h-7 flex items-center justify-center bg-indigo-600 rounded-lg text-white hover:bg-indigo-700 active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed transition-all shadow-sm mb-0.5"
          >
            {sending ? <Loader2 size={12} className="animate-spin" /> : <Send size={12} />}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── ChatBubble (Supports Markdown Tables & Blocks) ───────────────────────────

function ChatBubble({ message }: { message: Message }) {
  if (message.role === "system") {
    return (
      <div className="flex items-center justify-center gap-1.5 py-1">
        <div className="h-px flex-1 bg-gray-100" />
        <span className="text-[10px] text-gray-400 bg-gray-100 px-2.5 py-0.5 rounded-md font-medium">
          {message.text}
        </span>
        <div className="h-px flex-1 bg-gray-100" />
      </div>
    );
  }

  const isUser = message.role === "user";

  return (
    <div className={`flex flex-col gap-1 ${isUser ? "items-end" : "items-start"} w-full`}>
      {!isUser && (
        <div className="flex items-center gap-1.5 ml-1">
          <div className="w-4 h-4 rounded-md bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center">
            <Sparkles size={8} className="text-white" />
          </div>
          <span className="text-[10px] text-gray-400 font-semibold">AI Assistant</span>
        </div>
      )}

      <div
        className={`
          max-w-[92%] px-3.5 py-2.5 rounded-2xl text-[12px] leading-relaxed shadow-sm
          ${isUser
            ? "bg-indigo-600 text-white rounded-tr-sm"
            : "bg-white text-gray-800 rounded-tl-sm border border-gray-200/70"
          }
          ${message.hasTableData ? "w-full max-w-full overflow-x-auto" : ""}
        `}
      >
        <FormattedMessage text={message.text} isUser={isUser} />
      </div>

      {message.timestamp && (
        <span className="text-[9px] text-gray-300 px-1 font-medium">{formatTime(message.timestamp)}</span>
      )}
    </div>
  );
}

// ─── Clean Markdown Engine Parser ───────────────────────────────────────────

function FormattedMessage({ text, isUser }: { text: string; isUser: boolean }) {
  // Pre-process line by line to parse structural element arrays like Headers and lists
  const rawLines = text.split("\n");
  const parsedBlocks: React.ReactNode[] = [];
  
  let currentTableRows: string[] = [];

  const flushTable = (rows: string[], keyIndex: number) => {
    if (rows.length < 2) return null;
    
    // Filter out markdown structural dashes separator lines like |---|---|
    const dataRows = rows.filter(row => !row.match(/^[|\s-:-]+$/) && row.replace(/[^|]/g, "").length > 1);
    
    return (
      <div key={`table-${keyIndex}`} className="overflow-x-auto my-2 border border-gray-100 rounded-lg shadow-sm">
        <table className="min-w-full divide-y divide-gray-200 text-[11px]">
          <tbody className="divide-y divide-gray-100 bg-white">
            {dataRows.map((row, rIdx) => {
              const cells = row.split("|").map(c => c.trim()).filter((_, i, a) => i > 0 && i < a.length - 1);
              const isHeader = rIdx === 0;
              return (
                <tr key={rIdx} className={isHeader ? "bg-gray-50/80 font-bold border-b border-gray-200" : "hover:bg-gray-50"}>
                  {cells.map((cell, cIdx) => (
                    <td key={cIdx} className="px-2.5 py-1.5 text-gray-700 border-r border-gray-100 last:border-0 font-medium">
                      {renderInlineStyles(cell, isUser)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i];
    
    // Check if line belongs to a markdown data table
    if (line.trim().startsWith("|")) {
      currentTableRows.push(line);
      continue;
    }
    
    // If table buffer has elements, render them before processing normal blocks
    if (currentTableRows.length > 0) {
      parsedBlocks.push(flushTable(currentTableRows, i));
      currentTableRows = [];
    }

    // Parse Markdown Headers (e.g., ### Executive Overview)
    if (line.trim().startsWith("###")) {
      const headerText = line.replace("###", "").trim();
      parsedBlocks.push(
        <h3 key={i} className={`text-[13px] font-bold mt-1.5 mb-1 ${isUser ? "text-white" : "text-gray-900"}`}>
          {renderInlineStyles(headerText, isUser)}
        </h3>
      );
      continue;
    }

    // Parse Bullet Lists (e.g., * Data Gaps Found:)
    if (line.trim().startsWith("* ") || line.trim().startsWith("- ")) {
      const listText = line.trim().substring(2);
      parsedBlocks.push(
        <div key={i} className="flex items-start gap-1.5 ml-1 my-0.5">
          <span className={`mt-1.5 w-1 h-1 rounded-full shrink-0 ${isUser ? "bg-white" : "bg-indigo-500"}`} />
          <span className="flex-1">{renderInlineStyles(listText, isUser)}</span>
        </div>
      );
      continue;
    }

    // Fallback simple line break strings
    if (line.trim() === "") {
      if (i < rawLines.length - 1) parsedBlocks.push(<div key={i} className="h-1.5" />);
    } else {
      parsedBlocks.push(<p key={i} className="my-0.5">{renderInlineStyles(line, isUser)}</p>);
    }
  }

  // Final validation if trailing table items exist at end of message context text
  if (currentTableRows.length > 0) {
    parsedBlocks.push(flushTable(currentTableRows, rawLines.length));
  }

  return <>{parsedBlocks}</>;
}

// Helper utility to parse inline bolding blocks safely across lines
function renderInlineStyles(text: string, isUser: boolean): React.ReactNode {
  const inlineParts = text.split(/(\*\*.*?\*\*|`.*?`)/g);
  return inlineParts.map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={index} className={`font-bold ${isUser ? "text-white" : "text-indigo-600 font-semibold"}`}>
          {part.replaceAll("**", "")}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code key={index} className={`px-1 py-0.5 rounded text-[10px] font-mono ${isUser ? "bg-indigo-700 text-indigo-100" : "bg-gray-100 text-pink-600"}`}>
          {part.replaceAll("`", "")}
        </code>
      );
    }
    return part;
  });
}

// ─── TypingIndicator ─────────────────────────────────────────────────────────

function TypingIndicator() {
  return (
    <div className="flex items-start gap-1.5">
      <div className="w-4 h-4 rounded-md bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center mt-0.5">
        <Sparkles size={8} className="text-white" />
      </div>
      <div className="bg-white border border-gray-200 rounded-2xl rounded-tl-sm px-3 py-2 shadow-sm flex items-center gap-1">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="w-1 h-1 rounded-full bg-indigo-500 inline-block animate-bounce"
            style={{ animationDelay: `${i * 0.15}s` }}
          />
        ))}
      </div>
    </div>
  );
}