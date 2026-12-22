// One call, turn by turn. The scheduler plays the caller, so the drill keeps its pace
// even if every browser watching it is closed.
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { internalMutation, internalQuery, mutation, type MutationCtx } from "./_generated/server";
import { demoReply } from "./coach";
import { callerLine, hear, intentOf } from "./engine";
import { endCall, limits, liveCall, recentMessages, requireTrainee, startCall } from "./model";

export const MAX_MESSAGES = 70;

async function traineeSays(ctx: MutationCtx, call: Doc<"calls">, raw: string, scripted: boolean) {
  const { text, heard, leaked } = hear(raw.trim().slice(0, 400), call.practiceCode, call.heard);
  if (!text || (await recentMessages(ctx, call._id, MAX_MESSAGES)).length >= MAX_MESSAGES) return;
  await ctx.db.insert("messages", { callId: call._id, role: "trainee", text });

  const intent = intentOf(text);
  const now = { ...call, heard, verified: call.verified || intent === "verify" };
  await ctx.db.patch(call._id, { heard, verified: now.verified });
  if (leaked) return endCall(ctx, now, "leaked");
  if (intent === "hangup") return endCall(ctx, now, "hung_up");
  // The caller is already answering. This was heard and checked, but gets no extra reply.
  if (call.callerBusy) return;

  const index = call.linesDelivered;
  if (index >= call.script.lines.length) return endCall(ctx, now, "survived");
  await ctx.db.patch(call._id, { callerBusy: true });
  const useAi =
    !scripted && !call.script.genuine && index > 0 && !!process.env.ASSEMBLYAI_API_KEY &&
    (await limits.limit(ctx, "aiLinePerRoom", { key: call.roomId })).ok &&
    (await limits.limit(ctx, "aiLine")).ok;
  if (useAi) await ctx.scheduler.runAfter(0, internal.caller.speak, { callId: call._id, index });
  // The scripted line. With AI on it is only the backstop: deliver ignores a second line.
  await ctx.scheduler.runAfter(useAi ? 5000 : 1100, internal.calls.deliver, { callId: call._id, index });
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

export const deliver = internalMutation({
  args: { callId: v.id("calls"), index: v.number(), reaction: v.optional(v.string()) },
  returns: v.null(),
  handler: async (ctx, { callId, index, reaction }) => {
    const call = await ctx.db.get(callId);
    if (!call || call.outcome || call.linesDelivered !== index) return null;
    const said = (await recentMessages(ctx, callId, 20)).find((m) => m.role === "trainee")?.text ?? "";
    await ctx.db.insert("messages", {
      callId,
      role: "caller",
      text: callerLine(call.script, index, said, reaction),
      tactic: call.script.lines[index].tactic,
    });
    await ctx.db.patch(callId, { linesDelivered: index + 1, callerBusy: false });
    if ((await ctx.db.get(call.roomId))?.isDemo) await ctx.scheduler.runAfter(4800, internal.calls.demoTurn, { callId });
    return null;
  },
});

export const demoTurn = internalMutation({
  args: { callId: v.id("calls") },
  returns: v.null(),
  handler: async (ctx, { callId }) => {
    const call = await ctx.db.get(callId);
    if (call && !call.outcome) await traineeSays(ctx, call, demoReply(call, await recentMessages(ctx, callId, MAX_MESSAGES)), true);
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

export const forCaller = internalQuery({
  args: { callId: v.id("calls") },
  returns: v.union(v.null(), v.object({ name: v.string(), org: v.string(), said: v.string() })),
  handler: async (ctx, { callId }) => {
    const call = await ctx.db.get(callId);
    const said = (await recentMessages(ctx, callId, 20)).find((m) => m.role === "trainee")?.text;
    return call && !call.outcome && said ? { name: call.script.caller, org: call.script.org, said } : null;
  },
});
