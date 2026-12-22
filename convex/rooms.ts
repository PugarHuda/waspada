import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import { MAX_MESSAGES } from "./calls";
import { DEMO_NAME } from "./coach";
import { cleanName, insertRoom, roomByCode, startCall } from "./model";
import { outcome, pick, review, source, tactic } from "./schema";
import { pressure, quiz } from "./scoring";

export const create = mutation({
  args: { name: v.string() },
  returns: v.object({ code: v.string(), traineeKey: v.string() }),
  handler: async (ctx, { name }) => {
    const { code, traineeKey } = await insertRoom(ctx, cleanName(name, "Someone"), false);
    return { code, traineeKey };
  },
});

/** A call that plays itself. The visitor is the family member who can whisper or cut the line. */
export const createDemo = mutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    const { roomId, code } = await insertRoom(ctx, DEMO_NAME, true);
    await startCall(ctx, (await ctx.db.get(roomId))!);
    return code;
  },
});

const callView = v.object({
  id: v.id("calls"),
  attempt: v.number(),
  caller: v.string(),
  org: v.string(),
  pressure: v.number(),
  callerBusy: v.boolean(),
  practiceCode: v.union(v.string(), v.null()),
  outcome: v.union(outcome, v.null()),
  decision: v.union(v.number(), v.null()),
  review: v.union(review, v.null()),
  stoppedBy: v.union(v.string(), v.null()),
  seconds: v.union(v.number(), v.null()),
  // Withheld until the questions are answered.
  genuine: v.union(v.boolean(), v.null()),
  source: v.union(source, v.null()),
  questions: v.union(v.array(v.object({ line: v.string(), options: v.array(pick) })), v.null()),
  messages: v.array(
    v.object({
      id: v.id("messages"),
      role: v.union(v.literal("caller"), v.literal("trainee"), v.literal("family")),
      text: v.string(),
      from: v.union(v.string(), v.null()),
      tactic: v.union(tactic, v.null()),
    }),
  ),
});

function showCall(call: Doc<"calls">, messages: Doc<"messages">[], isTrainee: boolean, isDemo: boolean) {
  const { script, outcome: how } = call;
  const revealed = how === "timeout" || !!call.review;
  // Spotting the trick is the exercise, so whoever answers the questions sees no labels before that.
  const labels = revealed || (how ? !isTrainee && !isDemo : !isTrainee);
  const answers = !!how && !revealed && (isTrainee || isDemo);
  return {
    id: call._id,
    attempt: call.attempt,
    caller: script.caller,
    org: script.org,
    // The person on the phone must not learn from the cord that a caller is honest.
    pressure: script.genuine && !isTrainee ? 0.05 : pressure(call.linesDelivered),
    callerBusy: call.callerBusy,
    practiceCode: isTrainee && !how ? call.practiceCode : null,
    outcome: how ?? null,
    decision: call.decision ?? null,
    review: call.review ?? null,
    stoppedBy: call.stoppedBy ?? null,
    seconds: call.endedAt ? Math.round((call.endedAt - call.startedAt) / 1000) : null,
    genuine: revealed ? script.genuine : null,
    source: revealed ? (script.source ?? null) : null,
    questions: answers
      ? quiz(script, call.linesDelivered).map((q) => ({ line: script.lines[q.index].text, options: q.options }))
      : null,
    messages: messages.map((m) => ({
      id: m._id, role: m.role, text: m.text, from: m.from ?? null, tactic: labels ? (m.tactic ?? null) : null,
    })),
  };
}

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
      call: v.union(v.null(), callView),
      history: v.array(v.object({ attempt: v.number(), score: v.union(v.number(), v.null()) })),
    }),
  ),
  handler: async (ctx, { code, key }) => {
    const room = await roomByCode(ctx, code);
    if (!room) return null;
    const isTrainee = key === room.traineeKey;
    const call = room.currentCall ? await ctx.db.get(room.currentCall) : null;
    const messages = call
      ? await ctx.db.query("messages").withIndex("by_call", (q) => q.eq("callId", call._id)).take(MAX_MESSAGES + 10)
      : [];
    const calls = await ctx.db.query("calls").withIndex("by_room", (q) => q.eq("roomId", room._id)).order("desc").take(10);
    return {
      code: room.code,
      traineeName: room.traineeName,
      isDemo: room.isDemo,
      isTrainee,
      voiceReady: !!process.env.ASSEMBLYAI_API_KEY,
      call: call && showCall(call, messages, isTrainee, room.isDemo),
      history: calls.reverse().filter((c) => c.outcome).map((c) => ({
        attempt: c.attempt,
        score: c.decision === undefined ? null : c.decision + (c.review?.points ?? 0),
      })),
    };
  },
});
