import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction, internalMutation, query } from "./_generated/server";
import { parseAlerts } from "./alertParser";

const SOURCE = "https://consumer.ftc.gov/phone-scams";

/** Reads the FTC's phone scam alerts with Firecrawl. Runs daily from crons.ts. */
export const refresh = internalAction({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    const apiKey = process.env.FIRECRAWL_API_KEY;
    if (!apiKey) return 0;
    const res = await fetch("https://api.firecrawl.dev/v2/scrape", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ url: SOURCE, formats: ["markdown"], onlyMainContent: true }),
    });
    if (!res.ok) throw new Error(`Firecrawl returned ${res.status}`);
    const body = (await res.json()) as { data?: { markdown?: string } };
    const alerts = parseAlerts(body.data?.markdown ?? "");
    // Keep yesterday's list if the page layout changed and nothing matched.
    if (alerts.length > 0) await ctx.runMutation(internal.alerts.replace, { alerts });
    return alerts.length;
  },
});

export const replace = internalMutation({
  args: { alerts: v.array(v.object({ title: v.string(), url: v.string() })) },
  returns: v.null(),
  handler: async (ctx, { alerts }) => {
    for (const old of await ctx.db.query("alerts").take(50)) await ctx.db.delete(old._id);
    for (const alert of alerts) await ctx.db.insert("alerts", { ...alert, fetchedAt: Date.now() });
    return null;
  },
});

export const latest = query({
  args: {},
  returns: v.array(v.object({ title: v.string(), url: v.string() })),
  handler: async (ctx) =>
    (await ctx.db.query("alerts").take(4)).map(({ title, url }) => ({ title, url })),
});
