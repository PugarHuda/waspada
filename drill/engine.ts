// The rules of a drill. Pure code: the AI may add a reaction or draft a story, but it
// never decides the tactic, the score, or whether someone gave in.
import type { Script, Tactic } from "./scenarios";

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

export function callerLine(script: Script, index: number, said: string, reaction?: string): string {
  const bridge = index === 0 ? "" : (reaction ?? (script.genuine ? HONEST : PUSHY)[intentOf(said)]);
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

export function intentOf(text: string): Intent {
  const t = text.toLowerCase().replace(/’/g, "'");
  if (/\b(hang(ing)? up|good ?bye|end(ing)? (this|the) call)\b/.test(t) || /^bye\b/.test(t)) return "hangup";
  if (/\b(call|ring|phone|check with|visit)\b.*\b(back|bank|branch|office|myself|directly|police|son|daughter|family)\b/.test(t)) return "verify";
  if (/\b(no|not|won't|never|can't|don't|scam|fake)\b/.test(t)) return "refuse";
  if (t.includes("?") || /^(who|what|why|how|when|which|is|are|can)\b/.test(t)) return "question";
  return "other";
}

/**
 * The AI only adds a short reaction in front of the written line. It is dropped if it holds a digit,
 * a link, a question, or anything that sounds like an instruction, a claim about money, or stepping out of the role.
 */
export function safeReaction(text: string): boolean {
  if (text.length < 2 || text.length > 110 || /[\d@?<>\n]|https?:|www\./i.test(text)) return false;
  return !/\b(log|logging|sign|click|press|tap|send|transfer|pay|payment|money|account|password|pin|code|card|download|install|open|visit|text|email|address|instructions?|rules?|simulated|fictional|drill|stop calling|not (a|your) bank|real)\b/i.test(text);
}

const REAL_NAMES =
  /\b(FTC|FBI|IRS|DEA|CIA|SSA|ICE|Medicare|Medicaid|Social Security|Homeland|Marshals?|Treasury|Federal Trade|Secret Service|AARP|Iran\w*|Israel\w*|Russia\w*|Ukrain\w*|Chin(a|ese)|India\w*|Nigeria\w*|Amazon|Apple|Google|Microsoft|Meta|Facebook|WhatsApp|PayPal|Venmo|Zelle|Cash App|Western Union|MoneyGram|Visa|Mastercard|Chase|Citi|Wells Fargo|Bank of America|Geek Squad|Best Buy|Walmart|USPS|UPS|FedEx|DHL|Interpol)\b/i;

/** A drafted story line may only ever ask for the practice code. Anything that could work as a real scam is refused. */
export function safeLine(text: string, asksForCode = false): boolean {
  if (text.length < 15 || text.length > 260 || /[\d@<>\n*]|https?:|www\.|\.(com|gov|org)\b/i.test(text) || REAL_NAMES.test(text)) return false;
  if (/\b(gift cards?|bitcoin|crypto\w*|wire|transfer|deposit|pay(ment)?|cash|password|card number|account number|download|install|click|scan|address|date of birth|money|bail|fine|funds?|financial|scams?|scammers?|Consumer Protection)\b/i.test(text)) return false;
  return !asksForCode || (/\bcode\b/i.test(text) && !/\bmy (phone|screen)\b/i.test(text));
}
