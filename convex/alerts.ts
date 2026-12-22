// Current phone-scam warnings from the US Federal Trade Commission, and the drills written from them.
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction, internalMutation, internalQuery, query } from "./_generated/server";
import { script, source } from "./schema";

const ABOUT_CALLS = /scam|impersonat|caller|phone|text|code|bank|fake|pretend|fraud|imposter/i;
// Scams that never ring anyone make no sense as a call.
const NOT_CALLS = /QR code|\btext scams?\b/i;

/** Pulls alert links out of the scraped page. Only FTC alert pages get through. */
export function parseAlerts(markdown: string): Array<{ title: string; url: string }> {
  const found = new Map<string, string>();
  const link = /(?<!!)\[([^\]\n]{12,160})\]\((https:\/\/consumer\.ftc\.gov\/consumer-alerts\/\d{4}\/[^)\s"]+)/g;
  for (const [, title, url] of markdown.matchAll(link)) {
    if (ABOUT_CALLS.test(title) && !NOT_CALLS.test(title) && !found.has(url)) found.set(url, title.replace(/[*_\\]/g, "").trim());
  }
  return [...found].slice(0, 8).map(([url, title]) => ({ title, url }));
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

/** Runs daily from crons.ts. Any warning without a drill gets one written. */
export const refresh = internalAction({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    if (!process.env.FIRECRAWL_API_KEY) return 0;
    const alerts = parseAlerts(await scrape("https://consumer.ftc.gov/phone-scams"));
    // Keep yesterday's list if the page layout changed and nothing matched.
    if (alerts.length === 0) return 0;
    const unwritten = await ctx.runMutation(internal.alerts.replace, { alerts });
    for (const [i, alert] of unwritten.entries()) {
      await ctx.scheduler.runAfter(i * 60_000, internal.stories.write, alert);
    }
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
