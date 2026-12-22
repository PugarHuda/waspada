// Shared by the public functions: finding rooms, starting and ending calls, spending limits.
import { HOUR, MINUTE, RateLimiter } from "@convex-dev/rate-limiter";
import { ConvexError } from "convex/values";
import { components, internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { CALL_LIMIT_MS, type Outcome } from "./engine";
import { SCRIPTS, type Script } from "./scenarios";
import { decision } from "./scoring";

const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ";

// The per-room limits are passed the room id, so one family can't use up everyone's share.
export const limits = new RateLimiter(components.rateLimiter, {
  createRoom: { kind: "token bucket", rate: 60, period: MINUTE, capacity: 120 },
  aiLinePerRoom: { kind: "token bucket", rate: 40, period: HOUR, capacity: 40 },
  aiLine: { kind: "fixed window", rate: 1200, period: HOUR },
  voicePerRoom: { kind: "token bucket", rate: 8, period: HOUR, capacity: 8 },
  voice: { kind: "fixed window", rate: 400, period: HOUR },
});

export const randomInt = (max: number) => crypto.getRandomValues(new Uint32Array(1))[0] % max;

export const cleanName = (name: string, fallback: string) => name.replace(/\s+/g, " ").trim().slice(0, 24) || fallback;

export function roomByCode(ctx: QueryCtx, code: string) {
  return ctx.db.query("rooms").withIndex("by_code", (q) => q.eq("code", code.trim().toUpperCase())).unique();
}

export async function requireTrainee(ctx: QueryCtx, code: string, key: string) {
  const room = await roomByCode(ctx, code);
  if (!room || room.traineeKey !== key) throw new ConvexError("Only the person practising can do that.");
  return room;
}

export async function liveCall(ctx: QueryCtx, room: Doc<"rooms">) {
  const call = room.currentCall ? await ctx.db.get(room.currentCall) : null;
  return call && !call.outcome ? call : null;
}

/** Newest first. */
export const recentMessages = (ctx: QueryCtx, callId: Id<"calls">, count: number) =>
  ctx.db.query("messages").withIndex("by_call", (q) => q.eq("callId", callId)).order("desc").take(count);

export async function insertRoom(ctx: MutationCtx, traineeName: string, isDemo: boolean) {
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

/** The first call is the bank scam. After that, about a third are genuine, and never more than three scams in a row. */
async function pickScript(ctx: MutationCtx, heard: Script[]): Promise<Script> {
  if (heard.length === 0) return SCRIPTS.bank;
  const stories = (await ctx.db.query("stories").order("desc").take(8)).map((s) => s.script);
  const wantGenuine = randomInt(3) === 0 || (heard.length >= 3 && heard.slice(0, 3).every((s) => !s.genuine));
  const pool = [...Object.values(SCRIPTS), ...stories].filter((s) => s.genuine === wantGenuine);
  const last = heard[0].lines[0].text;
  const fresh = pool.filter((s) => !heard.some((h) => h.lines[0].text === s.lines[0].text));
  const options = fresh.length ? fresh : pool.filter((s) => s.lines[0].text !== last);
  return options[randomInt(options.length)];
}

export async function startCall(ctx: MutationCtx, room: Doc<"rooms">) {
  const before = await ctx.db.query("calls").withIndex("by_room", (q) => q.eq("roomId", room._id)).order("desc").take(20);
  const callId = await ctx.db.insert("calls", {
    roomId: room._id,
    attempt: (before[0]?.attempt ?? 0) + 1,
    script: await pickScript(ctx, before.map((c) => c.script)),
    practiceCode: String(100000 + randomInt(900000)),
    heard: "",
    linesDelivered: 0,
    callerBusy: true,
    verified: false,
    startedAt: Date.now(),
  });
  await ctx.db.patch(room._id, { currentCall: callId });
  await ctx.scheduler.runAfter(1200, internal.calls.deliver, { callId, index: 0 });
  await ctx.scheduler.runAfter(CALL_LIMIT_MS, internal.calls.expire, { callId });
}

export async function endCall(ctx: MutationCtx, call: Doc<"calls">, how: Outcome, stoppedBy?: string) {
  await ctx.db.patch(call._id, {
    outcome: how,
    decision: decision(how, call.script, call.linesDelivered, call.verified),
    endedAt: Date.now(),
    callerBusy: false,
    stoppedBy,
  });
}
