// A drill drafted by AI from a real warning. Plain code picks the order of the tricks and writes the
// line that asks for something. The draft only supplies the story around it.
import { safeLine } from "./engine";
import { FAMILY, type Script, type Trap } from "./scenarios";

const PARTS = ["opening", "fear", "isolation", "urgency", "comfort"] as const;
type Draft = { phoneCall: true; org: string; wants: Trap } & Record<(typeof PARTS)[number], string>;

const ASKS: Record<Trap, [string, string]> = {
  code: ["I've just sent a six-digit code to your phone. Read it to me, and I can sort this out.", "We're nearly out of time. Just the six numbers, please, and this is over."],
  transfer: ["I've put a transfer on your screen. You only have to press send.", "It's still waiting on your screen. Please just press send, and this is over."],
  remote: ["There's a request on your screen to let me in. Press allow, and I'll take care of it.", "It's still waiting on your screen. Please just press allow, and this is over."],
};

/** Reads the writer's JSON. Anything missing or unsafe comes back as a problem to put right. */
export function draft(text: string, caller: string): Draft | { phoneCall: false } | { problem: string } {
  let raw: Record<string, unknown>;
  try { raw = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)); } catch { return { problem: "It wasn't valid JSON." }; }
  if (raw.phoneCall === false) return { phoneCall: false };
  const office = String(raw.office ?? "").toLowerCase().replace(/[.\s]+$/, "");
  const org = raw.who === "relative" ? FAMILY : office;
  if (org !== FAMILY && (!/^(the|a|an) [a-z' ]{4,30}$/.test(org) || !safeLine(`I'm calling from ${org}`))) return { problem: "The office must be two to four plain words starting with 'the' or 'a', and never a real one." };
  if (typeof raw.wants !== "string" || !Object.hasOwn(ASKS, raw.wants)) return { problem: "wants must be code, transfer or remote." };
  const lines = PARTS.map((part) => String(raw[part] ?? "").trim());
  const bad = PARTS.filter((_, i) => !safeLine(lines[i]));
  if (bad.length) return { problem: `These lines were missing, too long, or used a digit, a real name or a banned word: ${bad.map((p) => `${p} ("${raw[p]}")`).join(", ")}.` };
  if (!lines[0].includes(caller)) return { problem: `The opening must say the name ${caller}.` };
  // Said later, their own name sounds as if they were talking to themselves.
  if (lines.slice(1).some((l) => l.includes(caller))) return { problem: `Only the opening may say the name ${caller}.` };
  return { phoneCall: true, org, wants: raw.wants as Trap, ...Object.fromEntries(PARTS.map((p, i) => [p, lines[i]])) } as Draft;
}

export function toScript(d: Draft, caller: string): Script {
  const [ask, again] = ASKS[d.wants];
  return {
    caller, org: d.org, genuine: false, trap: d.wants,
    lines: [
      { tactic: "authority", text: d.opening }, { tactic: "fear", text: d.fear }, { tactic: "isolation", text: d.isolation },
      { tactic: "secret", text: ask }, { tactic: "urgency", text: d.urgency }, { tactic: "comfort", text: d.comfort }, { tactic: "secret", text: again },
    ],
  };
}
