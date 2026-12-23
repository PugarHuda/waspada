// One call, turn by turn. The scheduler plays the caller, so the drill keeps its pace
// even if every browser watching it is closed.
import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { internalMutation, mutation, type MutationCtx } from "./_generated/server";
import { DEMO_NAME } from "./demo";
import { callerLine, gaveIn, hear, intentOf, nudge, wordUse } from "../drill/engine";
import { FAMILY } from "../drill/scenarios";
import { bringForward, nextLines, replayFrom } from "../drill/scoring";
import { limits } from "./limits";
import { endCall, liveCall, randomInt, recentMessages, replayCall, requireTrainee, ringBack, roomByCode, startCall } from "./model";
import { rang, tactic } from "./schema";
import { voiceLine } from "./speech";

export const MAX_MESSAGES = 70;
/** How long a silence lasts before the caller fills it. Long enough to type a reply. */
const QUIET_MS = 20_000;
/** How long a relative playing the caller has to choose a line before the caller carries on without them. */
const CHOOSE_MS = 15_000;

export async function traineeSays(ctx: MutationCtx, call: Doc<"calls">, raw: string, scripted: boolean) {
  const { text, heard, leaked } = hear(raw.trim().slice(0, 400), call.practiceCode, call.heard);
  if (!text || (await recentMessages(ctx, call._id, MAX_MESSAGES)).length >= MAX_MESSAGES) return;
  const messageId = await ctx.db.insert("messages", { callId: call._id, role: "trainee", text });
  // Only Grandma Sari needs a voice. Real people have their own.
  const talking = scripted ? await voiceLine(ctx, messageId, call.roomId, DEMO_NAME, text) : 0;

  const intent = intentOf(text);
  const word = wordUse(text, (await ctx.db.get(call.roomId))?.word);
  const relative = call.script.org === FAMILY;
  // Giving the word away proves nothing, and asking for it afterwards is too late.
  const used = relative && call.wordUse !== "told" ? (word ?? call.wordUse) : call.wordUse;
  const now = { ...call, heard, wordUse: used, verified: call.verified || intent === "verify" || (relative && used === "asked") };
  await ctx.db.patch(call._id, { heard, wordUse: used, verified: now.verified });
  if (leaked || gaveIn(text, call.trap ?? "code")) return endCall(ctx, now, "leaked");
  if (intent === "hangup") return endCall(ctx, now, "hung_up");
  // The caller is already answering, so this was heard but gets no extra reply.
  if (call.callerBusy) return;

  const index = call.linesDelivered;
  if (index >= call.script.lines.length) return endCall(ctx, now, "survived");
  await ctx.db.patch(call._id, { callerBusy: true });
  // Refusing and checking have written answers, which push back better than the AI does.
  const useAi =
    intent !== "refuse" && intent !== "verify" && !scripted && !word && !call.script.genuine && !call.actor && index > 0 && !!process.env.ASSEMBLYAI_API_KEY &&
    (await limits.limit(ctx, "aiLinePerRoom", { key: call.roomId })).ok &&
    (await limits.limit(ctx, "aiLine")).ok;
  if (useAi) await ctx.scheduler.runAfter(0, internal.caller.speak, { callId: call._id, index });
  // With AI on, this is only the backstop: deliver ignores a second line.
  await ctx.scheduler.runAfter(call.actor ? CHOOSE_MS : useAi ? 5000 : talking + 1100, internal.calls.deliver, { callId: call._id, index });
}

const asTrainee = { code: v.string(), key: v.string() };

export const start = mutation({
  // Drills are deleted after a day, so the browser remembers what was missed and hands it back.
  args: { ...asTrainee, missed: v.optional(v.array(tactic)) },
  returns: v.null(),
  handler: async (ctx, { code, key, missed }) => {
    const room = await requireTrainee(ctx, code, key);
    if (!(await liveCall(ctx, room))) await startCall(ctx, room, missed?.slice(0, 6));
    return null;
  },
});

/** Go back to the moment that got past you, once the first answers are in. */
export const replay = mutation({
  args: asTrainee,
  returns: v.null(),
  handler: async (ctx, { code, key }) => {
    const room = await requireTrainee(ctx, code, key);
    const call = room.currentCall && (await ctx.db.get(room.currentCall));
    if (!call || !call.outcome || !(call.review || call.replay)) return null;
    const index = replayFrom(call.script, call.linesDelivered, call.outcome, call.review?.missed);
    if (index !== null) await replayCall(ctx, call, index);
    return null;
  },
});

