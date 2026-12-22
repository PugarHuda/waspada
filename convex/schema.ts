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

export const outcome = v.union(
  v.literal("hung_up"),
  v.literal("stopped"),
  v.literal("survived"),
  v.literal("leaked"),
  v.literal("timeout"),
);

export default defineSchema({
  rooms: defineTable({
    code: v.string(),
    // Held only by the person practising. Watchers never receive it.
    traineeKey: v.string(),
    traineeName: v.string(),
    isDemo: v.boolean(),
    currentCall: v.optional(v.id("calls")),
  }).index("by_code", ["code"]),

  calls: defineTable({
    roomId: v.id("rooms"),
    attempt: v.number(),
    scenario: v.string(),
    practiceCode: v.string(),
    // Digits of the practice code heard so far. Other numbers are never kept.
    heard: v.string(),
    linesDelivered: v.number(),
    callerBusy: v.boolean(),
    verified: v.boolean(),
    startedAt: v.number(),
    endedAt: v.optional(v.number()),
    outcome: v.optional(outcome),
    score: v.optional(v.number()),
    stoppedBy: v.optional(v.string()),
  }).index("by_room", ["roomId", "attempt"]),

  messages: defineTable({
    callId: v.id("calls"),
    role: v.union(v.literal("caller"), v.literal("trainee")),
    text: v.string(),
    tactic: v.optional(tactic),
  }).index("by_call", ["callId"]),

  alerts: defineTable({
    title: v.string(),
    url: v.string(),
    fetchedAt: v.number(),
  }),
});
