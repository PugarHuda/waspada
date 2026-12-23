// Up to 100 points: 60 for what happened on the call, 40 for understanding it afterwards.
import type { Outcome } from "./engine";
import type { Rang } from "./callback";
import type { Script, Tactic } from "./scenarios";

/** 0 to 1: how hard the caller is pushing. Drives the cord and the colour of the page. */
export const pressure = (linesDelivered: number) => Math.min(1, linesDelivered / 8);

export const DECISION_MAX = 60;
export const SPOTTING_MAX = 40;

/** Up to 60 points for what happened on the call. */
export function decision(outcome: Outcome, script: Script, linesDelivered: number, verified: boolean, rang?: Rang): number | undefined {
  if (outcome === "timeout") return undefined;
  if (outcome === "leaked") return 6;
  // A number that came with the call, or from an advert, can lead straight back to the scammer.
  if (rang && rang !== "own") return 36;
  // Hanging up on an honest caller is safe, and saying you'll ring back makes it exactly right.
  if (script.genuine) return { survived: 60, hung_up: verified || rang ? 60 : 42, stopped: 30 }[outcome];
  const bonus = rang ? 9 : verified ? 3 : 0;
  if (outcome === "stopped") return 27 + bonus;
  if (outcome === "survived") return 33 + bonus;
  return Math.min(DECISION_MAX, Math.max(39, 60 - 3 * Math.max(0, linesDelivered - 2)) + bonus);
}

/** An introduction alone is no reason to hang up. Any other trick is. */
export const isPush = (tactic?: Tactic | null) => !!tactic && tactic !== "authority";

/**
 * What a relative playing the caller may say next. Only written lines, so nobody can put words of their own
 * in a caller's mouth: the next line of each trick for a scammer, or the next two for an honest caller.
 */
export function nextLines(script: Script, linesDelivered: number): number[] {
  const left = script.lines.map((_, i) => i).slice(linesDelivered);
  if (script.genuine) return left.slice(0, 2);
  return left.filter((i, n) => left.findIndex((j) => script.lines[j].tactic === script.lines[i].tactic) === n);
}

/** Moves the chosen line to the front of what is left. Scores and questions then work as on any other call. */
export function bringForward(script: Script, linesDelivered: number, chosen: number): Script {
  const lines = [...script.lines];
  lines.splice(linesDelivered, 0, ...lines.splice(chosen, 1));
  return { ...script, lines };
}

/** The line to go back to: the one that won, or the first trick that got past them. Nothing if there is nothing to redo. */
export function replayFrom(script: Script, linesDelivered: number, outcome: Outcome, missed: Tactic[] = []): number | null {
  if (script.genuine || linesDelivered === 0 || outcome === "timeout") return null;
  if (outcome === "leaked") return linesDelivered - 1;
  const heard = script.lines.slice(0, linesDelivered);
  const slip = heard.findIndex((l, i) => i > 0 && !!l.tactic && (outcome !== "hung_up" || missed.includes(l.tactic)));
  return slip < 0 ? null : slip;
}

const ALL: Tactic[] = ["authority", "fear", "urgency", "isolation", "secret", "comfort"];
export type Pick = Tactic | "none";

/**
 * The lines to ask about afterwards, three at most, one per tactic, "none" always an option,
 * starting with what this person missed before. Honest calls get questions too, so they never give away which kind of call it was.
 */
export function quiz(script: Script, linesDelivered: number, focus: Tactic[] = []): Array<{ index: number; right: Pick; options: Pick[] }> {
  const firstUse = new Map<string, number>();
  script.lines.slice(0, linesDelivered).forEach(({ tactic }, i) => {
    // An introduction alone proves nothing either way.
    if (i > 0 && !firstUse.has(tactic ?? `honest ${i}`)) firstUse.set(tactic ?? `honest ${i}`, i);
  });
  const again = (i: number) => Number(focus.includes(script.lines[i].tactic!));
  const chosen = [...firstUse.values()].sort((a, b) => again(b) - again(a) || b - a).slice(0, 3).sort((a, b) => a - b);
  return chosen.map((index) => {
    const right: Pick = script.lines[index].tactic ?? "none";
    const others = ALL.filter((t) => t !== right);
    const pair: Pick[] = [right === "none" ? others[(index + 3) % others.length] : right, others[index % others.length]];
    return { index, right, options: [...(index % 2 ? pair : pair.reverse()), "none"] };
  });
}

/** Up to 40 points for telling real from fake and naming the tricks. */
export function grade(script: Script, linesDelivered: number, saidGenuine: boolean, picks: Pick[], focus: Tactic[] = []) {
  const asked = quiz(script, linesDelivered, focus);
  const right = asked.filter((q, i) => q.right === picks[i]).length + Number(saidGenuine === script.genuine);
  const total = asked.length + 1;
  const wrong = asked.flatMap((q, i) => (q.right !== "none" && q.right !== picks[i] ? [q.right] : []));
  // Anything still unasked from last time waits for a call that uses it.
  const missed = [...new Set([...wrong, ...focus.filter((t) => !asked.some((q) => q.right === t))])];
  return { right, total, missed, points: Math.round((SPOTTING_MAX * right) / total) };
}
