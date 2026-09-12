"use client";

import { useEffect, useState } from "react";
import { Brain, Database, RefreshCw, Sparkles } from "lucide-react";

interface MemoryViewerProps {
  sessionId: string;
}

export function MemoryViewer({ sessionId }: MemoryViewerProps) {
  const [facts, setFacts] = useState<string[]>([]);
  const [profile, setProfile] = useState<Record<string, unknown>>({});
  const [loading, setLoading] = useState(false);

  const fetchMemory = async () => {
    setLoading(true);
    try {
      const res = await fetch(`http://localhost:8000/api/memory/${sessionId}`);
      if (res.ok) {
        const data = await res.json();
        setProfile(data.profile || {});
      }
      const factsRes = await fetch(
        `http://localhost:8000/api/memory/${sessionId}/facts`
      );
      if (factsRes.ok) {
        const factsData = await factsRes.json();
        setFacts(factsData.facts || []);
      }
    } catch (e) {
      console.warn("Memory fetch error", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMemory();
  }, [sessionId]);

  return (
    <div className="rounded-xl border border-white/10 bg-zinc-900/60 p-4 text-sm text-zinc-300 backdrop-blur">
      <div className="flex items-center justify-between mb-3 border-b border-white/5 pb-2">
        <div className="flex items-center gap-2 text-violet-400 font-medium">
          <Brain size={16} />
          <span>Long-Term Memory Graph</span>
        </div>
        <button
          onClick={fetchMemory}
          disabled={loading}
          className="text-xs text-zinc-500 hover:text-white flex items-center gap-1 transition-colors"
        >
          <RefreshCw size={12} className={loading ? "animate-spin" : ""} />
          Sync
        </button>
      </div>

      <div className="space-y-3">
        <div>
          <span className="text-xs text-zinc-500 uppercase tracking-wider font-semibold">
            Extracted User Facts & Preferences
          </span>
          {facts.length === 0 ? (
            <p className="text-xs text-zinc-600 mt-1 italic">
              No long-term facts stored yet. Say things like &quot;I prefer Python&quot; or &quot;I am building Career OS&quot; to populate.
            </p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {facts.map((fact, idx) => (
                <li key={idx} className="flex items-start gap-2 text-xs text-zinc-400">
                  <Sparkles size={12} className="mt-0.5 text-violet-400 shrink-0" />
                  <span>{fact}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {Object.keys(profile).length > 0 && (
          <div className="pt-2 border-t border-white/5">
            <span className="text-xs text-zinc-500 uppercase tracking-wider font-semibold">
              Profile Metadata
            </span>
            <pre className="mt-1 text-xs bg-black/40 p-2 rounded text-zinc-400 overflow-x-auto">
              {JSON.stringify(profile, null, 2)}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}
