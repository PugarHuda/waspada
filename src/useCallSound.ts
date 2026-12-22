import { useEffect, useRef, useState } from "react";
import type { Room } from "./shared";
import { hush, ring, speak } from "./voice";

const RECORDING_WAIT_MS = 3500;

/** Rings, then says each new line once. In the demo both people have a voice. */
export function useCallSound({ call, isDemo, voiceReady }: Room, on: boolean, blocked: () => void) {
  const handled = useRef<Set<string> | null>(null);
  const waiting = useRef(new Map<string, number>());
  const [, retry] = useState(0);
  const live = !!call && !call.outcome;
  const ringing = live && call.messages.length === 0;
  const mayTalk = live || (isDemo && !!call && call.outcome !== "stopped") || !!call?.rang;

  useEffect(() => { if (ringing && on) ring(); }, [ringing, on]);

  useEffect(() => {
    const lines = call?.messages.filter((m) => m.role !== "family") ?? [];
    // Joining part way: don't replay what was already said.
    handled.current ??= new Set((live ? lines.slice(0, -1) : lines).map((m) => m.id));
    if (!on || !mayTalk) hush();
    for (const line of lines) {
      if (handled.current.has(line.id)) continue;
      const voiced = line.role !== "trainee" || isDemo;
      // They have hung up, so the caller is cut off before the new person speaks.
      if (line.role === "desk" && !isDemo && !waiting.current.has(line.id)) hush();
      if (voiced && on && mayTalk && !line.audio && voiceReady) {
        // The recording is usually a second or two behind the words. After that, the browser reads it.
        const since = waiting.current.get(line.id) ?? Date.now();
        waiting.current.set(line.id, since);
        const left = since + RECORDING_WAIT_MS - Date.now();
        if (left > 0) {
          const timer = setTimeout(() => retry((n) => n + 1), left);
          return () => clearTimeout(timer);
        }
      }
      handled.current.add(line.id);
      if (!on || !mayTalk) continue;
      if (voiced) void speak({ text: line.text, url: line.audio }, blocked);
      // Answering a caller cuts them off, as it would on the phone.
      else hush();
    }
  });
  useEffect(() => hush, []);
}
