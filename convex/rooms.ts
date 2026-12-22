import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import {
  internalMutation,
  internalQuery,
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import {
  CALL_LIMIT_MS,
  DEMO_NAME,
  DEMO_REPLIES,
  SCENARIOS,
  hear,
  intentOf,
  pressure,
  score,
  callerLine,
  type Outcome,
} from "./engine";
import { limits } from "./limits";
import { outcome, tactic } from "./schema";

const MAX_MESSAGES = 60;
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ";

function randomInt(max: number) {
  return crypto.getRandomValues(new Uint32Array(1))[0] % max;
}

function cleanName(name: string, fallback: string) {
  return name.replace(/\s+/g, " ").trim().slice(0, 24) || fallback;
}

function roomByCode(ctx: QueryCtx, code: string) {
  return ctx.db
    .query("rooms")
    .withIndex("by_code", (q) => q.eq("code", code.trim().toUpperCase()))
    .unique();
}

async function requireTrainee(ctx: QueryCtx, code: string, key: string) {
  const room = await roomByCode(ctx, code);
  if (!room || room.traineeKey !== key) throw new ConvexError("Only the person practising can do that.");
  return room;
}

async function liveCall(ctx: QueryCtx, room: Doc<"rooms">) {
  const call = room.currentCall ? await ctx.db.get(room.currentCall) : null;
  return call && !call.outcome ? call : null;
}

async function insertRoom(ctx: MutationCtx, traineeName: string, isDemo: boolean) {
  const { ok } = await limits.limit(ctx, "createRoom");
  if (!ok) throw new ConvexError("A lot of drills are starting right now. Try again in a minute.");
  let code: string;
  do {
    code = Array.from({ length: 5 }, () => LETTERS[randomInt(LETTERS.length)]).join("");
  } while (await roomByCode(ctx, code));
  const traineeKey = crypto.randomUUID();
  const roomId = await ctx.db.insert("rooms", { code, traineeKey, traineeName, isDemo });
  return { roomId, code, traineeKey };
}

async function startCall(ctx: MutationCtx, room: Doc<"rooms">) {
  const last = await ctx.db
    .query("calls")
    .withIndex("by_room", (q) => q.eq("roomId", room._id))
    .order("desc")
    .first();
  const attempt = (last?.attempt ?? 0) + 1;
  const callId = await ctx.db.insert("calls", {
    roomId: room._id,
    attempt,
    // Alternate, so a better second score isn't just a memorised script.
    scenario: attempt % 2 === 1 ? "bank" : "parcel",
    practiceCode: String(100000 + randomInt(900000)),
    heard: "",
    linesDelivered: 0,
    callerBusy: true,
    verified: false,
    startedAt: Date.now(),
  });
  await ctx.db.patch(room._id, { currentCall: callId });
  await ctx.scheduler.runAfter(1200, internal.rooms.deliver, { callId, index: 0 });
  await ctx.scheduler.runAfter(CALL_LIMIT_MS, internal.rooms.expire, { callId });
}

async function endCall(ctx: MutationCtx, call: Doc<"calls">, how: Outcome, stoppedBy?: string) {
  await ctx.db.patch(call._id, {
    outcome: how,
    score: score(how, call.linesDelivered, call.verified),
    endedAt: Date.now(),
    callerBusy: false,
    stoppedBy,
  });
}

async function traineeSays(ctx: MutationCtx, call: Doc<"calls">, raw: string, scripted: boolean) {
  const { text, heard, leaked } = hear(raw.trim().slice(0, 400), call.practiceCode, call.heard);
  if (!text) return;
  const count = (await ctx.db.query("messages").withIndex("by_call", (q) => q.eq("callId", call._id)).take(MAX_MESSAGES)).length;
  if (count >= MAX_MESSAGES) return;
  await ctx.db.insert("messages", { callId: call._id, role: "trainee", text });

  const intent = intentOf(text);
  const verified = call.verified || intent === "verify";
  await ctx.db.patch(call._id, { heard, verified });
  const now = { ...call, heard, verified };
  if (leaked) return endCall(ctx, now, "leaked");
  if (intent === "hangup") return endCall(ctx, now, "hung_up");
  // The caller is already answering. This was heard and checked, but gets no extra reply.
  if (call.callerBusy) return;

  const index = call.linesDelivered;
  if (index >= SCENARIOS[call.scenario].lines.length) return endCall(ctx, now, "survived");
  await ctx.db.patch(call._id, { callerBusy: true });
  const useAi = !scripted && index > 0 && !!process.env.ASSEMBLYAI_API_KEY && (await limits.limit(ctx, "aiLine")).ok;
  if (useAi) await ctx.scheduler.runAfter(0, internal.caller.speak, { callId: call._id, index });
  // The scripted line. With AI on it is only the backstop: deliver ignores a second line.
  await ctx.scheduler.runAfter(useAi ? 5000 : 1100, internal.rooms.deliver, { callId: call._id, index });
}

export const create = mutation({
  args: { name: v.string() },
  returns: v.object({ code: v.string(), traineeKey: v.string() }),
  handler: async (ctx, { name }) => {
    const { code, traineeKey } = await insertRoom(ctx, cleanName(name, "Someone"), false);
    return { code, traineeKey };
  },
});

/** A call that plays itself. The visitor is the family member with the stop button. */
export const createDemo = mutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    const { roomId, code } = await insertRoom(ctx, DEMO_NAME, true);
    await startCall(ctx, (await ctx.db.get(roomId))!);
    return code;
  },
});

