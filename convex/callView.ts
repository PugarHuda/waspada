// What each side may see of a call. The person on the phone sees less than the family does.
import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { internalQuery, type QueryCtx } from "./_generated/server";
import { recentMessages } from "./model";
import { coaching } from "../drill/coaching";
import { outcome, pick, review, rang, source, tactic, trap } from "./schema";
import { nextLines, pressure, quiz, replayFrom } from "../drill/scoring";

export const callView = v.object({
  id: v.id("calls"),
  attempt: v.number(),
  caller: v.string(),
  org: v.string(),
  pressure: v.number(),
  callerBusy: v.boolean(),
  trap,
  practiceCode: v.union(v.string(), v.null()),
  outcome: v.union(outcome, v.null()),
  decision: v.union(v.number(), v.null()),
  review: v.union(review, v.null()),
  stoppedBy: v.union(v.string(), v.null()),
  rang: v.union(rang, v.null()),
  replay: v.boolean(),
  // There is a moment worth going back to.
  canRetry: v.boolean(),
  wordUse: v.union(v.literal("asked"), v.literal("told"), v.null()),
  seconds: v.union(v.number(), v.null()),
  // Seconds on the line after the first trick.
  late: v.union(v.number(), v.null()),
  playedBy: v.union(v.string(), v.null()),
  // Sent only to the relative playing the caller.
  choices: v.union(v.array(v.object({ line: v.number(), tactic: v.union(tactic, v.null()), text: v.string() })), v.null()),
  // Withheld until the questions are answered.
  genuine: v.union(v.boolean(), v.null()),
  source: v.union(source, v.null()),
  coaching: v.union(
    v.null(),
    v.object({
      points: v.number(), met: v.number(), pushes: v.number(), unanswered: v.array(tactic),
      people: v.array(v.object({ name: v.string(), whispers: v.number(), helpful: v.number() })),
    }),
  ),
  questions: v.union(v.array(v.object({ line: v.string(), options: v.array(pick) })), v.null()),
  messages: v.array(
    v.object({
      id: v.id("messages"),
      role: v.union(v.literal("caller"), v.literal("trainee"), v.literal("family"), v.literal("desk")),
      text: v.string(),
      from: v.union(v.string(), v.null()),
      audio: v.union(v.string(), v.null()),
      tactic: v.union(tactic, v.null()),
      // Seconds into the call.
      at: v.number(),
    }),
  ),
});

export async function showCall(ctx: QueryCtx, call: Doc<"calls">, messages: Doc<"messages">[], isTrainee: boolean, isDemo: boolean, key?: string) {
  const { script, outcome: how } = call;
  const revealed = how === "timeout" || !!call.review || (!!how && !!call.replay);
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
    trap: call.trap ?? "code",
    practiceCode: isTrainee && !how ? call.practiceCode : null,
    outcome: how ?? null,
    decision: call.decision ?? null,
    review: call.review ?? null,
    stoppedBy: call.stoppedBy ?? null,
    rang: call.rang ?? null,
    replay: !!call.replay,
    canRetry: !!how && (!!call.review || !!call.replay) && replayFrom(script, call.linesDelivered, how, call.review?.missed) !== null,
    wordUse: call.wordUse ?? null,
    seconds: call.endedAt ? Math.round((call.endedAt - call.startedAt) / 1000) : null,
    late: revealed ? (call.late ?? null) : null,
    playedBy: call.actor?.name ?? null,
    choices: !how && call.actor && call.actor.key === key ? nextLines(script, call.linesDelivered).map((line) => ({ line, tactic: script.lines[line].tactic ?? null, text: script.lines[line].text })) : null,
    genuine: revealed ? script.genuine : null,
    source: revealed ? (script.source ?? null) : null,
    coaching: how && revealed && !call.replay ? coaching(messages, script.genuine, how) : null,
    questions: answers
      ? quiz(script, call.linesDelivered, call.focus).map((q) => ({ line: script.lines[q.index].text, options: q.options }))
      : null,
    messages: await Promise.all(messages.map(async (m) => ({
      id: m._id, role: m.role, text: m.text, from: m.from ?? null, tactic: labels ? (m.tactic ?? null) : null, at: Math.max(0, (m._creationTime - call.startedAt) / 1000),
      // The demo's last words are still being spoken when the call ends.
      audio: m.clip && (!how || isDemo || m.role === "desk") ? await ctx.storage.getUrl(m.clip) : null,
    }))),
  };
}

/** All the live agent is told: who it plays, and the last thing it heard. */
export const forCaller = internalQuery({
  args: { callId: v.id("calls") },
  returns: v.union(v.null(), v.object({ name: v.string(), org: v.string(), said: v.string() })),
  handler: async (ctx, { callId }) => {
    const call = await ctx.db.get(callId);
    const said = (await recentMessages(ctx, callId, 20)).find((m) => m.role === "trainee")?.text;
    return call && !call.outcome && said ? { name: call.script.caller, org: call.script.org, said } : null;
  },
});
