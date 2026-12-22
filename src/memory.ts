// What this person missed last time. Drills are deleted after a day, so it stays in their own browser.
import type { Tactic } from "../drill/scenarios";

export type Last = { score: number; missed: Tactic[]; at: number };
const slot = (name: string) => `waspada:last:${name.trim().toLowerCase()}`;

export function recall(name: string): Last | null {
  try { return JSON.parse(localStorage.getItem(slot(name)) ?? "null") as Last | null; } catch { return null; }
}
export function remember(name: string, last: Last) {
  // Private windows can refuse. Practice still works, it just starts fresh.
  try { localStorage.setItem(slot(name), JSON.stringify(last)); } catch { /* nothing to do */ }
}
export const forget = (name: string) => localStorage.removeItem(slot(name));
