// Natural voices for the caller, from AssemblyAI text-to-speech. Each line is spoken once, kept in
// Convex storage, and played by every screen. Without a key the browser's own voice reads instead.
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalAction, internalMutation, type MutationCtx } from "./_generated/server";
import { limits } from "./limits";

// Library voices only. Cloning a real person's voice has no place here.
const VOICES: Record<string, string> = {
  Daniel: "aai-peter", Maya: "aai-selena", Rina: "aai-kendra", Arif: "aai-gregorio",
  Victor: "aai-irwin", Helen: "aai-nancy", Marcus: "aai-ernest", Diane: "aai-darla",
  "Grandma Sari": "aai-charlotte",
};

/** Gives a message its voice, and returns roughly how long it takes to say, in milliseconds. */
export async function voiceLine(ctx: MutationCtx, messageId: Id<"messages">, roomId: Id<"rooms">, speaker: string, text: string) {
  const guess = Math.max(2000, text.length * 62);
  const voice = VOICES[speaker];
  if (!voice || !process.env.ASSEMBLYAI_API_KEY) return guess;
  const key = `${voice} ${text}`;
  const clip = await ctx.db.query("clips").withIndex("by_key", (q) => q.eq("key", key)).first();
  if (clip) {
    await ctx.db.patch(messageId, { clip: clip.storageId });
    return clip.ms;
  }
  if (!(await limits.limit(ctx, "speechPerRoom", { key: roomId })).ok || !(await limits.limit(ctx, "speech")).ok) return guess;
  await ctx.scheduler.runAfter(0, internal.speech.make, { messageId, voice, text });
  return guess + 1500;
}

export const make = internalAction({
  args: { messageId: v.id("messages"), voice: v.string(), text: v.string() },
  returns: v.null(),
  handler: async (ctx, { messageId, voice, text }) => {
    // Read the code out digit by digit, the way people do.
    const spoken = text.replace(/\b(\d)(\d)(\d) (\d)(\d)(\d)\b/, "$1-$2-$3, $4-$5-$6");
    const res = await fetch("https://tts.us.assemblyai.com/v1/speech", {
      method: "POST",
      headers: { Authorization: process.env.ASSEMBLYAI_API_KEY!, "Content-Type": "application/json" },
      body: JSON.stringify({ text: spoken, voice_id: voice, encoding: "mp3", stream: false }),
      signal: AbortSignal.timeout(8000),
    }).catch(() => null);
    if (!res?.ok) {
      console.warn("Text-to-speech failed:", res?.status ?? "no answer");
      return null;
    }
    const audio = await res.blob();
    const storageId = await ctx.storage.store(audio);
    // MP3 at a constant 64 kbit/s is 8 bytes a millisecond.
    await ctx.runMutation(internal.speech.attach, { messageId, key: `${voice} ${text}`, storageId, ms: Math.round(audio.size / 8) });
    return null;
  },
});

export const attach = internalMutation({
  args: { messageId: v.id("messages"), key: v.string(), storageId: v.id("_storage"), ms: v.number() },
  returns: v.null(),
  handler: async (ctx, { messageId, ...clip }) => {
    await ctx.db.insert("clips", clip);
    if (await ctx.db.get(messageId)) await ctx.db.patch(messageId, { clip: clip.storageId });
    return null;
  },
});

/** Some lines answer what a person said, so recordings go after a day, like the drills. */
export const cleanUp = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const old = await ctx.db.query("clips")
      .withIndex("by_creation_time", (q) => q.lt("_creationTime", Date.now() - 24 * 60 * 60 * 1000)).take(200);
    for (const clip of old) {
      await ctx.storage.delete(clip.storageId);
      await ctx.db.delete(clip._id);
    }
    if (old.length === 200) await ctx.scheduler.runAfter(0, internal.speech.cleanUp, {});
    return null;
  },
});
