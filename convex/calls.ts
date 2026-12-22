// One call, turn by turn. The scheduler plays the caller, so the drill keeps its pace
// even if every browser watching it is closed.
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { internalMutation, mutation, type MutationCtx } from "./_generated/server";
import { DEMO_NAME } from "./demo";
import { callerLine, hear, intentOf } from "../drill/engine";
import { limits } from "./limits";
import { endCall, liveCall, recentMessages, requireTrainee, startCall } from "./model";
import { voiceLine } from "./speech";

export const MAX_MESSAGES = 70;

export async function traineeSays(ctx: MutationCtx, call: Doc<"calls">, raw: string, scripted: boolean) {
  const { text, heard, leaked } = hear(raw.trim().slice(0, 400), call.practiceCode, call.heard);
  if (!text || (await recentMessages(ctx, call._id, MAX_MESSAGES)).length >= MAX_MESSAGES) return;
  const messageId = await ctx.db.insert("messages", { callId: call._id, role: "trainee", text });
  // Only Grandma Sari needs a voice. Real people have their own.
  const talking = scripted ? await voiceLine(ctx, messageId, call.roomId, DEMO_NAME, text) : 0;

  const intent = intentOf(text);
  const now = { ...call, heard, verified: call.verified || intent === "verify" };
  await ctx.db.patch(call._id, { heard, verified: now.verified });
  if (leaked) return endCall(ctx, now, "leaked");
  if (intent === "hangup") return endCall(ctx, now, "hung_up");
  // The caller is already answering, so this was heard but gets no extra reply.
  if (call.callerBusy) return;

  const index = call.linesDelivered;
  if (index >= call.script.lines.length) return endCall(ctx, now, "survived");
  await ctx.db.patch(call._id, { callerBusy: true });
  const useAi =
    !scripted && !call.script.genuine && index > 0 && !!process.env.ASSEMBLYAI_API_KEY &&
    (await limits.limit(ctx, "aiLinePerRoom", { key: call.roomId })).ok &&
    (await limits.limit(ctx, "aiLine")).ok;
  if (useAi) await ctx.scheduler.runAfter(0, internal.caller.speak, { callId: call._id, index });
  // With AI on, this is only the backstop: deliver ignores a second line.
  await ctx.scheduler.runAfter(useAi ? 5000 : talking + 1100, internal.calls.deliver, { callId: call._id, index });
}

const asTrainee = { code: v.string(), key: v.string() };

export const start = mutation({
  args: asTrainee,
  returns: v.null(),
  handler: async (ctx, { code, key }) => {
    const room = await requireTrainee(ctx, code, key);
    if (!(await liveCall(ctx, room))) await startCall(ctx, room);
    return null;
  },
});

export const say = mutation({
  args: { ...asTrainee, text: v.string() },
  returns: v.null(),
  handler: async (ctx, { code, key, text }) => {
    const call = await liveCall(ctx, await requireTrainee(ctx, code, key));
    if (call) await traineeSays(ctx, call, text, false);
    return null;
  },
});

export const hangUp = mutation({
  args: asTrainee,
  returns: v.null(),
  handler: async (ctx, { code, key }) => {
    const call = await liveCall(ctx, await requireTrainee(ctx, code, key));
    if (call) await endCall(ctx, call, "hung_up");
    return null;
  },
});

/** The other way to lose: pressing send, or letting the caller in. */
export const giveIn = mutation({
  args: asTrainee,
  returns: v.null(),
  handler: async (ctx, { code, key }) => {
    const call = await liveCall(ctx, await requireTrainee(ctx, code, key));
    if (!call || !call.trap || call.trap === "code") return null;
    const text = call.trap === "transfer" ? "I've pressed send." : "I've pressed allow.";
    await ctx.db.insert("messages", { callId: call._id, role: "trainee", text });
    await endCall(ctx, call, "leaked");
    return null;
  },
});

export const deliver = internalMutation({
  args: { callId: v.id("calls"), index: v.number(), reaction: v.optional(v.string()) },
  returns: v.null(),
  handler: async (ctx, { callId, index, reaction }) => {
    const call = await ctx.db.get(callId);
    if (!call || call.outcome || call.linesDelivered !== index) return null;
    const said = (await recentMessages(ctx, callId, 20)).find((m) => m.role === "trainee")?.text ?? "";
    const text = callerLine(call.script, index, said, reaction);
    const messageId = await ctx.db.insert("messages", {
      callId,
      role: "caller",
      text,
      tactic: call.script.lines[index].tactic,
    });
    await ctx.db.patch(callId, { linesDelivered: index + 1, callerBusy: false });
    const talking = await voiceLine(ctx, messageId, call.roomId, call.script.caller, text);
    // Grandma Sari waits for the caller to finish, then thinks for a moment.
    if ((await ctx.db.get(call.roomId))?.isDemo) await ctx.scheduler.runAfter(talking + 1500, internal.demo.turn, { callId });
    return null;
  },
});

export const expire = internalMutation({
  args: { callId: v.id("calls") },
  returns: v.null(),
  handler: async (ctx, { callId }) => {
    const call = await ctx.db.get(callId);
    if (call && !call.outcome) await endCall(ctx, call, "timeout");
    return null;
  },
});
