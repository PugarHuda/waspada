import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const tactic = v.union(
  v.literal("authority"),
  v.literal("fear"),
  v.literal("urgency"),
  v.literal("isolation"),
  v.literal("secret"),
  v.literal("comfort"),
);

/** An answer to "what is the caller doing here?" */
export const pick = v.union(tactic, v.literal("none"));

export const outcome = v.union(
  v.literal("hung_up"),
  v.literal("stopped"),
  v.literal("survived"),
  v.literal("leaked"),
  v.literal("timeout"),
);

export const source = v.object({ title: v.string(), url: v.string() });

/** What the caller is after: a code, a transfer, or control of the screen. */
export const trap = v.union(v.literal("code"), v.literal("transfer"), v.literal("remote"));

/** Which number they rang back on. */
export const rang = v.union(v.literal("own"), v.literal("incoming"), v.literal("search"));

export const script = v.object({
  caller: v.string(),
  org: v.string(),
  genuine: v.boolean(),
  trap: v.optional(trap),
  lines: v.array(v.object({ tactic: v.optional(tactic), text: v.string() })),
  source: v.optional(source),
});

/** What a watching relative can whisper to the person on the phone. */
export const whisper = v.union(
  v.literal("breathe"),
  v.literal("ask_branch"),
  v.literal("call_back"),
  v.literal("no_code"),
  v.literal("hang_up"),
);

export const review = v.object({ saidGenuine: v.boolean(), right: v.number(), total: v.number(), points: v.number(),
  // Tactics to ask about again on the next call.
  missed: v.optional(v.array(tactic)),
});

export const actor = v.object({ name: v.string(), key: v.string() });

/** Out of three each. */
export const mark = v.object({ scams: v.number(), genuine: v.number() });

export default defineSchema({
  rooms: defineTable({
    code: v.string(),
    // Held only by the person practising. Watchers never receive it.
    traineeKey: v.string(),
    traineeName: v.string(),
    isDemo: v.boolean(),
    // A pretend family word, so nobody types their real one.
    word: v.optional(v.string()),
    currentCall: v.optional(v.id("calls")),
    // A surprise call they agreed to: which one, and whether it is ringing now.
    expecting: v.optional(v.number()),
    ringing: v.optional(v.boolean()),
    // The relative who will play the next caller. Only they hold the key.
    actor: v.optional(actor),
  }).index("by_code", ["code"]),

  calls: defineTable({
    roomId: v.id("rooms"),
    attempt: v.number(),
    // The family takes turns, so each call remembers who answered it.
    trainee: v.optional(v.string()),
    focus: v.optional(v.array(tactic)),
    // A copy, so a story refreshed overnight can't change a call in progress.
    script,
    // Honest calls get one too, so what is on the screen gives nothing away.
    trap: v.optional(trap),
    practiceCode: v.string(),
    // Digits of the practice code heard so far. Other numbers are never kept.
    heard: v.string(),
    linesDelivered: v.number(),
    callerBusy: v.boolean(),
    verified: v.boolean(),
    rang: v.optional(rang),
    // A second go at the moment that caught them. Never scored.
    replay: v.optional(v.boolean()),
    // The family word: did they ask for it, or give it away?
    wordUse: v.optional(v.union(v.literal("asked"), v.literal("told"))),
    startedAt: v.number(),
    endedAt: v.optional(v.number()),
    outcome: v.optional(outcome),
    decision: v.optional(v.number()),
    review: v.optional(review),
    stoppedBy: v.optional(v.string()),
    actor: v.optional(actor),
    // Seconds they stayed after the first trick. The number that practice should shrink.
    late: v.optional(v.number()),
  }).index("by_room", ["roomId", "attempt"]),

  messages: defineTable({
    callId: v.id("calls"),
    role: v.union(v.literal("caller"), v.literal("trainee"), v.literal("family"), v.literal("desk")),
    text: v.string(),
    tactic: v.optional(tactic),
    // Who whispered, or which number was rung back.
    from: v.optional(v.string()),
    whisper: v.optional(whisper),
    clip: v.optional(v.id("_storage")),
  }).index("by_call", ["callId"]),

  // Spoken lines, shared by every screen and reused when a line comes up again.
  clips: defineTable({ key: v.string(), storageId: v.id("_storage"), ms: v.number() }).index("by_key", ["key"]),

  alerts: defineTable({
    title: v.string(),
    url: v.string(),
    fetchedAt: v.number(),
  }),

  // The before-and-after test. Scores only: no names, no words, nothing about the person.
  studies: defineTable({
    key: v.string(),
    first: v.union(v.literal("A"), v.literal("B")),
    roomId: v.optional(v.id("rooms")),
    before: v.optional(mark),
    after: v.optional(mark),
  }).index("by_key", ["key"]),

  // Drills written from real FTC warnings, one per alert.
  stories: defineTable({ url: v.string(), script }).index("by_url", ["url"]),
});
