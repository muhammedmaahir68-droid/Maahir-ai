"use client";

import { useState, useRef, useEffect } from "react";
import ReactMarkdown from "react-markdown";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { oneDark } from "react-syntax-highlighter/dist/esm/styles/prism";
import { motion, AnimatePresence } from "framer-motion";
import {
  Send, Mic, MicOff, Wifi, WifiOff, Zap,
  User, Bot, Sparkles, Copy, Check,
} from "lucide-react";
import { useAgentChat } from "@/hooks/useAgentChat";
import { AgentPanel } from "./AgentPanel";
import { Message } from "@/types";
import { clsx } from "clsx";

interface ChatInterfaceProps {
  sessionId: string;
}

export function ChatInterface({ sessionId }: ChatInterfaceProps) {
  const [input, setInput] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const {
    messages,
    events,
    isThinking,
    currentThought,
    currentPlan,
    streamingContent,
    isConnected,
    sendMessage,
  } = useAgentChat(sessionId);

  // Auto-scroll
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamingContent, events]);

  const handleSend = () => {
    if (!input.trim() || isThinking) return;
    sendMessage(input.trim());
    setInput("");
    setTimeout(() => inputRef.current?.focus(), 50);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const copyMessage = (id: string, content: string) => {
    navigator.clipboard.writeText(content);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="flex flex-col h-screen bg-zinc-950 text-white">
      {/* Header */}
      <header className="flex items-center justify-between px-6 py-4 border-b border-white/10">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center">
            <Sparkles size={16} />
          </div>
          <div>
            <h1 className="font-semibold text-sm">Maahir AI OS</h1>
            <p className="text-xs text-zinc-500">Agentic AI — Level 4</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className={clsx(
            "flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full",
            isConnected
              ? "text-green-400 bg-green-400/10"
              : "text-red-400 bg-red-400/10"
          )}>
            {isConnected ? <Wifi size={12} /> : <WifiOff size={12} />}
            {isConnected ? "Connected" : "Reconnecting..."}
          </div>
        </div>
      </header>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto px-4 py-6 space-y-6">
        {messages.length === 0 && (
          <WelcomeScreen onSuggestion={(text) => {
            setInput(text);
            setTimeout(() => inputRef.current?.focus(), 50);
          }} />
        )}

        <AnimatePresence>
          {messages.map((message) => (
            <motion.div
              key={message.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className={clsx(
                "flex gap-3",
                message.role === "user" ? "flex-row-reverse" : ""
              )}
            >
              {/* Avatar */}
              <div className={clsx(
                "w-8 h-8 rounded-full flex items-center justify-center shrink-0 mt-1",
                message.role === "user"
                  ? "bg-violet-600"
                  : "bg-zinc-800 border border-white/10"
              )}>
                {message.role === "user" ? <User size={14} /> : <Bot size={14} />}
              </div>

              {/* Bubble */}
              <div className={clsx(
                "max-w-[75%] group",
                message.role === "user" ? "items-end" : "items-start",
                "flex flex-col gap-1"
              )}>
                {/* Agent panel (collapsed after response) */}
                {message.role === "assistant" && message.events && message.events.length > 0 && (
                  <div className="w-full">
                    <AgentPanel
                      events={message.events}
                      isThinking={false}
                      currentThought=""
                      currentPlan={null}
                    />
                  </div>
                )}

                <div className={clsx(
                  "rounded-2xl px-4 py-3 text-sm relative",
                  message.role === "user"
                    ? "bg-violet-600 rounded-tr-sm"
                    : "bg-zinc-800 border border-white/10 rounded-tl-sm"
                )}>
                  {message.role === "assistant" ? (
                    <MarkdownMessage content={message.content} />
                  ) : (
                    <p className="whitespace-pre-wrap">{message.content}</p>
                  )}
                </div>

                {/* Copy button */}
                {message.role === "assistant" && (
                  <button
                    onClick={() => copyMessage(message.id, message.content)}
                    className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1 text-xs text-zinc-500 hover:text-white ml-1"
                  >
                    {copiedId === message.id ? <Check size={12} /> : <Copy size={12} />}
                    {copiedId === message.id ? "Copied!" : "Copy"}
                  </button>
                )}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>

        {/* Live agent activity (during processing) */}
        {isThinking && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex gap-3"
          >
            <div className="w-8 h-8 rounded-full bg-zinc-800 border border-white/10 flex items-center justify-center shrink-0 mt-1">
              <Bot size={14} />
            </div>
            <div className="max-w-[75%] flex flex-col gap-1 w-full">
              <AgentPanel
                events={events}
                isThinking={isThinking}
                currentThought={currentThought}
                currentPlan={currentPlan}
              />
              {streamingContent && (
                <div className="bg-zinc-800 border border-white/10 rounded-2xl rounded-tl-sm px-4 py-3 text-sm">
                  <MarkdownMessage content={streamingContent} />
                  <span className="inline-block w-1.5 h-4 bg-violet-400 animate-pulse ml-0.5 align-middle" />
                </div>
              )}
            </div>
          </motion.div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Input Area */}
      <div className="px-4 pb-6 pt-2 border-t border-white/5">
        <div className="flex gap-2 items-end bg-zinc-900 border border-white/10 rounded-2xl p-2 focus-within:border-violet-500/50 transition-colors">
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask me anything — I can search, code, browse, and plan..."
            rows={1}
            className="flex-1 resize-none bg-transparent text-sm text-white placeholder-zinc-500 focus:outline-none px-2 py-1.5 min-h-[36px] max-h-32 overflow-y-auto"
            style={{ height: "auto" }}
            onInput={(e) => {
              const target = e.target as HTMLTextAreaElement;
              target.style.height = "auto";
              target.style.height = Math.min(target.scrollHeight, 128) + "px";
            }}
          />
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={() => setIsRecording(!isRecording)}
              className={clsx(
                "p-2 rounded-xl transition-colors",
                isRecording
                  ? "text-red-400 bg-red-400/20"
                  : "text-zinc-500 hover:text-white hover:bg-white/10"
              )}
              title="Voice input (coming soon)"
            >
              {isRecording ? <MicOff size={16} /> : <Mic size={16} />}
            </button>
            <button
              onClick={handleSend}
              disabled={!input.trim() || isThinking || !isConnected}
              className={clsx(
                "p-2 rounded-xl transition-all",
                input.trim() && !isThinking && isConnected
                  ? "bg-violet-600 hover:bg-violet-500 text-white"
                  : "bg-zinc-800 text-zinc-600 cursor-not-allowed"
              )}
            >
              {isThinking ? (
                <Zap size={16} className="animate-pulse" />
              ) : (
                <Send size={16} />
              )}
            </button>
          </div>
        </div>
        <p className="text-center text-xs text-zinc-700 mt-2">
          Shift+Enter for new line · Maahir AI OS v3.0
        </p>
      </div>
    </div>
  );
}

// ── Markdown renderer with syntax highlighting ────────────────────────────────
function MarkdownMessage({ content }: { content: string }) {
  return (
    <ReactMarkdown
      className="prose prose-invert prose-sm max-w-none"
      components={{
        code({ node, inline, className, children, ...props }: any) {
          const match = /language-(\w+)/.exec(className || "");
          return !inline && match ? (
            <SyntaxHighlighter
              style={oneDark as any}
              language={match[1]}
              PreTag="div"
              className="rounded-lg text-xs !my-2"
              {...props}
            >
              {String(children).replace(/\n$/, "")}
            </SyntaxHighlighter>
          ) : (
            <code
              className="bg-black/30 rounded px-1 py-0.5 text-xs font-mono text-violet-300"
              {...props}
            >
              {children}
            </code>
          );
        },
      }}
    >
      {content}
    </ReactMarkdown>
  );
}

// ── Welcome screen with suggested prompts ─────────────────────────────────────
function WelcomeScreen({ onSuggestion }: { onSuggestion: (text: string) => void }) {
  const suggestions = [
    "Search the web for the latest AI news and summarize it",
    "Write and run a Python script that generates a Fibonacci sequence",
    "What do you remember about me?",
    "Build a simple HTML page with a counter button and show me the code",
  ];

  return (
    <div className="flex flex-col items-center justify-center h-full py-20 gap-8">
      <div className="text-center">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center mx-auto mb-4">
          <Sparkles size={28} />
        </div>
        <h2 className="text-2xl font-bold mb-2">Maahir AI OS</h2>
        <p className="text-zinc-500 text-sm max-w-md">
          Your personal agentic AI. I can search the web, write and run code,
          browse websites, use git, and remember things about you.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-lg w-full">
        {suggestions.map((s) => (
          <button
            key={s}
            onClick={() => onSuggestion(s)}
            className="text-left text-sm text-zinc-400 hover:text-white border border-white/10 hover:border-violet-500/50 rounded-xl px-4 py-3 transition-all hover:bg-violet-500/5"
          >
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}
