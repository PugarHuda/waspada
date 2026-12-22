// Ringing back. The surest way to check a caller is a number you already had, so the drill lets people do it.
import { FAMILY, type Script } from "./scenarios";

/** Which number they rang: one they already had, the one that rang them, or the first one they came across. */
export type Rang = "own" | "incoming" | "search";

export const numbers = (org: string): Record<Rang, string> =>
  org === FAMILY
    ? { own: "A family number already in your phone", incoming: "The number that just rang you", search: "A new number that texted “it’s me”" }
    : { own: "The number on your card or an old bill", incoming: "The number that just rang you", search: "The first number in a web search" };

/** Who picks up, in whose voice, and what they say. Only the first kind of number tells the truth every time. */
export function pickUp({ caller, org, genuine }: Script, to: Rang): { speaker: string; text: string } {
  const other = caller === "Helen" ? "Daniel" : "Helen";
  if (to === "search") return { speaker: other, text: "Support line, hello. Before I look into anything, I'll need you to let me into your screen." };
  if (org === FAMILY) {
    if (to === "incoming") return { speaker: caller, text: genuine ? `Hello, it's ${caller} again. Did we get cut off? Everything's fine.` : `Yes, it's me, ${caller}. We were cut off. Please, will you help me?` };
    return { speaker: other, text: genuine ? `Yes, that really was ${caller}, on another phone. All is well here.` : `${caller}? They're right here with me, and nothing has happened. Whoever rang you, it wasn't them.` };
  }
  if (to === "incoming") return { speaker: other, text: genuine ? `Hello, this is ${org}. Yes, ${caller} rang you just now.` : `Yes, this is ${org}, and ${caller} works with me. Let me put you back through, so we can finish this.` };
  return { speaker: other, text: genuine ? `Hello, this is ${org}. Yes, ${caller} rang you just now, and it's all true. Thank you for checking.` : `Hello, this is ${org}. I've looked, and nobody here has rung you today. You were right to hang up.` };
}
