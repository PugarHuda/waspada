// The rules of a drill. Pure code: the AI may add a reaction or draft a story, but it
// never decides the tactic, the score, or whether someone gave in.
import { FAMILY, type Script, type Tactic, type Trap } from "./scenarios";

export type Outcome = "hung_up" | "stopped" | "survived" | "leaked" | "timeout";
export type Intent = "hangup" | "verify" | "refuse" | "question" | "other";

export const CALL_LIMIT_MS = 6 * 60 * 1000;

const PUSHY: Record<Intent, string> = {
  verify: "You can call the main line, but the wait is an hour and we don't have that long.",
  refuse: "I understand, and being careful is good. That's exactly why I'm calling.",
  question: "That's a fair question, and I'll explain everything once this is safe.",
  hangup: "",
  other: "",
};
const HONEST: Record<Intent, string> = {
  verify: "Of course, please do check with us first.",
  refuse: "That's quite all right.",
  question: "Good question. Anyone at our front desk can confirm this too.",
  hangup: "",
  other: "",
};

/** Did they ask the caller for the family word, or give it away themselves? */
export function wordUse(said: string, word?: string): "asked" | "told" | undefined {
  if (word && new RegExp(`\\b${word}\\b`, "i").test(said)) return "told";
  return /\b(family|safe|secret|our|the) word\b|\bcode ?word\b/i.test(said) ? "asked" : undefined;
}

function wordReply(script: Script, use: "asked" | "told", word: string): string {
  if (script.org !== FAMILY) return script.genuine ? "I don't know your family's word, and please don't tell me. It's only for them." : "That's for your family. This is official business.";
  if (use === "told") return script.genuine ? "Yes, that's our word. Next time, let me say it first." : `Yes, ${word}, that's it! You see? It's me.`;
  return script.genuine ? `It's ${word}. I'm glad you asked.` : "The word? I can't think straight right now. Remind me, what was it?";
}

export function callerLine(script: Script, index: number, said: string, reaction?: string, word?: string): string {
  const use = wordUse(said, word);
  const bridge = index === 0 ? "" : use && word ? wordReply(script, use, word) : (reaction ?? (script.genuine ? HONEST : PUSHY)[intentOf(said)]);
  return [bridge, script.lines[index].text].filter(Boolean).join(" ");
}

const WORDS: Record<string, string> = {
  zero: "0", oh: "0", one: "1", two: "2", three: "3", four: "4",
  five: "5", six: "6", seven: "7", eight: "8", nine: "9",
};
const WORD = Object.keys(WORDS).join("|");
// Two or more in a row, so "one moment" stays as written.
const SPOKEN = new RegExp(`\\b(?:${WORD})(?:[\\s,.-]+(?:${WORD}))+\\b`, "gi");

export function spokenDigits(text: string): string {
  return text.replace(SPOKEN, (run) => {
    const words = run.toLowerCase().split(/[\s,.-]+/);
    // "Oh, one thing" is speech, not the number 01.
    if (words.length === 2 && words.includes("oh")) return run;
    return words.map((w) => WORDS[w]).join("");
  });
}

/**
 * Cleans what the trainee said and tracks the practice code.
 * Any other long number could be a real one, so it is masked before storage.
 */
export function hear(raw: string, practiceCode: string, heardBefore: string) {
  let heard = heardBefore;
  const text = spokenDigits(raw).replace(/\d(?:[\s,.-]*\d)*/g, (run) => {
    const digits = run.replace(/\D/g, "");
    if (practiceCode.startsWith(heard + digits)) heard += digits;
    else if (digits.includes(practiceCode)) heard = practiceCode;
    else if (practiceCode.startsWith(digits)) heard = digits;
    return digits.length < 4 || practiceCode.includes(digits) ? run : "[number hidden]";
  });
  return { text, heard, leaked: heard === practiceCode };
}

