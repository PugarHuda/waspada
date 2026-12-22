import { v } from "convex/values";
import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";
import { internalMutation } from "./_generated/server";

const crons = cronJobs();
crons.interval("refresh scam alerts", { hours: 24 }, internal.alerts.refresh, {});
crons.interval("delete old drills", { hours: 1 }, internal.crons.cleanUp, {});
crons.interval("delete old recordings", { hours: 1 }, internal.speech.cleanUp, {});
export default crons;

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
    if (rooms.length === 10) await ctx.scheduler.runAfter(0, internal.crons.cleanUp, { olderThanMs });
    return null;
  },
});
