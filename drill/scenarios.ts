import { HONEST } from "./honest";
import { SCAMS } from "./scams";

export type Tactic = "authority" | "fear" | "urgency" | "isolation" | "secret" | "comfort";
/** What the caller is after. Each one has its own way of losing. */
export type Trap = "code" | "transfer" | "remote";
/** The org of a caller who says they are a relative. They can be asked for the family word. */
export const FAMILY = "your family";
/** A line with no tactic is honest: only genuine callers have those. */
export type Line = { tactic?: Tactic; text: string };
export type Script = {
  caller: string;
  org: string;
  genuine: boolean;
  trap?: Trap;
  lines: Line[];
  /** The real warning a story was written from. */
  source?: { title: string; url: string };
};

// Every organisation is fictional, and scammers and honest callers share them.
export const SCRIPTS: Record<string, Script> = { ...SCAMS, ...HONEST };

export const NAMES = ["Daniel", "Maya", "Rina", "Arif", "Victor", "Helen", "Marcus", "Diane"];

/** Gives a script another caller, so nobody learns that one name is always honest. */
export const recast = (script: Script, name: string): Script => ({
  ...script,
  caller: name,
  lines: script.lines.map((l) => ({ ...l, text: l.text.replaceAll(script.caller, name) })),
});

/** Pretend words, one per room, so nobody types their real one. */
export const WORDS = ["lantern", "papaya", "teapot", "marigold", "tambourine", "pancake"];

/** The same story keeps the same id whoever is calling, and in whatever order they said it. */
export const storyId = (s: Script) => s.lines.map((l) => l.text.replaceAll(s.caller, "")).sort().join("|");
