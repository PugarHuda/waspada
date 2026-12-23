// Shared by the public functions: finding rooms, starting and ending calls.
import { ConvexError } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { CALL_LIMIT_MS, type Outcome } from "../drill/engine";
import { limits } from "./limits";
import { numbers, pickUp, type Rang } from "../drill/callback";
import { NAMES, SCRIPTS, WORDS, recast, storyId, type Script, type Tactic, type Trap } from "../drill/scenarios";
import { decision, isPush } from "../drill/scoring";
import { voiceLine } from "./speech";

const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ";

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
  const roomId = await ctx.db.insert("rooms", { code, traineeKey, traineeName, isDemo, word: WORDS[randomInt(WORDS.length)] });
  return { roomId, code, traineeKey };
}

/** The first call is the bank scam. After that, about a third are genuine, and never more than three scams in a row. */
async function pickScript(ctx: MutationCtx, heard: Script[], played: boolean): Promise<Script> {
  // A relative who knows the first call is always the bank would give it away.
  if (heard.length === 0 && !played) return SCRIPTS.bank;
  const stories = (await ctx.db.query("stories").order("desc").take(8)).map((s) => s.script);
  const wantGenuine = randomInt(3) === 0 || (heard.length >= 3 && heard.slice(0, 3).every((s) => !s.genuine));
  const pool = [...Object.values(SCRIPTS), ...stories].filter((s) => s.genuine === wantGenuine);
  const known = heard.map(storyId);
  const fresh = pool.filter((s) => !known.includes(storyId(s)));
  const options = fresh.length ? fresh : pool.filter((s) => storyId(s) !== known[0]);
  return recast(options[randomInt(options.length)], NAMES[randomInt(NAMES.length)]);
}

export async function startCall(ctx: MutationCtx, room: Doc<"rooms">, lastMissed?: Tactic[]) {
  const before = (await ctx.db.query("calls").withIndex("by_room", (q) => q.eq("roomId", room._id)).order("desc").take(20)).filter((c) => !c.replay);
  const script = await pickScript(ctx, before.map((c) => c.script), !!room.actor);
  const traps: Trap[] = ["code", "transfer", "remote"];
  const callId = await ctx.db.insert("calls", {
    roomId: room._id,
    attempt: (before[0]?.attempt ?? 0) + 1,
    trainee: room.traineeName,
    // What they missed last time comes up again in the questions.
    focus: before.find((c) => c.trainee === room.traineeName)?.review?.missed ?? lastMissed,
    script,
    trap: script.genuine ? traps[randomInt(3)] : (script.trap ?? "code"),
    ...fresh(),
    linesDelivered: 0,
    actor: room.actor,
  });
  await ringPhone(ctx, room._id, callId, 0);
}

/** The same caller, picking up at the line that got past them. */
export async function replayCall(ctx: MutationCtx, { roomId, attempt, trainee, script, trap }: Doc<"calls">, index: number) {
  const callId = await ctx.db.insert("calls", { roomId, attempt, trainee, script, trap, ...fresh(), linesDelivered: index, replay: true });
  await ringPhone(ctx, roomId, callId, index);
}

const fresh = () => ({ practiceCode: String(100000 + randomInt(900000)), heard: "", callerBusy: true, verified: false, startedAt: Date.now() });

async function ringPhone(ctx: MutationCtx, roomId: Id<"rooms">, callId: Id<"calls">, index: number) {
  await ctx.db.patch(roomId, { currentCall: callId, expecting: undefined, ringing: undefined, actor: undefined });
  await ctx.scheduler.runAfter(1200, internal.calls.deliver, { callId, index });
  await ctx.scheduler.runAfter(CALL_LIMIT_MS, internal.calls.expire, { callId });
}

export async function endCall(ctx: MutationCtx, call: Doc<"calls">, ending: Outcome, stoppedBy?: string) {
  // Hanging up before a word is said shows nothing, so it earns nothing.
  const how = call.linesDelivered === 0 ? "timeout" : ending;
  const push = call.script.genuine || call.replay ? undefined : (await recentMessages(ctx, call._id, 80)).findLast((m) => isPush(m.tactic));
  await ctx.db.patch(call._id, {
    outcome: how,
    late: push && Math.max(0, Math.round((Date.now() - push._creationTime) / 1000)),
    decision: call.replay ? undefined : decision(how, call.script, call.linesDelivered, call.verified, call.rang),
    endedAt: Date.now(),
    callerBusy: false,
    stoppedBy,
  });
}

/** Ends the call and rings back. The caller doesn't choose who answers: the number does. */
export async function ringBack(ctx: MutationCtx, call: Doc<"calls">, to: Rang) {
  if (call.linesDelivered === 0) return endCall(ctx, call, "hung_up");
  await ctx.db.patch(call._id, { rang: to });
  await endCall(ctx, { ...call, rang: to }, "hung_up");
  const { speaker, text } = pickUp(call.script, to);
  const messageId = await ctx.db.insert("messages", { callId: call._id, role: "desk", from: numbers(call.script.org)[to], text });
  await voiceLine(ctx, messageId, call.roomId, speaker, text);
}
