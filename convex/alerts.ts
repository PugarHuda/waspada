// Current phone-scam warnings from the FTC and the FBI, and the durable workflow that turns each one into a drill.
import { WorkflowManager, start } from "@convex-dev/workflow";
import { v } from "convex/values";
import { components, internal } from "./_generated/api";
import { internalAction, internalMutation, internalQuery, query } from "./_generated/server";
import { script, source } from "./schema";

const ABOUT_CALLS = /scam|impersonat|caller|phone|text|code|bank|fake|pretend|fraud|imposter/i;
// Scams that never ring anyone make no sense as a call.
const NOT_CALLS = /QR code|\btext scams?\b/i;

const SOURCES = [
  { page: "https://consumer.ftc.gov/phone-scams", most: 8 },
  { page: "https://www.ic3.gov/PSA", most: 4 },
];

/** Pulls alert links out of a scraped page. Only FTC alerts and FBI announcements get through. */
export function parseAlerts(markdown: string, most = 8): Array<{ title: string; url: string }> {
  const found = new Map<string, string>();
  const link = /(?<!!)\[([^\]\n]{12,160})\]\((https:\/\/(?:consumer\.ftc\.gov\/consumer-alerts\/\d{4}\/[^)\s"]+|www\.ic3\.gov\/PSA\/\d{4}\/PSA[\d-]+(?=\))))/g;
  for (const [, title, url] of markdown.matchAll(link)) {
    if (ABOUT_CALLS.test(title) && !NOT_CALLS.test(title) && !found.has(url)) found.set(url, title.replace(/[*_\\]/g, "").trim());
  }
  return [...found].slice(0, most).map(([url, title]) => ({ title, url }));
}

/** Reads one page as markdown with Firecrawl. */
export async function scrape(url: string): Promise<string> {
  const res = await fetch("https://api.firecrawl.dev/v2/scrape", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.FIRECRAWL_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ url, formats: ["markdown"], onlyMainContent: true }),
  });
  if (!res.ok) throw new Error(`Firecrawl returned ${res.status}`);
  return ((await res.json()) as { data?: { markdown?: string } }).data?.markdown ?? "";
}

// One at a time, so a day with many warnings stays inside the model's rate limit.
const workflow = new WorkflowManager(components.workflow, {
  workpoolOptions: { maxParallelism: 1, defaultRetryBehavior: { maxAttempts: 3, initialBackoffMs: 5000, base: 3 }, retryActionsByDefault: true },
});

const TRIES = 3;
/** Out of 1, from the Mastra scorer in stories.ts. Every question has to be a yes. */
const GOOD_ENOUGH = 1;

/** Read, write, check, judge, save. Each step is kept, so a failure or a deploy half way through picks up where it stopped. */
export const writeDrill = workflow
  .define({ args: { title: v.string(), url: v.string() }, returns: v.boolean() })
  .handler(async (step, { title, url }): Promise<boolean> => {
    const warning = await step.runAction(internal.alerts.read, { url });
    const caller = ["Victor", "Helen", "Marcus", "Diane"][url.length % 4];
    let problem = "";
    for (let i = 0; i < TRIES; i++) {
      const written = await step.runAction(internal.stories.write, { title, warning, caller, problem });
      if (written.notACall) break;
      if (!written.script) { problem = written.problem; continue; }
      const { score, reason } = await step.runAction(internal.stories.judge, { title, script: written.script });
      if (score >= GOOD_ENOUGH) {
        await step.runMutation(internal.alerts.saveStory, { url, script: { ...written.script, source: { title, url } } });
        return true;
      }
      problem = `An editor said: ${reason}`;
    }
    // No drill is better than one that makes no sense.
    await step.runMutation(internal.alerts.dropStory, { url });
    return false;
  });

/** One warning in full, without its links. */
export const read = internalAction({
  args: { url: v.string() },
  returns: v.string(),
  handler: async (_, { url }) => (await scrape(url)).replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").slice(0, 5000),
});

/** Runs daily from crons.ts. Any warning without a drill gets one written. */
export const refresh = internalAction({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    if (!process.env.FIRECRAWL_API_KEY) return 0;
    // One site being down, or changing its layout, shouldn't lose the other.
    const pages = await Promise.allSettled(SOURCES.map(async ({ page, most }) => parseAlerts(await scrape(page), most)));
    const alerts = pages.flatMap((p) => (p.status === "fulfilled" ? p.value : []));
    if (alerts.length === 0) return 0;
    const unwritten = await ctx.runMutation(internal.alerts.replace, { alerts });
    if (process.env.ASSEMBLYAI_API_KEY) for (const alert of unwritten) await start(ctx, internal.alerts.writeDrill, alert);
    return alerts.length;
  },
});

export const replace = internalMutation({
  args: { alerts: v.array(source) },
  returns: v.array(source),
  handler: async (ctx, { alerts }) => {
    for (const old of await ctx.db.query("alerts").take(50)) await ctx.db.delete(old._id);
    const unwritten = [];
    for (const alert of alerts) {
      await ctx.db.insert("alerts", { ...alert, fetchedAt: Date.now() });
      const story = await ctx.db.query("stories").withIndex("by_url", (q) => q.eq("url", alert.url)).first();
      if (!story) unwritten.push(alert);
    }
    return unwritten;
  },
});

export const saveStory = internalMutation({
  args: { url: v.string(), script },
  returns: v.null(),
  handler: async (ctx, { url, script }) => {
    const old = await ctx.db.query("stories").withIndex("by_url", (q) => q.eq("url", url)).first();
    if (old) await ctx.db.patch(old._id, { script });
    else await ctx.db.insert("stories", { url, script });
    return null;
  },
});

export const dropStory = internalMutation({
  args: { url: v.string() },
  returns: v.null(),
  handler: async (ctx, { url }) => {
    const old = await ctx.db.query("stories").withIndex("by_url", (q) => q.eq("url", url)).first();
    if (old) await ctx.db.delete(old._id);
    return null;
  },
});

export const listStories = internalQuery({
  args: {},
  returns: v.array(script),
  handler: async (ctx) => (await ctx.db.query("stories").order("desc").take(20)).map((s) => s.script),
});

export const latest = query({
  args: {},
  returns: v.array(source),
  handler: async (ctx) => (await ctx.db.query("alerts").take(4)).map(({ title, url }) => ({ title, url })),
});