/** Agree to be rung without knowing when. The page has to stay open: no phone number is involved. */
export const surprise = mutation({
  args: { ...asTrainee, minutes: v.union(v.literal(0), v.literal(10), v.literal(60)) },
  returns: v.null(),
  handler: async (ctx, { code, key, minutes }) => {
    const room = await requireTrainee(ctx, code, key);
    if (await liveCall(ctx, room)) return null;
    // Zero calls it off. A new number makes any earlier one do nothing.
    const expecting = minutes ? 1 + randomInt(1_000_000_000) : undefined;
    await ctx.db.patch(room._id, { expecting, ringing: undefined });
    if (expecting) await ctx.scheduler.runAfter(30_000 + randomInt(minutes * 60_000 - 30_000), internal.calls.ring, { roomId: room._id, expecting, on: true });
    return null;
  },
});

/** Starts the ringing, and gives up after 45 seconds. */
export const ring = internalMutation({
  args: { roomId: v.id("rooms"), expecting: v.number(), on: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { roomId, expecting, on }) => {
    const room = await ctx.db.get(roomId);
    if (!room || room.expecting !== expecting || (await liveCall(ctx, room))) return null;
    await ctx.db.patch(roomId, on ? { ringing: true } : { ringing: undefined, expecting: undefined });
    if (on) await ctx.scheduler.runAfter(45_000, internal.calls.ring, { roomId, expecting, on: false });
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

/** A relative playing the caller picks the next line, once the person has answered the last one. */
export const choose = mutation({
  args: { ...asTrainee, line: v.number() },
  returns: v.null(),
  handler: async (ctx, { code, key, line }) => {
    const room = await roomByCode(ctx, code);
    const call = room && (await liveCall(ctx, room));
    if (!call || call.actor?.key !== key) throw new ConvexError("Only the person playing the caller can do that.");
    const index = call.linesDelivered;
    if (!call.callerBusy || index === 0 || !nextLines(call.script, index).includes(line)) return null;
    await ctx.db.patch(call._id, { script: bringForward(call.script, index, line) });
    await ctx.scheduler.runAfter(0, internal.calls.deliver, { callId: call._id, index });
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

/** Hang up, then ring back on a number they pick. */
export const callBack = mutation({
  args: { ...asTrainee, to: rang },
  returns: v.null(),
  handler: async (ctx, { code, key, to }) => {
    const call = await liveCall(ctx, await requireTrainee(ctx, code, key));
    if (call) await ringBack(ctx, call, to);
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
    // After a silence there is nothing to react to.
    const newest = (await recentMessages(ctx, callId, 20)).find((m) => m.role !== "family");
    const said = newest?.role === "trainee" ? newest.text : "";
    const room = await ctx.db.get(call.roomId);
    const text = callerLine(call.script, index, said, reaction, room?.word);
    const messageId = await ctx.db.insert("messages", {
      callId,
      role: "caller",
      text,
      tactic: call.script.lines[index].tactic,
    });
    await ctx.db.patch(callId, { linesDelivered: index + 1, callerBusy: false });
    const talking = await voiceLine(ctx, messageId, call.roomId, call.script.caller, text);
    // Grandma Sari waits for the caller to finish, then thinks for a moment.
    if (room?.isDemo) await ctx.scheduler.runAfter(talking + 1500, internal.demo.turn, { callId });
    else await ctx.scheduler.runAfter(talking + QUIET_MS, internal.calls.quiet, { callId, index: index + 1, after: messageId });
    return null;
  },
});

/** Runs a while after a caller's line. If nobody has spoken since, they ask once, then carry on by themselves. */
export const quiet = internalMutation({
  args: { callId: v.id("calls"), index: v.number(), after: v.id("messages"), asked: v.optional(v.boolean()) },
  returns: v.null(),
  handler: async (ctx, { callId, index, after, asked }) => {
    const call = await ctx.db.get(callId);
    if (!call || call.outcome || call.callerBusy || call.linesDelivered !== index) return null;
    const recent = await recentMessages(ctx, callId, MAX_MESSAGES);
    if (recent.find((m) => m.role !== "family")?._id !== after) return null;
    if (index >= call.script.lines.length) { await endCall(ctx, call, "survived"); return null; }
    const line = nudge(call.script.genuine);
    // Once per call. After that, a silence just brings the next line.
    if (asked || recent.some((m) => m.text === line.text)) {
      await ctx.db.patch(callId, { callerBusy: true });
      await ctx.scheduler.runAfter(0, internal.calls.deliver, { callId, index });
      return null;
    }
    const messageId = await ctx.db.insert("messages", { callId, role: "caller", ...line });
    const talking = await voiceLine(ctx, messageId, call.roomId, call.script.caller, line.text);
    await ctx.scheduler.runAfter(talking + QUIET_MS / 2, internal.calls.quiet, { callId, index, after: messageId, asked: true });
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