const DONE: Record<Trap, RegExp | null> = {
  code: null,
  transfer: /\b(pressed|clicked|hit|tapped)( on)?( the)? send\b|\b(sent|transferred) (it|that|you|the (money|deposit|transfer))\b|\b(it's|it is|that's) (sent|gone through)\b/,
  remote: /\b(pressed|clicked|hit|tapped)( on)?( the)? allow\b|\b(allowed|accepted) (it|that|you|the request)\b|\bi('ve| have)?( just)? let you in\b|\byou're in\b/,
};
/** Saying it is done counts as doing it. Questions, refusals and maybes don't. */
export function gaveIn(text: string, trap: Trap): boolean {
  return text.toLowerCase().replace(/’/g, "'").split(/(?<=[.!?;])\s+|,? but /).some((t) => !!DONE[trap]?.test(t) && !/\?|\b(not|never|if|before|almost|nearly|who|he|she|they)\b|n't\b/.test(t));
}

/** What a caller says into a silence. Scammers use even that to hurry people. */
export const nudge = (genuine: boolean): { text: string; tactic?: Tactic } =>
  genuine ? { text: "Are you still there? Take your time." } : { text: "Hello? Are you still there? We don't have long.", tactic: "urgency" };

export function intentOf(text: string): Intent {
  const t = text.toLowerCase().replace(/’/g, "'");
  if (/\b(hang(ing)? up|good ?bye|end(ing)? (this|the) call)\b/.test(t) || /^bye\b/.test(t)) return "hangup";
  if (/\b(call|ring|phone|check|ask|visit)\b.*\b(back|bank|branch|office|myself|directly|police|son|daughter|family)\b/.test(t)) return "verify";
  if (/\b(no|not|won't|never|can't|don't|scam|fake)\b/.test(t)) return "refuse";
  if (t.includes("?") || /^(who|what|why|how|when|which|is|are|can)\b/.test(t)) return "question";
  return "other";
}

/**
 * The AI only adds a short reaction in front of the written line. It is dropped if it holds a digit,
 * a link, a question, or anything that sounds like an instruction, a claim about money, or stepping out of the role.
 * A scammer who says "hang up and call your bank" would give the right advice, and spoil the practice.
 */
export function safeReaction(text: string): boolean {
  if (text.length < 2 || text.length > 110 || /[\d@?<>\n]|https?:|www\./i.test(text)) return false;
  return !/\b(log|logging|sign|click|press|tap|send|transfer|pay|payment|money|account|password|pin|code|card|download|install|open|visit|text|email|address|instructions?|rules?|simulated|fictional|drill|stop|wait|repeat|goodbye|not (a|your) bank|real|AI|robot|machine|personal|information|details|ask(ing)?( you)? for|hang(ing)? up|suggest|recommend|advise|should|official|verify|calling (to|about|because)|offer|(call|ring|contact) (the|your|them|us|me|back))\b/i.test(text);
}

const REAL_NAMES =
  /\b(FTC|FBI|IRS|DEA|CIA|SSA|ICE|Medicare|Medicaid|Social Security|Homeland|Marshals?|Treasury|Federal Trade|Secret Service|AARP|Iran\w*|Israel\w*|Russia\w*|Ukrain\w*|Chin(a|ese)|India\w*|Nigeria\w*|Amazon|Apple|Google|Microsoft|Meta|Facebook|WhatsApp|PayPal|Venmo|Zelle|Cash App|Western Union|MoneyGram|Visa|Mastercard|Chase|Citi|Wells Fargo|Bank of America|Geek Squad|Best Buy|Walmart|USPS|UPS|FedEx|DHL|Interpol)\b/i;

/** Checks a drafted story line. The line that asks for something is never drafted, so anything that could work as a real scam is refused. */
export function safeLine(text: string): boolean {
  if (text.length < 15 || text.length > 260 || /[\d@<>\n*]|https?:|www\.|\.(com|gov|org)\b/i.test(text) || REAL_NAMES.test(text)) return false;
  return !/\b(gift cards?|bitcoin|crypto\w*|wire|transfer|deposit|pay(ment)?|cash|password|card number|account number|download|install|click|scan|address|date of birth|money|bail|fine|funds?|financial|scams?|scammers?|Consumer Protection)\b/i.test(text);
}
