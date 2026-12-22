// The family's side: whispering help during a call, and the questions that come after it.
import { ConvexError, v, type Infer } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { mutation } from "./_generated/server";
import { grade, quiz } from "./scoring";
import { cleanName, endCall, liveCall, recentMessages, roomByCode } from "./model";
import { pick, whisper } from "./schema";

type Whisper = Infer<typeof whisper>;

// Fixed wording: a stranger who guesses a room code can't write to someone's grandmother.
export const WHISPERS: Record<Whisper, string> = {
  breathe: "Take a breath. You have time.",
  ask_branch: "Ask which branch they are calling from.",
  call_back: "Say you'll ring them back on a number you already have.",
  no_code: "Never read out the code.",
  hang_up: "Hang up now.",
};

/** Sends a private hint to the person on the phone. The caller never hears it. */
export const send = mutation({
  args: { code: v.string(), name: v.string(), whisper },
  returns: v.null(),
  handler: async (ctx, { code, name, whisper }) => {
    const room = await roomByCode(ctx, code);
    const call = room && (await liveCall(ctx, room));
    if (!call) return null;
    const recent = await recentMessages(ctx, call._id, 70);
    if (recent[0]?.whisper === whisper) return null;
    if (recent.filter((m) => m.role === "family").length >= 12) throw new ConvexError("That's enough whispers for one call.");
    await ctx.db.insert("messages", {
      callId: call._id, role: "family", from: cleanName(name, "Family"), whisper, text: WHISPERS[whisper],
    });
    return null;
  },
});

/** Anyone holding the room link is family, and any of them may stop the call. */
export const stop = mutation({
  args: { code: v.string(), name: v.string() },
  returns: v.null(),
  handler: async (ctx, { code, name }) => {
    const room = await roomByCode(ctx, code);
    const call = room && (await liveCall(ctx, room));
    if (call) await endCall(ctx, call, "stopped", cleanName(name, "Family"));
    return null;
  },
});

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

/** Was it real, and what was the caller doing? Worth 40 of the 100 points, and answered once. */
export const answer = mutation({
  args: { code: v.string(), key: v.optional(v.string()), saidGenuine: v.boolean(), picks: v.array(pick) },
  returns: v.null(),
  handler: async (ctx, { code, key, saidGenuine, picks }) => {
    const room = await roomByCode(ctx, code);
    // Grandma Sari isn't real, so in the demo the visitor answers for her.
    if (!room || (!room.isDemo && room.traineeKey !== key)) throw new ConvexError("Only the person practising can do that.");
    const call = room.currentCall && (await ctx.db.get(room.currentCall));
    if (!call || !call.outcome || call.outcome === "timeout" || call.review) return null;
    if (picks.length !== quiz(call.script, call.linesDelivered).length) throw new ConvexError("Answer every question first.");
    await ctx.db.patch(call._id, { review: { saidGenuine, ...grade(call.script, call.linesDelivered, saidGenuine, picks) } });
    return null;
  },
});
