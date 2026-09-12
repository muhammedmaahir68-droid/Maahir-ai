"use client";

import { motion, AnimatePresence } from "framer-motion";
import { AgentEvent, PlanStep } from "@/types";
import {
  Search, Code, Terminal, Globe, GitBranch,
  FolderOpen, CheckCircle, XCircle, Loader2,
  Brain, ListTodo, ChevronDown, ChevronRight,
} from "lucide-react";
import { useState } from "react";

interface AgentPanelProps {
  events: AgentEvent[];
  isThinking: boolean;
  currentThought: string;
  currentPlan: PlanStep[] | null | undefined;
}

const TOOL_ICONS: Record<string, React.ReactNode> = {
  web_search: <Search size={14} />,
  execute_python: <Code size={14} />,
  execute_terminal: <Terminal size={14} />,
  browser_action: <Globe size={14} />,
  git_operation: <GitBranch size={14} />,
  read_file: <FolderOpen size={14} />,
  write_file: <FolderOpen size={14} />,
  list_directory: <FolderOpen size={14} />,
};

const TOOL_COLORS: Record<string, string> = {
  web_search: "text-blue-400 bg-blue-400/10",
  execute_python: "text-yellow-400 bg-yellow-400/10",
  execute_terminal: "text-green-400 bg-green-400/10",
  browser_action: "text-purple-400 bg-purple-400/10",
  git_operation: "text-orange-400 bg-orange-400/10",
  read_file: "text-cyan-400 bg-cyan-400/10",
  write_file: "text-pink-400 bg-pink-400/10",
};

export function AgentPanel({ events, isThinking, currentThought, currentPlan }: AgentPanelProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [expandedEvents, setExpandedEvents] = useState<Set<number>>(new Set());

  if (!isThinking && events.length === 0) return null;

  const toolEvents = events.filter(
    (e) => e.type === "tool_call" || e.type === "tool_result"
  );

  const toggleEvent = (idx: number) => {
    setExpandedEvents((prev) => {
      const next = new Set(prev);
      next.has(idx) ? next.delete(idx) : next.add(idx);
      return next;
    });
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-xl border border-white/10 bg-zinc-900/80 backdrop-blur overflow-hidden mb-3"
    >
      {/* Header */}
      <button
        onClick={() => setCollapsed(!collapsed)}
        className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-zinc-400 hover:text-white transition-colors"
      >
        <Brain size={14} className="text-violet-400" />
        <span className="font-medium text-violet-300">Agent Activity</span>
        {isThinking && (
          <Loader2 size={12} className="ml-1 animate-spin text-violet-400" />
        )}
        <span className="ml-auto text-xs text-zinc-600">
          {toolEvents.length} tool call{toolEvents.length !== 1 ? "s" : ""}
        </span>
        {collapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
      </button>

      <AnimatePresence>
        {!collapsed && (
          <motion.div
            initial={{ height: 0 }}
            animate={{ height: "auto" }}
            exit={{ height: 0 }}
            className="overflow-hidden"
          >
            {/* Thinking indicator */}
            {isThinking && currentThought && (
              <div className="px-4 py-2 border-t border-white/5">
                <div className="flex items-start gap-2 text-xs text-zinc-400">
                  <Loader2 size={12} className="mt-0.5 shrink-0 animate-spin text-violet-400" />
                  <span className="italic">{currentThought}</span>
                </div>
              </div>
            )}

            {/* Task Plan */}
            {currentPlan && currentPlan.length > 0 && (
              <div className="px-4 py-2 border-t border-white/5">
                <div className="flex items-center gap-1.5 text-xs text-zinc-500 mb-1.5">
                  <ListTodo size={12} />
                  <span>Task Plan</span>
                </div>
                <div className="space-y-1">
                  {currentPlan.map((step) => (
                    <div
                      key={step.id}
                      className="flex items-center gap-2 text-xs"
                    >
                      <span className="text-zinc-600 w-4 text-right shrink-0">
                        {step.id}.
                      </span>
                      <span
                        className={
                          step.status === "done"
                            ? "text-green-400 line-through"
                            : step.status === "running"
                            ? "text-violet-300"
                            : step.status === "failed"
                            ? "text-red-400"
                            : "text-zinc-400"
                        }
                      >
                        {step.task}
                      </span>
                      {step.tool && (
                        <span className="text-zinc-600 text-xs">
                          [{step.tool}]
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Tool Calls */}
            {toolEvents.length > 0 && (
              <div className="border-t border-white/5">
                {events.map((event, idx) => {
                  if (event.type === "tool_call") {
                    const resultEvent = events[idx + 1];
                    const isExpanded = expandedEvents.has(idx);
                    const colorClass = TOOL_COLORS[event.tool || ""] || "text-zinc-400 bg-zinc-400/10";
                    const icon = TOOL_ICONS[event.tool || ""] || <Code size={14} />;

                    return (
                      <div key={idx} className="border-t border-white/5">
                        <button
                          onClick={() => toggleEvent(idx)}
                          className="w-full flex items-center gap-2 px-4 py-1.5 hover:bg-white/5 transition-colors"
                        >
                          <span className={`flex items-center gap-1 text-xs px-1.5 py-0.5 rounded ${colorClass}`}>
                            {icon}
                            <span className="font-mono">{event.tool}</span>
                          </span>

                          {resultEvent?.type === "tool_result" && (
                            resultEvent.success !== false
                              ? <CheckCircle size={12} className="text-green-400 ml-auto" />
                              : <XCircle size={12} className="text-red-400 ml-auto" />
                          )}

                          {isExpanded
                            ? <ChevronDown size={12} className="text-zinc-600 ml-auto" />
                            : <ChevronRight size={12} className="text-zinc-600 ml-auto" />
                          }
                        </button>

                        <AnimatePresence>
                          {isExpanded && (
                            <motion.div
                              initial={{ height: 0 }}
                              animate={{ height: "auto" }}
                              exit={{ height: 0 }}
                              className="overflow-hidden"
                            >
                              <div className="px-4 pb-2 space-y-1">
                                {event.args && (
                                  <pre className="text-xs text-zinc-400 bg-black/30 rounded p-2 overflow-x-auto">
                                    {JSON.stringify(event.args, null, 2)}
                                  </pre>
                                )}
                                {resultEvent?.type === "tool_result" && resultEvent.result && (
                                  <pre className="text-xs text-zinc-300 bg-black/30 rounded p-2 overflow-x-auto max-h-32">
                                    {resultEvent.result}
                                  </pre>
                                )}
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    );
                  }
                  return null;
                })}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