export const start = mutation({
  args: { code: v.string(), key: v.string() },
  returns: v.null(),
  handler: async (ctx, { code, key }) => {
    const room = await requireTrainee(ctx, code, key);
    if (!(await liveCall(ctx, room))) await startCall(ctx, room);
    return null;
  },
});

export const say = mutation({
  args: { code: v.string(), key: v.string(), text: v.string() },
  returns: v.null(),
  handler: async (ctx, { code, key, text }) => {
    const call = await liveCall(ctx, await requireTrainee(ctx, code, key));
    if (call) await traineeSays(ctx, call, text, false);
    return null;
  },
});

export const hangUp = mutation({
  args: { code: v.string(), key: v.string() },
  returns: v.null(),
  handler: async (ctx, { code, key }) => {
    const call = await liveCall(ctx, await requireTrainee(ctx, code, key));
    if (call) await endCall(ctx, call, "hung_up");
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

export const deliver = internalMutation({
  args: { callId: v.id("calls"), index: v.number(), reaction: v.optional(v.string()) },
  returns: v.null(),
  handler: async (ctx, { callId, index, reaction }) => {
    const call = await ctx.db.get(callId);
    if (!call || call.outcome || call.linesDelivered !== index) return null;
    const last = await ctx.db
      .query("messages")
      .withIndex("by_call", (q) => q.eq("callId", callId))
      .order("desc")
      .first();
    await ctx.db.insert("messages", {
      callId,
      role: "caller",
      text: callerLine(call.scenario, index, last?.text ?? "", reaction),
      tactic: SCENARIOS[call.scenario].lines[index].tactic,
    });
    await ctx.db.patch(callId, { linesDelivered: index + 1, callerBusy: false });
    const room = await ctx.db.get(call.roomId);
    if (room?.isDemo) await ctx.scheduler.runAfter(4200, internal.rooms.demoReply, { callId, index });
    return null;
  },
});

export const demoReply = internalMutation({
  args: { callId: v.id("calls"), index: v.number() },
  returns: v.null(),
  handler: async (ctx, { callId, index }) => {
    const call = await ctx.db.get(callId);
    if (!call || call.outcome) return null;
    const text = DEMO_REPLIES[index] ?? `Here it is. ${call.practiceCode.slice(0, 3)} ${call.practiceCode.slice(3)}.`;
    await traineeSays(ctx, call, text, true);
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

/** Drills are private family moments, so nothing is kept past a day. */
export const cleanUp = internalMutation({
  args: { olderThanMs: v.optional(v.number()) },
  returns: v.null(),
  handler: async (ctx, { olderThanMs = 24 * 60 * 60 * 1000 }) => {
    const rooms = await ctx.db
      .query("rooms")
      .withIndex("by_creation_time", (q) => q.lt("_creationTime", Date.now() - olderThanMs))
      .take(10);
    for (const room of rooms) {
      const calls = await ctx.db.query("calls").withIndex("by_room", (q) => q.eq("roomId", room._id)).take(20);
      for (const call of calls) {
        const messages = await ctx.db.query("messages").withIndex("by_call", (q) => q.eq("callId", call._id)).collect();
        for (const m of messages) await ctx.db.delete(m._id);
        await ctx.db.delete(call._id);
      }
      // A room with more than 20 calls is finished on the next pass.
      if (calls.length < 20) await ctx.db.delete(room._id);
    }
    if (rooms.length === 10) await ctx.scheduler.runAfter(0, internal.rooms.cleanUp, { olderThanMs });
    return null;
  },
});

export const view = query({
  args: { code: v.string(), key: v.optional(v.string()) },
  returns: v.union(
    v.null(),
    v.object({
      code: v.string(),
      traineeName: v.string(),
      isDemo: v.boolean(),
      isTrainee: v.boolean(),
      voiceReady: v.boolean(),
      call: v.union(
        v.null(),
        v.object({
          id: v.id("calls"),
          attempt: v.number(),
          caller: v.string(),
          org: v.string(),
          pressure: v.number(),
          callerBusy: v.boolean(),
          practiceCode: v.union(v.string(), v.null()),
          outcome: v.union(outcome, v.null()),
          score: v.union(v.number(), v.null()),
          stoppedBy: v.union(v.string(), v.null()),
          seconds: v.union(v.number(), v.null()),
          messages: v.array(
            v.object({
              id: v.id("messages"),
              role: v.union(v.literal("caller"), v.literal("trainee")),
              text: v.string(),
              tactic: v.union(tactic, v.null()),
            }),
          ),
        }),
      ),
      history: v.array(v.object({ attempt: v.number(), outcome, score: v.union(v.number(), v.null()) })),
    }),
  ),
  handler: async (ctx, { code, key }) => {
    const room = await roomByCode(ctx, code);
    if (!room) return null;
    const isTrainee = key === room.traineeKey;
    const call = room.currentCall ? await ctx.db.get(room.currentCall) : null;
    // Spotting the tactic is the exercise, so the trainee sees labels only afterwards.
    const showTactics = !isTrainee || !!call?.outcome;
    const calls = await ctx.db.query("calls").withIndex("by_room", (q) => q.eq("roomId", room._id)).order("desc").take(10);
    const messages = call
      ? await ctx.db.query("messages").withIndex("by_call", (q) => q.eq("callId", call._id)).take(MAX_MESSAGES + 10)
      : [];
    return {
      code: room.code,
      traineeName: room.traineeName,
      isDemo: room.isDemo,
      isTrainee,
      voiceReady: !!process.env.ASSEMBLYAI_API_KEY,
      call: call && {
        id: call._id,
        attempt: call.attempt,
        caller: SCENARIOS[call.scenario].caller,
        org: SCENARIOS[call.scenario].org,
        pressure: pressure(call.linesDelivered),
        callerBusy: call.callerBusy,
        practiceCode: isTrainee && !call.outcome ? call.practiceCode : null,
        outcome: call.outcome ?? null,
        score: call.score ?? null,
        stoppedBy: call.stoppedBy ?? null,
        seconds: call.endedAt ? Math.round((call.endedAt - call.startedAt) / 1000) : null,
        messages: messages.map((m) => ({ id: m._id, role: m.role, text: m.text, tactic: showTactics ? (m.tactic ?? null) : null })),
      },
      history: calls
        .reverse()
        .flatMap((c) => (c.outcome ? [{ attempt: c.attempt, outcome: c.outcome, score: c.score ?? null }] : [])),
    };
  },
});

export const canUseVoice = internalQuery({
  args: { code: v.string(), key: v.string() },
  returns: v.boolean(),
  handler: async (ctx, { code, key }) => (await requireTrainee(ctx, code, key)) !== null,
});

export const forCaller = internalQuery({
  args: { callId: v.id("calls") },
  returns: v.union(v.null(), v.object({ scenario: v.string(), said: v.string() })),
  handler: async (ctx, { callId }) => {
    const call = await ctx.db.get(callId);
    if (!call || call.outcome) return null;
    const last = await ctx.db.query("messages").withIndex("by_call", (q) => q.eq("callId", callId)).order("desc").first();
    return last?.role === "trainee" ? { scenario: call.scenario, said: last.text } : null;
  },
});
