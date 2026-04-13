import { useState } from "react";

type Props = {
  dashboard: any;
  onAction: (action: any) => void;
};

export default function ChatbotPanel({ dashboard, onAction }: Props) {
  const [messages, setMessages] = useState<string[]>([]);
  const [input, setInput] = useState("");

  const sendMessage = async () => {
    if (!input.trim()) return;

    const userMsg = input;
    setMessages(prev => [...prev, "🧑 " + userMsg]);
    setInput("");

    try {
      console.log("📊 Sending dashboard:", dashboard); // ✅ correct debug

      const res = await fetch("http://127.0.0.1:8000/ai-query", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          question: userMsg,
          dashboard: dashboard,
        }),
      });

      const data = await res.json();

      // =========================
      // 🔥 TEXT RESPONSE
      // =========================
      if (data.type === "text") {
        setMessages(prev => [...prev, "🤖 " + data.answer]);
      }

      // =========================
      // 🔥 ACTION RESPONSE
      // =========================
      if (data.type === "action") {
        setMessages(prev => [...prev, "🤖 " + data.answer]);

        // 🔥 Apply action to dashboard
        onAction(data);
      }

    } catch (err) {
      setMessages(prev => [...prev, "❌ Error talking to AI"]);
    }
  };

  return (
    <div className="w-1/5 bg-white border-l flex flex-col">

      {/* Header */}
      <div className="p-3 border-b font-semibold">
        AI Assistant
      </div>

      {/* Messages */}
      <div className="flex-1 p-3 overflow-auto text-sm space-y-2">
        {messages.map((msg, i) => (
          <div key={i}>{msg}</div>
        ))}
      </div>

      {/* Input */}
      <div className="p-3 border-t flex gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          className="flex-1 border rounded px-2 py-1 text-sm"
          placeholder="Ask about your data..."
        />
        <button
          onClick={sendMessage}
          className="px-3 py-1 bg-black text-white rounded"
        >
          Send
        </button>
      </div>

    </div>
  );
}