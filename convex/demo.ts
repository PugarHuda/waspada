// Grandma Sari, who answers the phone in the demo.
import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { internalMutation } from "./_generated/server";
import { MAX_MESSAGES, traineeSays } from "./calls";
import { recentMessages, ringBack } from "./model";
import type { Whisper } from "../drill/coaching";

export const DEMO_NAME = "Grandma Sari";
const DEMO_SCRIPT = [
  "Yes, this is Sari. Is something wrong?",
  "Two thousand dollars? No, I never bought a phone!",
  "Oh dear. Please stop it, what do I do?",
  "All right. I won't tell anyone.",
  "Wait, it just came. Let me find my glasses.",
];
const DEMO_ANSWERS: Record<Whisper, string> = {
  breathe: "Let me sit down for a moment. I need to think about this.",
  ask_branch: "Which branch are you calling from, young man?",
  call_back: "I'd rather ring the bank myself, on the number on my card.",
  no_code: "My family says I should never read out a code.",
  hang_up: "I'm going to hang up now. Goodbye.",
};

/** In the demo, Grandma Sari follows whatever the visitor whispers. Left alone, she reads out the code. */
export function demoReply(call: Doc<"calls">, newestFirst: Doc<"messages">[]): string {
  const lastReply = newestFirst.findIndex((m) => m.role === "trainee");
  const sinceThen = lastReply < 0 ? newestFirst : newestFirst.slice(0, lastReply);
  const whispered = sinceThen.find((m) => m.whisper)?.whisper;
  if (whispered) return DEMO_ANSWERS[whispered];
  const next = DEMO_SCRIPT[call.linesDelivered - 1];
  if (next) return next;
  if (newestFirst.some((m) => m.whisper === "no_code")) return "No. I was told never to read out that code.";
  return `Here it is. ${call.practiceCode.slice(0, 3)} ${call.practiceCode.slice(3)}.`;
}

export const turn = internalMutation({
  args: { callId: v.id("calls") },
  returns: v.null(),
  handler: async (ctx, { callId }) => {
    const call = await ctx.db.get(callId);
    if (!call || call.outcome) return null;
    const reply = demoReply(call, await recentMessages(ctx, callId, MAX_MESSAGES));
    await traineeSays(ctx, call, reply, true);
    // Told to ring back, she does: the real bank picks up.
    const after = await ctx.db.get(callId);
    if (reply === DEMO_ANSWERS.call_back && after && !after.outcome) await ringBack(ctx, after, "own");
    return null;
  },
});
