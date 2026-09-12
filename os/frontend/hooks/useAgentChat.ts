"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { AgentEvent, Message } from "@/types";

const WS_URL = process.env.NEXT_PUBLIC_WS_URL || "ws://localhost:8000/ws";

export function useAgentChat(sessionId: string) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [events, setEvents] = useState<AgentEvent[]>([]);  // Live agent events
  const [isThinking, setIsThinking] = useState(false);
  const [currentThought, setCurrentThought] = useState("");
  const [currentPlan, setCurrentPlan] = useState<AgentEvent["steps"]>(null);
  const [streamingContent, setStreamingContent] = useState("");
  const [isConnected, setIsConnected] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const currentMsgRef = useRef<string>("");
  const currentEventsRef = useRef<AgentEvent[]>([]);

  // Connect WebSocket
  useEffect(() => {
    const ws = new WebSocket(`${WS_URL}/${sessionId}`);
    wsRef.current = ws;

    ws.onopen = () => {
      setIsConnected(true);
      console.log("🟢 Connected to Maahir AI OS");
    };

    ws.onclose = () => {
      setIsConnected(false);
      console.log("🔴 Disconnected");
    };

    ws.onmessage = (event) => {
      const data: AgentEvent = JSON.parse(event.data);
      handleAgentEvent(data);
    };

    return () => ws.close();
  }, [sessionId]);

  const handleAgentEvent = useCallback((event: AgentEvent) => {
    // Add to live event stream
    currentEventsRef.current = [...currentEventsRef.current, event];
    setEvents([...currentEventsRef.current]);

    switch (event.type) {
      case "thinking":
        setIsThinking(true);
        setCurrentThought(event.content || "");
        break;

      case "plan":
        setCurrentPlan(event.steps || []);
        break;

      case "tool_call":
        // Shown in AgentPanel
        break;

      case "tool_result":
        // Shown in AgentPanel
        break;

      case "token":
        // Stream token into current response
        currentMsgRef.current += event.content || "";
        setStreamingContent(currentMsgRef.current);
        break;

      case "done":
        // Final answer received — create message
        const finalContent = event.content || currentMsgRef.current;
        const newMsg: Message = {
          id: crypto.randomUUID(),
          role: "assistant",
          content: finalContent,
          timestamp: new Date(),
          events: [...currentEventsRef.current],
        };
        setMessages((prev) => [...prev, newMsg]);

        // Reset streaming state
        setIsThinking(false);
        setCurrentThought("");
        setCurrentPlan(null);
        setStreamingContent("");
        currentMsgRef.current = "";
        currentEventsRef.current = [];
        break;

      case "error":
        setIsThinking(false);
        setCurrentThought("");
        const errMsg: Message = {
          id: crypto.randomUUID(),
          role: "assistant",
          content: `⚠️ ${event.content}`,
          timestamp: new Date(),
          events: [...currentEventsRef.current],
        };
        setMessages((prev) => [...prev, errMsg]);
        currentEventsRef.current = [];
        break;
    }
  }, []);

  const sendMessage = useCallback(
    (text: string, conversationId?: string) => {
      if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
        console.error("WebSocket not connected");
        return;
      }

      // Add user message immediately
      const userMsg: Message = {
        id: crypto.randomUUID(),
        role: "user",
        content: text,
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, userMsg]);
      setEvents([]);
      currentEventsRef.current = [];

      // Send to agent
      wsRef.current.send(
        JSON.stringify({
          message: text,
          conversation_id: conversationId || sessionId,
        })
      );
    },
    [sessionId]
  );

  return {
    messages,
    events,
    isThinking,
    currentThought,
    currentPlan,
    streamingContent,
    isConnected,
    sendMessage,
  };
}
