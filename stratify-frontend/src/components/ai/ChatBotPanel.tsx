import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import {
  Loader2, Send, TrendingUp, TrendingDown, AlertTriangle,
  Lightbulb, BarChart2, Zap, ChevronRight, Sparkles,
  ArrowUpRight, Info, MessageSquare, Table
} from "lucide-react";
import myCursorIcon from '../../assets/STRATIFY_2.svg'; 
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

type SummaryCardData = {
  title: string;
  content: string;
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

// ─── ChatbotPanel ─────────────────────────────────────────────────────────────

export default function ChatbotPanel({ dashboard, onAction }: Props) {
  const [summaryCard, setSummaryCard] = useState<SummaryCardData | null>(null);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [activeTab, setActiveTab] = useState<"insights" | "chat">("insights");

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
    setSummaryCard(null);

    fetch(`${API_BASE_URL}/analyze/${id}`, { method: "POST" })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        if (data.summary_card) {
          setSummaryCard(data.summary_card);
        }

        setMessages((prev) => {
          if (prev.length > 0) return prev;
          return [
            {
              id: generateId(),
              role: "ai",
              text: `Dataset analysis complete! I've loaded a direct data understanding card summarizing structural schemas and predicted layout trends. Let me know if you need to build custom configurations.`,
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
          text: "Could not load intelligence card summary for this dataset workspace.",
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
          { id: generateId(), role: "ai", text: data.answer, data: data.response, timestamp: new Date(), hasTableData: hasTable },
          { id: generateId(), role: "system", text: "✓ Dashboard updated", timestamp: new Date() },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          { id: generateId(), role: "ai", text: data.answer, data: data.response, timestamp: new Date(), hasTableData: hasTable },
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
              <p className="text-[13px] font-semibold text-gray-900 leading-none">Data Intelligence Hub</p>
              <p className="text-[10px] text-gray-400 mt-0.5">
                {insightsLoading ? "Analyzing matrix…" : summaryCard ? "Unified dataset overview active" : "0 components parsed"}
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
              {tab === "insights" ? "Executive Summary" : tab.charAt(0).toUpperCase() + tab.slice(1)}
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
          <div className="p-4">
            {insightsLoading && (
              <div className="flex flex-col items-center justify-center py-14 gap-3">
                <div className="relative">
                  <div className="w-10 h-10 rounded-full border-2 border-indigo-100 border-t-indigo-500 animate-spin" />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <BarChart2 size={14} className="text-indigo-400" />
                  </div>
                </div>
                <p className="text-xs text-gray-400 animate-pulse">Generating predictive data trend summary…</p>
              </div>
            )}

            {!insightsLoading && !summaryCard && (
              <div className="flex flex-col items-center justify-center py-16 gap-2 text-center px-4">
                <div className="w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center mb-1">
                  <Info size={16} className="text-gray-400" />
                </div>
                <p className="text-xs font-medium text-gray-600">No profile insights parsed</p>
                <p className="text-[11px] text-gray-400">Select an analytics workbook dashboard matrix frame to begin.</p>
              </div>
            )}

            {!insightsLoading && summaryCard && (
            <div className="relative overflow-hidden bg-gradient-to-br from-white via-gray-50 to-gray-100/90 rounded-2xl p-5 text-[12px] leading-relaxed text-gray-700 transition-all duration-300 border border-white/70 shadow-[0_4px_6px_-1px_rgba(0,0,0,0.05),0_16px_24px_-4px_rgba(0,0,0,0.08)] hover:shadow-[0_10px_15px_-3px_rgba(0,0,0,0.08),0_25px_35px_-10px_rgba(0,0,0,0.15)] hover:-translate-y-1 active:translate-y-0 animate-in fade-in slide-in-from-bottom-2 duration-300">
                                
              <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/5 to-white/30 pointer-events-none" />
                                
                <div className="text-[11.5px] leading-relaxed tracking-normal text-gray-700 font-normal">
                  <FormattedMessage text={summaryCard.content || ""} isUser={false} />
                </div>
            </div>
            )}
          </div>
        )}

        {/* CHAT TAB */}
        {activeTab === "chat" && (
          <div className="flex flex-col min-h-full justify-between">
            <div className="p-3 space-y-3 flex-1">
              {messages.length === 0 && !insightsLoading && (
                <div className="flex flex-col items-center justify-center py-12 gap-3 text-center px-3 animate-in fade-in duration-500">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-violet-100 to-indigo-100 flex items-center justify-center shadow-sm">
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
                          className="text-[10px] px-2.5 py-1 rounded-md border border-gray-200 bg-white text-gray-600 hover:border-indigo-300 hover:bg-indigo-50/50 hover:text-indigo-700 transition-all font-medium hover:shadow-sm"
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
                        className="text-[10px] px-2.5 py-1 rounded-md border border-gray-200 bg-gray-50 text-gray-600 hover:border-indigo-300 hover:bg-indigo-50/50 hover:text-indigo-700 transition-all font-medium hover:shadow-sm"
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
        <div className="flex gap-2 items-center bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 transition-all focus-within:bg-white focus-within:border-indigo-400 focus-within:ring-2 focus-within:ring-indigo-100">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              e.target.style.height = "auto";
              e.target.style.height = `${e.target.scrollHeight}px`;
            }}
            onKeyDown={(e) => {
              if (e.key === " ") {
                e.stopPropagation();
              }
            
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
              }
            }}
            placeholder="Ask Stratify"
            rows={1}
            disabled={sending}
            className="flex-1 resize-none overflow-y-auto bg-transparent mb-[0.5px] min-h-[22px] max-h-[100px] text-[12px] leading-relaxed text-gray-800 placeholder:text-gray-400 focus:outline-none"
          />
          <button
            onClick={() => sendMessage()}
            disabled={sending || !input.trim()}
            className="relative overflow-hidden shrink-0 w-8 h-8 flex items-center justify-center bg-gradient-to-b from-[#6366f1] via-[#4f46e5] to-[#4338ca] rounded-xl text-white hover:brightness-110 active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed transition-all border border-white/20 shadow-[0_2px_4px_rgba(0,0,0,0.1),0_4px_12px_rgba(79,70,229,0.3)]"
          >
            <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/5 to-white/25 pointer-events-none" />
            <div className="relative z-10">
              {sending ? (
                <Loader2 size={14} className="animate-spin text-white/80" />
              ) : (
                <img 
                  src={myCursorIcon} 
                  alt="Send" 
                  className="w-4 h-4 object-contain select-none pointer-events-none drop-shadow-[0_1px_2px_rgba(0,0,0,0.2)]" 
                />
              )}
            </div>
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── ChatBubble ───────────────────────────────────────────────────────────────

function ChatBubble({ message }: { message: Message }) {
  if (message.role === "system") {
    return (
      <div className="flex items-center justify-center gap-1.5 py-1 animate-in fade-in duration-200">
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
    <div className={`flex flex-col gap-1 ${isUser ? "items-end" : "items-start"} w-full animate-in fade-in slide-in-from-bottom-1 duration-250 ease-out`}>
      {!isUser && (
        <div className="flex items-center gap-1.5 ml-1">
          <div className="w-4 h-4 rounded-md bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center shadow-sm">
            <Sparkles size={8} className="text-white" />
          </div>
          <span className="text-[10px] text-gray-400 font-semibold">AI Assistant</span>
        </div>
      )}

      <div
        className={`
          relative overflow-hidden max-w-[92%] px-3.5 py-2.5 rounded-2xl text-[12px] leading-relaxed transition-all duration-200
          ${isUser
            ? "bg-gradient-to-br from-indigo-500 via-indigo-600 to-indigo-700 text-white rounded-tr-sm border border-indigo-400/30 shadow-[0_3px_5px_-1px_rgba(79,70,229,0.15),0_8px_16px_-4px_rgba(79,70,229,0.25)]"
            : "bg-gradient-to-br from-white via-gray-50 to-gray-100/95 text-gray-800 rounded-tl-sm border border-white/80 shadow-[0_4px_6px_-1px_rgba(0,0,0,0.04),0_12px_20px_-4px_rgba(0,0,0,0.08)]"
          }
          ${message.hasTableData ? "w-full max-w-full overflow-x-auto" : ""}
        `}
      >
        <div className={`
          absolute inset-0 pointer-events-none bg-gradient-to-tr from-transparent via-white/5 
          ${isUser ? "to-white/25" : "to-white/40"}
        `} />

        <div className="relative z-10">
          <FormattedMessage text={message.text} isUser={isUser} />
        </div>
      </div>

      {message.timestamp && (
        <span className="text-[9px] text-gray-300 px-1 font-medium mt-0.5">{formatTime(message.timestamp)}</span>
      )}
    </div>
  );
}

// ─── Clean Markdown Engine Parser ───────────────────────────────────────────

function FormattedMessage({ text = "", isUser }: { text: string; isUser: boolean }) {
  const rawLines = text.split("\n");
  const parsedBlocks: React.ReactNode[] = [];
  
  let currentTableRows: string[] = [];

  const flushTable = (rows: string[], keyIndex: number) => {
    if (rows.length < 2) return null;
    
    const dataRows = rows.filter(row => !row.match(/^[|\s-:-]+$/) && row.replace(/[^|]/g, "").length > 1);
    
    return (
      <div key={`table-${keyIndex}`} className="overflow-x-auto my-3 border border-gray-200/60 rounded-xl shadow-[0_2px_8px_-2px_rgba(0,0,0,0.04)]">
        <table className="min-w-full divide-y divide-gray-200/80 text-[11px]">
          <thead>
            {dataRows.slice(0, 1).map((row, rIdx) => {
              const cells = row.split("|").map(c => c.trim()).filter((_, i, a) => i > 0 && i < a.length - 1);
              return (
                <tr key={`h-${rIdx}`} className="bg-gray-50/90 border-b border-gray-200">
                  {cells.map((cell, cIdx) => (
                    <th key={cIdx} className="px-3 py-2 text-left font-semibold text-gray-700 border-r border-gray-100 last:border-0 uppercase tracking-wider text-[10px]">
                      {renderInlineStyles(cell, isUser)}
                    </th>
                  ))}
                </tr>
              );
            })}
          </thead>
          <tbody className="divide-y divide-gray-100 bg-white">
            {dataRows.slice(1).map((row, rIdx) => {
              const cells = row.split("|").map(c => c.trim()).filter((_, i, a) => i > 0 && i < a.length - 1);
              return (
                <tr key={rIdx} className="hover:bg-indigo-50/20 odd:bg-gray-50/30 transition-colors">
                  {cells.map((cell, cIdx) => (
                    <td key={cIdx} className="px-3 py-2 text-gray-600 border-r border-gray-100 last:border-0 font-normal">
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
    
    if (line.trim().startsWith("|")) {
      currentTableRows.push(line);
      continue;
    }
    
    if (currentTableRows.length > 0) {
      parsedBlocks.push(flushTable(currentTableRows, i));
      currentTableRows = [];
    }

    if (line.trim().startsWith("###")) {
      const headerText = line.replace("###", "").trim();
      parsedBlocks.push(
        <h3 key={i} className={`text-[13px] font-bold mt-4 mb-2 flex items-center gap-1 ${isUser ? "text-white" : "text-gray-900 border-b border-gray-100 pb-1"}`}>
          {renderInlineStyles(headerText, isUser)}
        </h3>
      );
      continue;
    }

    if (line.trim().startsWith("* ") || line.trim().startsWith("- ")) {
      const listText = line.trim().substring(2);
      parsedBlocks.push(
        <div key={i} className="flex items-start gap-2 ml-1 my-1.5">
          <span className={`mt-2 w-1 h-1 rounded-full shrink-0 ${isUser ? "bg-white" : "bg-indigo-500 shadow-sm"}`} />
          <span className="flex-1 text-[12px]">{renderInlineStyles(listText, isUser)}</span>
        </div>
      );
      continue;
    }

    if (line.trim() === "") {
      if (i < rawLines.length - 1) parsedBlocks.push(<div key={i} className="h-2" />);
    } else {
      parsedBlocks.push(<p key={i} className="my-1 text-[12px]">{renderInlineStyles(line, isUser)}</p>);
    }
  }

  if (currentTableRows.length > 0) {
    parsedBlocks.push(flushTable(currentTableRows, rawLines.length));
  }

  return <>{parsedBlocks}</>;
}

function renderInlineStyles(text: string, isUser: boolean): React.ReactNode {
  const inlineParts = text.split(/(!\[.*?\]\(.*?\)\s*|\*\*.*?\*\*|`.*?`)/g);
  
  return inlineParts.map((part, index) => {
    // 1. Markdown Images
    if (part.startsWith("![") && part.includes("](")) {
      const altMatch = part.match(/!\[(.*?)\]/);
      const urlMatch = part.match(/\((.*?)\)/);
      const alt = altMatch ? altMatch[1] : "Image";
      const src = urlMatch ? urlMatch[1] : "";

      return (
        <img 
          key={index} 
          src={src} 
          alt={alt} 
          className="h-auto object-contain my-5 mx-auto block transition-all" 
          style={{ maxWidth: "190px", width: "100%" }}
        />
      );
    }

    // 2. Bold Style
    if (part.startsWith("**") && part.endsWith("**")) {
      const coreText = part.replaceAll("**", "");
      // Detect and turn single emoji tokens into stylized standalone icons
      if (coreText.trim().length <= 3 && /\p{Emoji}/u.test(coreText)) {
        return (
          <span key={index} className="inline-block mx-0.5 transform scale-110 select-none">
            {coreText}
          </span>
        );
      }
      return (
        <strong key={index} className={`font-bold ${isUser ? "text-white" : "text-indigo-600 font-semibold"}`}>
          {coreText}
        </strong>
      );
    }

    // 3. Inline Code Block Style
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code key={index} className={`px-1.5 py-0.5 rounded-md text-[10.5px] font-mono tracking-tight shadow-sm border ${isUser ? "bg-indigo-700/50 text-indigo-50 border-indigo-600/40" : "bg-gray-100 text-pink-600 border-gray-200/50"}`}>
          {part.replaceAll("`", "")}
        </code>
      );
    }

    // 4. Fallback Regular text
    return part;
  });
}

// ─── TypingIndicator ─────────────────────────────────────────────────────────

function TypingIndicator() {
  return (
    <div className="flex items-start gap-1.5 animate-in fade-in duration-200">
      <div className="w-4 h-4 rounded-md bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center mt-0.5 shadow-sm">
        <Sparkles size={8} className="text-white" />
      </div>
      <div className="bg-white border border-gray-200 rounded-2xl rounded-tl-sm px-3 py-2 shadow-[0_2px_4px_rgba(0,0,0,0.02)] flex items-center gap-1">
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