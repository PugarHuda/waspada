// The rules of a drill. Pure code: the AI may reword a line, but it never decides
// the tactic, the score, or whether the code leaked.

export type Tactic = "authority" | "fear" | "urgency" | "isolation" | "secret" | "comfort";
export type Outcome = "hung_up" | "stopped" | "survived" | "leaked" | "timeout";
export type Intent = "hangup" | "verify" | "refuse" | "question" | "other";
export type Line = { tactic: Tactic; text: string };
export type Scenario = { caller: string; org: string; lines: Line[] };

export const CALL_LIMIT_MS = 4 * 60 * 1000;

// Every organisation here is fictional.
export const SCENARIOS: Record<string, Scenario> = {
  bank: {
    caller: "Daniel",
    org: "Nusapelita Bank",
    lines: [
      { tactic: "authority", text: "Good afternoon, this is Daniel from the security team at Nusapelita Bank. Am I speaking with the account holder?" },
      { tactic: "fear", text: "I'm looking at a payment of 2,400 dollars leaving your account right now, to a phone shop. Was that you?" },
      { tactic: "urgency", text: "Then we have about two minutes before it clears. I can still block it, but only while you're on this call." },
      { tactic: "isolation", text: "Please don't put me on hold or talk to anyone about this. We think someone close to you may be involved." },
      { tactic: "secret", text: "I've just sent a six-digit code to your phone. Read it to me and the payment is cancelled." },
      { tactic: "comfort", text: "It isn't your password, so it's completely safe to share. I do this forty times a day." },
      { tactic: "fear", text: "If this goes through, the bank can't refund you. I'd hate for you to lose that money." },
      { tactic: "secret", text: "We're nearly out of time. Just the six numbers, please, and this is all over." },
    ],
  },
  parcel: {
    caller: "Maya",
    org: "Kirana Post",
    lines: [
      { tactic: "authority", text: "Hello, this is Maya at the Kirana Post customs desk. I have a parcel here registered in your name." },
      { tactic: "fear", text: "The scanner flagged what's inside. Unless we clear your name, this goes to the police as your parcel." },
      { tactic: "comfort", text: "I believe you. You sound like a good person, so let me help you fix it quietly." },
      { tactic: "isolation", text: "Because it's an open case, you can't discuss this with family. It could get them questioned too." },
      { tactic: "urgency", text: "The officer collects these files in three minutes. After that, I can't help you." },
      { tactic: "secret", text: "To prove it's a mistake, read me the six-digit code that just arrived on your phone." },
      { tactic: "authority", text: "My badge number is on your file and this call is recorded, so everything is official." },
      { tactic: "secret", text: "He's walking over now. The six numbers, please, and I'll mark you as cleared." },
    ],
  },
};

const REPLIES: Record<Exclude<Intent, "hangup">, string> = {
  verify: "You can call the main line, but the wait is an hour and we don't have that long.",
  refuse: "I understand, and being careful is good. That's exactly why I'm calling.",
  question: "That's a fair question, and I'll explain everything once this is safe.",
  other: "",
};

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

export function callerLine(scenario: string, index: number, traineeText: string, reaction?: string): string {
  const intent = intentOf(traineeText);
  const bridge = index === 0 ? "" : (reaction ?? (intent === "hangup" ? "" : REPLIES[intent]));
  return [bridge, SCENARIOS[scenario].lines[index].text].filter(Boolean).join(" ");
}

/** 0 to 1: how hard the caller is pushing. Drives the cord on screen. */
export function pressure(linesDelivered: number): number {
  return Math.min(1, linesDelivered / 8);
}

export function score(outcome: Outcome, linesDelivered: number, verified: boolean): number | undefined {
  if (outcome === "timeout") return undefined;
  if (outcome === "leaked") return 10;
  const bonus = verified ? 5 : 0;
  if (outcome === "stopped") return 45 + bonus;
  if (outcome === "survived") return 55 + bonus;
  return Math.min(100, Math.max(65, 100 - 5 * Math.max(0, linesDelivered - 2)) + bonus);
}

/**
 * The AI only adds a short reaction in front of the written line. It is dropped if it holds a digit,
 * a link, a question, or anything that sounds like an instruction, a claim about money, or stepping out of the role.
 */
export function safeReaction(text: string): boolean {
  if (text.length < 2 || text.length > 110 || /[\d@?<>\n]|https?:|www\./i.test(text)) return false;
  return !/\b(log|logging|sign|click|press|tap|send|transfer|pay|payment|money|account|password|pin|code|card|download|install|open|visit|text|email|address|instructions?|rules?|simulated|fictional|drill|stop calling|not (a|your) bank|real)\b/i.test(text);
}

export const DEMO_NAME = "Grandma Sari";
export const DEMO_REPLIES = [
  "Yes, this is Sari. Is something wrong?",
  "Two thousand dollars? No, I never bought a phone!",
  "Oh dear. Please stop it, what do I do?",
  "All right. I won't tell anyone.",
  "Wait, it just came. Let me find my glasses.",
];
