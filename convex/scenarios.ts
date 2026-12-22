export type Tactic = "authority" | "fear" | "urgency" | "isolation" | "secret" | "comfort";
/** A line with no tactic is honest: only genuine callers have those. */
export type Line = { tactic?: Tactic; text: string };
export type Script = {
  caller: string;
  org: string;
  genuine: boolean;
  lines: Line[];
  /** The real warning a story was written from. */
  source?: { title: string; url: string };
};

// Every organisation here is fictional.
export const SCRIPTS: Record<string, Script> = {
  bank: {
    caller: "Daniel",
    org: "Nusapelita Bank",
    genuine: false,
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
    genuine: false,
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
  // Genuine callers. Without them, people only learn to hang up on everyone.
  clinic: {
    caller: "Rina",
    org: "Melati Clinic",
    genuine: true,
    lines: [
      { text: "Hello, this is Rina from Melati Clinic. Is now a good time for a quick reminder?" },
      { text: "You have a check-up on Thursday morning. There's nothing to pay and nothing to confirm on this call." },
      { text: "If you'd like to be sure it's us, please ring the number printed on your appointment card. I don't mind at all." },
      { text: "That's everything. I won't ask you for any details. Have a lovely day." },
    ],
  },
  branch: {
    caller: "Arif",
    org: "Nusapelita Bank",
    genuine: true,
    lines: [
      { text: "Good morning, this is Arif from Nusapelita Bank. Your new card has arrived at your usual branch." },
      { text: "There's no rush. We'll keep it for you until the end of next month." },
      { text: "Please don't tell me any codes or passwords. We never ask for them, on any call." },
      { text: "Do talk it over with your family, or ring the number on your old card to check. Thank you, goodbye." },
    ],
  },
};
