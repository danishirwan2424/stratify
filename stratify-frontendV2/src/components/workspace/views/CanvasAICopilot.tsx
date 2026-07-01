import { useState } from "react";
import { Sparkles, Send } from "lucide-react";

interface Message {
  role: string;
  text: string;
}

interface CanvasAICopilotProps {
  objective: string;
}

export default function CanvasAICopilot({ objective }: CanvasAICopilotProps) {
  const [messages, setMessages] = useState<Message[]>([
    { role: "assistant", text: `Hi there! Workspace initialized for: "${objective}". How can I help you construct charts today?` }
  ]);
  const [inputMessage, setInputMessage] = useState("");

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputMessage.trim()) return;
    
    setMessages([...messages, { role: "user", text: inputMessage }]);
    setInputMessage("");
    
    setTimeout(() => {
      setMessages(prev => [...prev, { 
        role: "assistant", 
        text: "Parsing datasets to map out your widget..." 
      }]);
    }, 1000);
  };

  return (
    <div className="w-80 bg-white border-l border-gray-200 flex flex-col shrink-0">
      {/* Chat Header */}
      <div className="p-4 border-b flex items-center gap-2 bg-gradient-to-r from-violet-50/50 to-white">
        <div className="bg-violet-100 p-1.5 rounded-lg text-violet-600">
          <Sparkles size={16} className="fill-violet-200" />
        </div>
        <span className="font-bold text-sm text-gray-900">Stratify AI Copilot</span>
      </div>

      {/* Chat History */}
      <div className="flex-1 p-4 overflow-y-auto space-y-4 text-xs">
        {messages.map((msg, idx) => (
          <div key={idx} className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}>
            <div className={`p-3 rounded-2xl max-w-[88%] leading-relaxed shadow-sm border ${
              msg.role === "user" 
                ? "bg-violet-600 text-white rounded-tr-none border-violet-600" 
                : "bg-gray-50 text-gray-800 rounded-tl-none border-gray-200/60"
            }`}>
              {msg.text}
            </div>
          </div>
        ))}
      </div>

      {/* Chat Input Interface */}
      <form onSubmit={handleSendMessage} className="p-3.5 border-t bg-gray-50">
        <div className="relative flex items-center">
          <input
            type="text"
            value={inputMessage}
            onChange={(e) => setInputMessage(e.target.value)}
            placeholder="Ask AI to draw a chart..."
            className="w-full bg-white border border-gray-200 rounded-xl pl-3 pr-10 py-2.5 text-xs text-gray-800 placeholder-gray-400 focus:outline-none focus:border-violet-600 focus:ring-1 focus:ring-violet-600 transition shadow-sm"
          />
          <button 
            type="submit" 
            className="absolute right-1.5 p-1.5 text-violet-600 hover:bg-violet-50 rounded-lg transition"
          >
            <Send size={14} />
          </button>
        </div>
      </form>
    </div>
  );
}