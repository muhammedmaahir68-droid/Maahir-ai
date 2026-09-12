"use client";

import { useMemo } from "react";
import { ChatInterface } from "@/components/ChatInterface";

export default function Home() {
  // Use a stable session ID per browser session
  const sessionId = useMemo(() => {
    if (typeof window === "undefined") return "default-session";
    let sid = localStorage.getItem("maahir_session_id");
    if (!sid) {
      sid = crypto.randomUUID();
      localStorage.setItem("maahir_session_id", sid);
    }
    return sid;
  }, []);

  return (
    <main className="min-h-screen bg-zinc-950">
      <ChatInterface sessionId={sessionId} />
    </main>
  );
}
