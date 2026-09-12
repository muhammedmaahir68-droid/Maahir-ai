// Agent event types from the backend WebSocket
export type AgentEventType =
  | "thinking"
  | "tool_call"
  | "tool_result"
  | "token"
  | "done"
  | "error"
  | "plan";

export interface AgentEvent {
  type: AgentEventType;
  content?: string;
  tool?: string;
  args?: Record<string, unknown>;
  result?: string;
  success?: boolean;
  steps?: PlanStep[];
  conversation_id?: string;
}

export interface PlanStep {
  id: number;
  task: string;
  tool?: string;
  depends_on: number[];
  status: "pending" | "running" | "done" | "failed";
}

export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: Date;
  events?: AgentEvent[];  // All agent events that produced this message
}

export interface Conversation {
  id: string;
  title: string;
  messages: Message[];
  createdAt: Date;
}
