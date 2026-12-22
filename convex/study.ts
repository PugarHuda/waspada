// Does practising help? Six short calls before, at least two drills, six different ones after.
import { ConvexError, v } from "convex/values";
import { HALVES, mark as score } from "../drill/excerpts";
import type { Doc } from "./_generated/dataModel";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { limits } from "./limits";
import { cleanName, insertRoom } from "./model";
import { mark } from "./schema";

const DRILLS_NEEDED = 2;
const ENOUGH_PEOPLE = 5;

const byKey = (ctx: QueryCtx, key: string) => ctx.db.query("studies").withIndex("by_key", (q) => q.eq("key", key)).unique();

/** Which half comes first is random, so a harder half can't pass for progress. */
const letter = (study: Doc<"studies">) => (study.before ? (study.first === "A" ? "B" : "A") : study.first);

async function drillsDone(ctx: QueryCtx, study: Doc<"studies">) {
  if (!study.roomId) return 0;
  const calls = await ctx.db.query("calls").withIndex("by_room", (q) => q.eq("roomId", study.roomId!)).take(20);
  return calls.filter((c) => c.review).length;
}

export const begin = mutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    if (!(await limits.limit(ctx, "createRoom")).ok) throw new ConvexError("A lot of people are starting right now. Try again in a minute.");
    const key = crypto.randomUUID();
    await ctx.db.insert("studies", { key, first: crypto.getRandomValues(new Uint8Array(1))[0] % 2 ? "A" : "B" });
    return key;
  },
});

export const progress = query({
  args: { key: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      calls: v.union(v.null(), v.array(v.object({ text: v.string(), clip: v.string() }))),
      drills: v.number(), drillsNeeded: v.number(),
      before: v.union(mark, v.null()), after: v.union(mark, v.null()),
    }),
  ),
  handler: async (ctx, { key }) => {
    const study = await byKey(ctx, key);
    if (!study) return null;
    const drills = await drillsDone(ctx, study);
    const answering = !study.after && (!study.before || drills >= DRILLS_NEEDED);
    return {
      calls: answering ? HALVES[letter(study)].map((e, i) => ({ text: e.text, clip: `${letter(study)}${i + 1}` })) : null,
      drills, drillsNeeded: DRILLS_NEEDED,
      // The first score stays hidden until the end, so it can't steer the practice.
      before: study.after ? study.before! : null,
      after: study.after ?? null,
    };
  },
});

export const submit = mutation({
  args: { key: v.string(), saidScam: v.array(v.boolean()) },
  returns: v.null(),
  handler: async (ctx, { key, saidScam }) => {
    const study = await byKey(ctx, key);
    if (!study || study.after) return null;
    const excerpts = HALVES[letter(study)];
    if (saidScam.length !== excerpts.length) throw new ConvexError("Answer all six first.");
    if (study.before && (await drillsDone(ctx, study)) < DRILLS_NEEDED) throw new ConvexError("Take your practice calls first.");
    await ctx.db.patch(study._id, { [study.before ? "after" : "before"]: score(excerpts, saidScam) });
    return null;
  },
});

export const practise = mutation({
  args: { key: v.string(), name: v.string() },
  returns: v.object({ code: v.string(), traineeKey: v.string() }),
  handler: async (ctx, { key, name }) => {
    const study = await byKey(ctx, key);
    if (!study?.before) throw new ConvexError("Do the first six calls before practising.");
    const { roomId, code, traineeKey } = await insertRoom(ctx, cleanName(name, "Someone"), false);
    await ctx.db.patch(study._id, { roomId });
    return { code, traineeKey };
  },
});

/** Averages out of six. Withheld until enough people have finished to mean anything. */
export const results = query({
  args: {},
  returns: v.object({ people: v.number(), needed: v.number(), before: v.union(mark, v.null()), after: v.union(mark, v.null()) }),
  handler: async (ctx) => {
    const done = (await ctx.db.query("studies").order("desc").take(500)).filter((s) => s.after);
    const mean = (when: "before" | "after") => {
      const avg = (kind: "scams" | "genuine") => done.reduce((n, s) => n + s[when]![kind], 0) / done.length;
      return done.length < ENOUGH_PEOPLE ? null : { scams: avg("scams"), genuine: avg("genuine") };
    };
    return { people: done.length, needed: ENOUGH_PEOPLE, before: mean("before"), after: mean("after") };
  },
});
