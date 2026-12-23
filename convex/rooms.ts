import { Presence } from "@convex-dev/presence";
import { v } from "convex/values";
import { components } from "./_generated/api";
import { mutation, query } from "./_generated/server";
import { callView, showCall } from "./callView";
import { MAX_MESSAGES } from "./calls";
import { DEMO_NAME } from "./demo";
import { cleanName, insertRoom, roomByCode, startCall } from "./model";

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

export const view = query({
  args: { code: v.string(), key: v.optional(v.string()) },
  returns: v.union(
    v.null(),
    v.object({
      code: v.string(),
      traineeName: v.string(),
      isDemo: v.boolean(),
      isTrainee: v.boolean(),
      phone: v.union(v.literal("quiet"), v.literal("expecting"), v.literal("ringing")),
      voiceReady: v.boolean(),
      word: v.union(v.string(), v.null()),
      // Who has offered to play the next caller, and whether that is you.
      actor: v.union(v.object({ name: v.string(), isMe: v.boolean() }), v.null()),
      call: v.union(v.null(), callView),
      history: v.array(v.object({ attempt: v.number(), name: v.string(), score: v.union(v.number(), v.null()), late: v.union(v.number(), v.null()) })),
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
      phone: room.ringing ? "ringing" as const : room.expecting ? "expecting" as const : "quiet" as const,
      voiceReady: !!process.env.ASSEMBLYAI_API_KEY,
      word: room.word ?? null,
      actor: room.actor ? { name: room.actor.name, isMe: room.actor.key === key } : null,
      call: call && (await showCall(ctx, call, messages, isTrainee, room.isDemo, key)),
      history: calls.reverse().filter((c) => c.outcome && !c.replay).map((c) => ({
        attempt: c.attempt,
        name: c.trainee ?? room.traineeName,
        score: c.decision === undefined ? null : c.decision + (c.review?.points ?? 0),
        // Only scams have one, so it waits for the questions.
        late: c.review ? (c.late ?? null) : null,
      })),
    };
  },
});

// Who is in the room. The names match what the presence component's React hook calls.
const presence = new Presence(components.presence);

export const heartbeat = mutation({
  args: { roomId: v.string(), userId: v.string(), sessionId: v.string(), interval: v.number() },
  handler: (ctx, { roomId, userId, sessionId, interval }) =>
    presence.heartbeat(ctx, roomId, userId.slice(0, 80), sessionId, interval),
});

export const list = query({
  args: { roomToken: v.string() },
  handler: (ctx, { roomToken }) => presence.list(ctx, roomToken),
});

export const disconnect = mutation({
  args: { sessionToken: v.string() },
  handler: (ctx, { sessionToken }) => presence.disconnect(ctx, sessionToken),
});
