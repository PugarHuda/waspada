import { v } from "convex/values";
import { internal } from "./_generated/api";
import { action } from "./_generated/server";
import { limits } from "./limits";

/** A one-minute AssemblyAI token, so the API key never reaches the browser. */
export const token = action({
  args: { code: v.string(), key: v.string() },
  returns: v.union(v.string(), v.null()),
  handler: async (ctx, args) => {
    const apiKey = process.env.ASSEMBLYAI_API_KEY;
    if (!apiKey) return null;
    await ctx.runQuery(internal.rooms.canUseVoice, args);
    if (!(await limits.limit(ctx, "voiceToken")).ok) return null;
    const res = await fetch("https://token.assemblyai.com/v1/token", {
      method: "POST",
      headers: { Authorization: apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({ product: "streaming", expires_in_seconds: 60 }),
    });
    if (!res.ok) {
      console.warn("AssemblyAI token failed:", res.status);
      return null;
    }
    return ((await res.json()) as { token: string }).token;
  },
});
