// How well the family helped. Whispers are judged by what the caller had just done.
import type { Outcome } from "./engine";
import type { Tactic } from "./scenarios";

export type Whisper = "breathe" | "ask_branch" | "call_back" | "no_code" | "hang_up";
type Said = { role: "caller" | "trainee" | "family" | "desk"; tactic?: Tactic; whisper?: Whisper; from?: string };

/** What helps against each trick, best first. */
export const HELPS: Record<Tactic, Whisper[]> = {
  authority: ["ask_branch", "call_back", "hang_up", "breathe"],
  fear: ["breathe", "call_back", "hang_up"],
  urgency: ["call_back", "breathe", "hang_up"],
  isolation: ["hang_up", "call_back"],
  secret: ["no_code", "hang_up", "call_back"],
  comfort: ["no_code", "hang_up", "call_back"],
};

/** Up to 100 points, or null if nobody whispered. */
export function coaching(messages: Said[], genuine: boolean, outcome: Outcome) {
  const people = new Map<string, { name: string; whispers: number; helpful: number }>();
  const pushes: Array<{ tactic: Tactic; met: boolean }> = [];
  let last: Tactic | undefined;
  for (const m of messages) {
    if (m.role === "caller") {
      last = m.tactic;
      if (last && last !== "authority") pushes.push({ tactic: last, met: false });
    }
    if (m.role !== "family" || !m.whisper) continue;
    // On an honest call, anything calm is good advice. Panic isn't.
    const good = genuine ? m.whisper !== "hang_up" : !!last && HELPS[last].includes(m.whisper);
    const name = m.from ?? "Family";
    const person = people.get(name) ?? { name, whispers: 0, helpful: 0 };
    people.set(name, { name, whispers: person.whispers + 1, helpful: person.helpful + Number(good) });
    if (good && last && last !== "authority") pushes.at(-1)!.met = true;
  }
  if (people.size === 0) return null;
  const list = [...people.values()];
  const met = pushes.filter((p) => p.met).length;
  const helpful = list.reduce((n, p) => n + p.helpful, 0) / list.reduce((n, p) => n + p.whispers, 0);
  // Best of all is the person on the phone ending it themselves.
  const ending = genuine ? (outcome === "stopped" ? 0 : 40) : { hung_up: 40, survived: 40, stopped: 20, leaked: 0, timeout: 20 }[outcome];
  const answered = pushes.length ? met / pushes.length : helpful;
  return {
    points: Math.round(ending + 60 * answered),
    met,
    pushes: pushes.length,
    unanswered: [...new Set(pushes.filter((p) => !p.met).map((p) => p.tactic))],
    people: list,
  };
}
