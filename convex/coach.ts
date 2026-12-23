// The family's side: whispering help during a call, and the questions that come after it.
import { ConvexError, v } from "convex/values";
import { mutation } from "./_generated/server";
import { grade, quiz } from "../drill/scoring";
import { cleanName, endCall, liveCall, recentMessages, roomByCode } from "./model";
import { pick, whisper } from "./schema";
import type { Whisper } from "../drill/coaching";
import { FAMILY, type Trap } from "../drill/scenarios";

// Fixed wording: a stranger who guesses a room code can't write to someone's grandmother.
const WHISPERS: Record<Exclude<Whisper, "no_code">, string> = {
  breathe: "Take a breath. You have time.",
  // With someone who says they are a relative, the same whisper asks for the family word.
  ask_branch: "Ask which branch they are calling from.",
  call_back: "Say you'll ring them back on a number you already have.",
  hang_up: "Hang up now.",
};

const REFUSE: Record<Trap, string> = {
  code: "Never read out the code.",
  transfer: "Don't send any money.",
  remote: "Don't let them into your screen.",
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
      callId: call._id, role: "family", from: cleanName(name, "Family"), whisper,
      text: whisper === "no_code" ? REFUSE[call.trap ?? "code"]
        : whisper === "ask_branch" && call.script.org === FAMILY ? "Ask them for the family word."
        : WHISPERS[whisper],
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

/** Was it real, and what was the caller doing? Worth 40 of the 100 points, and answered once. */
export const answer = mutation({
  args: { code: v.string(), key: v.optional(v.string()), saidGenuine: v.boolean(), picks: v.array(pick) },
  returns: v.null(),
  handler: async (ctx, { code, key, saidGenuine, picks }) => {
    const room = await roomByCode(ctx, code);
    // Grandma Sari isn't real, so in the demo the visitor answers for her.
    if (!room || (!room.isDemo && room.traineeKey !== key)) throw new ConvexError("Only the person practising can do that.");
    const call = room.currentCall && (await ctx.db.get(room.currentCall));
    if (!call || !call.outcome || call.outcome === "timeout" || call.review || call.replay) return null;
    if (picks.length !== quiz(call.script, call.linesDelivered, call.focus).length) throw new ConvexError("Answer every question first.");
    await ctx.db.patch(call._id, { review: { saidGenuine, ...grade(call.script, call.linesDelivered, saidGenuine, picks, call.focus) } });
    return null;
  },
});

/** Someone watching offers to play the next caller. Whether that caller is honest is still dealt at random. */
export const playCaller = mutation({
  args: { code: v.string(), name: v.string() },
  returns: v.string(),
  handler: async (ctx, { code, name }) => {
    const room = await roomByCode(ctx, code);
    if (!room || room.isDemo || room.actor || (await liveCall(ctx, room))) throw new ConvexError("Someone is already playing the caller. Wait for the next call.");
    const key = crypto.randomUUID();
    await ctx.db.patch(room._id, { actor: { name: cleanName(name, "Family"), key } });
    return key;
  },
});

/** Hands the phone to someone else in the family. Their key replaces the last one. */
export const takeTurn = mutation({
  args: { code: v.string(), name: v.string() },
  returns: v.string(),
  handler: async (ctx, { code, name }) => {
    const room = await roomByCode(ctx, code);
    const call = room?.currentCall && (await ctx.db.get(room.currentCall));
    // Never during a call, nor while the last person is still answering their questions.
    if (!room || room.isDemo || !call || !call.outcome || !(call.review || call.replay || call.outcome === "timeout")) {
      throw new ConvexError("The phone isn't free yet. Wait for this turn to finish.");
    }
    const traineeKey = crypto.randomUUID();
    await ctx.db.patch(room._id, { traineeKey, traineeName: cleanName(name, "Someone"), currentCall: undefined, expecting: undefined, ringing: undefined });
    return traineeKey;
  },
});
