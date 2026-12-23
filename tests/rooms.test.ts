/// <reference types="vite/client" />
import rateLimiter from "@convex-dev/rate-limiter/test";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import schema from "../convex/schema";
import { SCRIPTS } from "../drill/scenarios";

const modules = import.meta.glob("../convex/**/*.*s");

function setup() {
  const t = convexTest(schema, modules);
  rateLimiter.register(t);
  return t;
}
beforeEach(() => { vi.useFakeTimers(); vi.stubEnv("ASSEMBLYAI_API_KEY", ""); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

async function liveRoom(t: ReturnType<typeof setup>) {
  const { code, traineeKey: key } = await t.mutation(api.rooms.create, { name: "Sari" });
  await t.mutation(api.calls.start, { code, key });
  vi.advanceTimersByTime(1300);
  await t.finishInProgressScheduledFunctions();
  return { code, key };
}

test("the code is shown to the trainee and hidden from watchers", async () => {
  const t = setup();
  const { code, key } = await liveRoom(t);
  expect((await t.query(api.rooms.view, { code, key }))!.call!.practiceCode).toMatch(/^\d{6}$/);
  const watcher = await t.query(api.rooms.view, { code });
  expect(watcher!.isTrainee).toBe(false);
  expect(watcher!.call!.practiceCode).toBeNull();
  expect(watcher!.call!.messages[0].tactic).toBe("authority");
  expect((await t.query(api.rooms.view, { code, key }))!.call!.messages[0].tactic).toBeNull();
  expect(JSON.stringify(watcher)).not.toContain(key);
});

test("reading the code out ends the call", async () => {
  const t = setup();
  const { code, key } = await liveRoom(t);
  const secret = (await t.query(api.rooms.view, { code, key }))!.call!.practiceCode!;
  await t.mutation(api.calls.say, { code, key, text: `it is ${secret}` });
  expect((await t.query(api.rooms.view, { code }))!.call).toMatchObject({ outcome: "leaked", decision: 6 });
});

test("a watcher can stop the call but can't speak or hang up", async () => {
  const t = setup();
  const { code } = await liveRoom(t);
  await expect(t.mutation(api.calls.say, { code, key: "guess", text: "hi" })).rejects.toThrow();
  await expect(t.mutation(api.calls.hangUp, { code, key: "guess" })).rejects.toThrow();
  await t.mutation(api.coach.stop, { code, name: "Budi" });
  expect((await t.query(api.rooms.view, { code }))!.call).toMatchObject({ outcome: "stopped", stoppedBy: "Budi" });
});

test("a call runs through all eight lines, then another can start", async () => {
  const t = setup();
  const { code, key } = await liveRoom(t);
  for (let i = 0; i < 8; i++) {
    await t.mutation(api.calls.say, { code, key, text: "Hmm" });
    vi.advanceTimersByTime(1200);
    await t.finishInProgressScheduledFunctions();
  }
  const first = (await t.query(api.rooms.view, { code }))!.call!;
  expect(first.outcome).toBe("survived");
  expect(first.messages.filter((m) => m.role === "caller")).toHaveLength(8);
  await t.mutation(api.calls.start, { code, key });
  const second = (await t.query(api.rooms.view, { code }))!;
  expect(second.call!.attempt).toBe(2);
  expect(second.call!.id).not.toBe(first.id);
  expect(second.history).toHaveLength(1);
});

test("a late AI line never doubles up the script", async () => {
  const t = setup();
  const { code } = await liveRoom(t);
  const callId = (await t.query(api.rooms.view, { code }))!.call!.id;
  await t.mutation(internal.calls.deliver, { callId, index: 0, reaction: "late" });
  expect((await t.query(api.rooms.view, { code }))!.call!.messages).toHaveLength(1);
});

test("the demo leaks unless someone stops it", async () => {
  const t = setup();
  expect((await playDemo(t, await t.mutation(api.rooms.createDemo, {}))).outcome).toBe("leaked");
});

async function playDemo(t: ReturnType<typeof setup>, code: string, whisper?: "hang_up" | "no_code" | "call_back") {
  for (let i = 0; i < 45; i++) {
    if (whisper && i === 3) await t.mutation(api.coach.send, { code, name: "Budi", whisper });
    vi.advanceTimersByTime(4900);
    await t.finishInProgressScheduledFunctions();
  }
  return (await t.query(api.rooms.view, { code }))!.call!;
}

test("in the demo, a whisper changes how it ends", async () => {
  const t = setup();
  const told = async (whisper: "hang_up" | "no_code" | "call_back") => playDemo(t, await t.mutation(api.rooms.createDemo, {}), whisper);
  expect((await told("hang_up")).outcome).toBe("hung_up");
  expect((await told("no_code")).outcome).toBe("survived");
  const rang = await told("call_back");
  expect(rang).toMatchObject({ outcome: "hung_up", rang: "own" });
  expect(rang.messages.at(-1)).toMatchObject({ role: "desk", text: expect.stringContaining("nobody here has rung you") });
});

test("whispers reach the person on the phone, not the caller's script", async () => {
  const t = setup();
  const { code, key } = await liveRoom(t);
  await t.mutation(api.coach.send, { code, name: "Budi", whisper: "ask_branch" });
  await t.mutation(api.coach.send, { code, name: "Budi", whisper: "ask_branch" });
  const family = (await t.query(api.rooms.view, { code, key }))!.call!.messages.filter((m) => m.role === "family");
  expect(family).toHaveLength(1);
  expect(family[0].from).toBe("Budi");
  await t.mutation(api.calls.say, { code, key, text: "Okay" });
  vi.advanceTimersByTime(1200);
  await t.finishInProgressScheduledFunctions();
  const last = (await t.query(api.rooms.view, { code }))!.call!.messages.at(-1)!;
  expect(last).toMatchObject({ role: "caller", tactic: "fear" });
});

test("the answers stay hidden until the questions are answered, once, by the right person", async () => {
  const t = setup();
  const { code, key } = await liveRoom(t);
  await t.mutation(api.calls.say, { code, key, text: "Okay" });
  vi.advanceTimersByTime(1200);
  await t.finishInProgressScheduledFunctions();
  await t.mutation(api.calls.hangUp, { code, key });
  const before = (await t.query(api.rooms.view, { code, key }))!.call!;
  expect(before.genuine).toBeNull();
  expect(before.messages.every((m) => m.tactic === null)).toBe(true);
  expect(before.questions).toHaveLength(1);
  await expect(t.mutation(api.coach.answer, { code, saidGenuine: false, picks: ["fear"] })).rejects.toThrow();
  await t.mutation(api.coach.answer, { code, key, saidGenuine: false, picks: ["fear"] });
  await t.mutation(api.coach.answer, { code, key, saidGenuine: true, picks: ["none"] });
  const after = (await t.query(api.rooms.view, { code, key }))!;
  expect(after.call).toMatchObject({ genuine: false, review: { right: 2, total: 2, points: 40 }, questions: null });
  expect(after.history).toEqual([{ attempt: 1, late: 0, name: "Sari", score: 100 }]);
});

test("a genuine caller turns up at least once in every four calls", async () => {
  const t = setup();
  const { code, key } = await liveRoom(t);
  for (let i = 0; i < 9; i++) {
    await t.mutation(api.calls.hangUp, { code, key });
    await t.mutation(api.calls.start, { code, key });
  }
  const genuine = await t.run(async (ctx) => (await ctx.db.query("calls").collect()).map((c) => c.script.genuine));
  expect(genuine[0]).toBe(false);
  for (let i = 0; i + 4 <= genuine.length; i++) expect(genuine.slice(i, i + 4)).toContain(true);
});

test("someone else can take the phone, but only between turns", async () => {
  const t = setup();
  const { code, key } = await liveRoom(t);
  const take = () => t.mutation(api.coach.takeTurn, { code, name: "Budi" });
  await expect(take()).rejects.toThrow();
  await t.mutation(api.calls.hangUp, { code, key });
  await expect(take()).rejects.toThrow();
  await t.mutation(api.coach.answer, { code, key, saidGenuine: false, picks: [] });
  const next = await take();
  await expect(t.mutation(api.calls.start, { code, key })).rejects.toThrow();
  await t.mutation(api.calls.start, { code, key: next });
  const room = (await t.query(api.rooms.view, { code, key: next }))!;
  expect(room).toMatchObject({ isTrainee: true, traineeName: "Budi", history: [{ name: "Sari", score: 100 }] });
});

test("a line is spoken once, then reused, and recordings are deleted after a day", async () => {
  vi.stubEnv("ASSEMBLYAI_API_KEY", "test");
  const tts = vi.fn(async () => new Response(new Uint8Array(16000)));
  vi.stubGlobal("fetch", tts);
  const t = setup();
  for (let i = 0; i < 2; i++) {
    const { code, key } = await liveRoom(t);
    vi.advanceTimersByTime(10);
    await t.finishInProgressScheduledFunctions();
    expect((await t.query(api.rooms.view, { code, key }))!.call!.messages[0].audio).toBeTruthy();
  }
  expect(tts).toHaveBeenCalledTimes(1);
  expect(await t.run((ctx) => ctx.db.query("clips").first())).toMatchObject({ ms: 2000 });
  vi.advanceTimersByTime(25 * 60 * 60 * 1000);
  await t.mutation(internal.speech.cleanUp, {});
  expect(await t.run((ctx) => ctx.db.query("clips").collect())).toHaveLength(0);
  vi.unstubAllGlobals();
});

test("pressing send loses the call, but only when money is what they're after", async () => {
  const t = setup();
  const { code, key } = await liveRoom(t);
  await t.mutation(api.calls.giveIn, { code, key });
  expect((await t.query(api.rooms.view, { code }))!.call!.outcome).toBeNull();
  await t.run(async (ctx) => { for (const c of await ctx.db.query("calls").collect()) await ctx.db.patch(c._id, { trap: "transfer" }); });
  await expect(t.mutation(api.calls.giveIn, { code, key: "someone else" })).rejects.toThrow();
  await t.mutation(api.calls.giveIn, { code, key });
  expect((await t.query(api.rooms.view, { code }))!.call).toMatchObject({ outcome: "leaked", decision: 6, trap: "transfer" });
});

test("the test needs two drills between its halves, and hides averages from too few people", async () => {
  const t = setup();
  const key = await t.mutation(api.study.begin, {});
  const saidScam = Array<boolean>(6).fill(true);
  const first = (await t.query(api.study.progress, { key }))!.calls!;
  await t.mutation(api.study.submit, { key, saidScam });
  expect(await t.query(api.study.progress, { key })).toMatchObject({ calls: null, before: null });
  await expect(t.mutation(api.study.submit, { key, saidScam })).rejects.toThrow();
  const { code, traineeKey } = await t.mutation(api.study.practise, { key, name: "Sari" });
  for (let i = 0; i < 2; i++) {
    await t.mutation(api.calls.start, { code, key: traineeKey });
    vi.advanceTimersByTime(1300);
    await t.finishInProgressScheduledFunctions();
    await t.mutation(api.calls.hangUp, { code, key: traineeKey });
    await t.mutation(api.coach.answer, { code, key: traineeKey, saidGenuine: false, picks: [] });
  }
  const second = (await t.query(api.study.progress, { key }))!.calls!;
  expect(second.some((c) => first.some((f) => f.clip === c.clip))).toBe(false);
  await t.mutation(api.study.submit, { key, saidScam });
  expect(await t.query(api.study.progress, { key })).toMatchObject({ before: { scams: 3, genuine: 0 }, after: { scams: 3, genuine: 0 } });
  expect(await t.query(api.study.results, {})).toEqual({ people: 1, needed: 5, before: null, after: null });
});

test("hanging up before the caller speaks scores nothing", async () => {
  const t = setup();
  const { code, traineeKey: key } = await t.mutation(api.rooms.create, { name: "Sari" });
  await t.mutation(api.calls.start, { code, key });
  await t.mutation(api.calls.hangUp, { code, key });
  expect((await t.query(api.rooms.view, { code, key }))!.call).toMatchObject({ outcome: "timeout", decision: null, questions: null });
});

test("old drills are deleted with everything said in them", async () => {
  const t = setup();
  const { code, key } = await liveRoom(t);
  await t.mutation(api.calls.hangUp, { code, key });
  vi.advanceTimersByTime(25 * 60 * 60 * 1000);
  await t.mutation(internal.crons.cleanUp, {});
  expect(await t.query(api.rooms.view, { code })).toBeNull();
  expect(await t.run((ctx) => ctx.db.query("messages").collect())).toHaveLength(0);
});

test("ringing back ends the call, and only the person on the phone can do it", async () => {
  const t = setup();
  const { code, key } = await liveRoom(t);
  await expect(t.mutation(api.calls.callBack, { code, key: "guess", to: "own" })).rejects.toThrow();
  await t.mutation(api.calls.callBack, { code, key, to: "incoming" });
  await t.mutation(api.calls.callBack, { code, key, to: "own" });
  const { call } = (await t.query(api.rooms.view, { code, key }))!;
  expect(call).toMatchObject({ outcome: "hung_up", rang: "incoming", decision: 36, genuine: null });
  expect(call!.messages.filter((m) => m.role === "desk")).toHaveLength(1);
});

test("a caller fills a silence, then carries on, and a reply stops that", async () => {
  const t = setup();
  const { code, key } = await liveRoom(t);
  const wait = async (ms: number) => { vi.advanceTimersByTime(ms); await t.finishInProgressScheduledFunctions(); };
  const texts = async () => (await t.query(api.rooms.view, { code }))!.call!.messages.map((m) => m.text);
  await t.mutation(api.calls.say, { code, key, text: "Yes?" });
  await wait(1200);
  await wait(15_000);
  expect(await texts()).toHaveLength(3);
  await wait(20_000);
  expect((await texts()).at(-1)).toContain("still there");
  await wait(16_000);
  await wait(10);
  expect((await texts()).at(-1)).toContain("two minutes");
  for (let i = 0; i < 40; i++) await wait(9000);
  expect((await t.query(api.rooms.view, { code }))!.call!.outcome).toMatch(/survived|timeout/);
});

test("the family word is asked for, or given away, and the score knows which", async () => {
  const t = setup();
  const { code, key } = await liveRoom(t);
  const { niece } = SCRIPTS;
  await t.run(async (ctx) => {
    for (const c of await ctx.db.query("calls").collect()) await ctx.db.patch(c._id, { script: niece });
    for (const r of await ctx.db.query("rooms").collect()) await ctx.db.patch(r._id, { word: "lantern" });
  });
  await t.mutation(api.calls.say, { code, key, text: "What's our family word?" });
  vi.advanceTimersByTime(1200);
  await t.finishInProgressScheduledFunctions();
  let call = (await t.query(api.rooms.view, { code, key }))!.call!;
  expect(call.wordUse).toBe("asked");
  expect(call.messages.at(-1)!.text).toMatch(/^It's lantern/);
  await t.mutation(api.calls.say, { code, key, text: "Yes, lantern" });
  call = (await t.query(api.rooms.view, { code, key }))!.call!;
  expect(call.wordUse).toBe("told");
});

test("what the browser remembers is asked about again in a new room", async () => {
  const t = setup();
  const { code, traineeKey: key } = await t.mutation(api.rooms.create, { name: "Sari" });
  await t.mutation(api.calls.start, { code, key, missed: ["fear"] });
  expect(await t.run(async (ctx) => (await ctx.db.query("calls").first())!.focus)).toEqual(["fear"]);
});

test("after losing, the same moment can be tried again, and that try is never scored", async () => {
  const t = setup();
  const { code, key } = await liveRoom(t);
  const view = async () => (await t.query(api.rooms.view, { code, key }))!;
  await t.mutation(api.calls.say, { code, key, text: "Hmm" });
  vi.advanceTimersByTime(1200);
  await t.finishInProgressScheduledFunctions();
  await t.mutation(api.calls.say, { code, key, text: (await view()).call!.practiceCode! });
  const lost = (await view()).call!;
  // Not before the questions, because the answers would be lost.
  await t.mutation(api.calls.replay, { code, key });
  expect((await view()).call!.id).toBe(lost.id);
  await t.mutation(api.coach.answer, { code, key, saidGenuine: false, picks: lost.questions!.map(() => "none" as const) });
  await expect(t.mutation(api.calls.replay, { code, key: "guess" })).rejects.toThrow();
  await t.mutation(api.calls.replay, { code, key });
  vi.advanceTimersByTime(1300);
  await t.finishInProgressScheduledFunctions();
  const again = (await view()).call!;
  expect(again.id).not.toBe(lost.id);
  expect(again.messages.map((m) => m.text)).toEqual([SCRIPTS.bank.lines[1].text]);
  await t.mutation(api.calls.hangUp, { code, key });
  const after = await view();
  expect(after.call).toMatchObject({ outcome: "hung_up", decision: null, replay: true, genuine: false, questions: null });
  expect(after.history).toHaveLength(1);
  await t.mutation(api.calls.start, { code, key });
  expect((await view()).call).toMatchObject({ attempt: 2, replay: false });
});

test("a surprise call rings once, gives up, and can be called off", async () => {
  const t = setup();
  const { code, traineeKey: key } = await t.mutation(api.rooms.create, { name: "Sari" });
  const phone = async () => (await t.query(api.rooms.view, { code }))!.phone;
  const wait = async (ms: number) => { vi.advanceTimersByTime(ms); await t.finishInProgressScheduledFunctions(); };
  await expect(t.mutation(api.calls.surprise, { code, key: "guess", minutes: 10 })).rejects.toThrow();
  await t.mutation(api.calls.surprise, { code, key, minutes: 10 });
  expect(await phone()).toBe("expecting");
  await t.mutation(api.calls.surprise, { code, key, minutes: 0 });
  await wait(600_000);
  expect(await phone()).toBe("quiet");
  await t.mutation(api.calls.surprise, { code, key, minutes: 10 });
  await wait(600_000);
  expect(await phone()).toBe("ringing");
  await wait(46_000);
  expect(await phone()).toBe("quiet");
  await t.mutation(api.calls.surprise, { code, key, minutes: 10 });
  await wait(600_000);
  await t.mutation(api.calls.start, { code, key });
  expect(await phone()).toBe("quiet");
  expect((await t.query(api.rooms.view, { code }))!.call!.outcome).toBeNull();
});

test("a relative can play the caller, with written lines only", async () => {
  const t = setup();
  const { code, traineeKey: key } = await t.mutation(api.rooms.create, { name: "Sari" });
  const wait = async (ms: number) => { vi.advanceTimersByTime(ms); await t.finishInProgressScheduledFunctions(); };
  const actor = await t.mutation(api.coach.playCaller, { code, name: "Maya" });
  await expect(t.mutation(api.coach.playCaller, { code, name: "Tom" })).rejects.toThrow();
  await t.mutation(api.calls.start, { code, key });
  // Dealt at random, so fix it to a scam here.
  await t.run(async (ctx) => ctx.db.patch((await ctx.db.query("calls").first())!._id, { script: SCRIPTS.bank }));
  await wait(1300);
  const see = async (as?: string) => (await t.query(api.rooms.view, { code, key: as }))!.call!;
  expect((await see(key)).choices).toBeNull();
  expect((await see()).choices).toBeNull();
  const choices = (await see(actor)).choices!;
  expect(choices.map((c) => c.tactic)).toEqual(["fear", "urgency", "isolation", "secret", "comfort"]);
  // Not before the person has answered, and never with someone else's key.
  await t.mutation(api.calls.choose, { code, key: actor, line: choices[2].line });
  await wait(100);
  expect((await see()).messages).toHaveLength(1);
  await expect(t.mutation(api.calls.choose, { code, key, line: 1 })).rejects.toThrow();
  await t.mutation(api.calls.say, { code, key, text: "Hmm" });
  await t.mutation(api.calls.choose, { code, key: actor, line: choices[2].line });
  await wait(100);
  expect((await see()).messages.at(-1)).toMatchObject({ role: "caller", tactic: "isolation", text: SCRIPTS.bank.lines[3].text });
  // Left alone, the caller carries on.
  await t.mutation(api.calls.say, { code, key, text: "Hmm" });
  await wait(15_100);
  expect((await see()).messages.at(-1)).toMatchObject({ role: "caller", tactic: "fear" });
  await t.mutation(api.calls.hangUp, { code, key });
  const { questions, late } = await see(key);
  expect(late).toBeNull();
  await t.mutation(api.coach.answer, { code, key, saidGenuine: false, picks: questions!.map(() => "none" as const) });
  const room = (await t.query(api.rooms.view, { code, key }))!;
  // From the first trick after the introduction.
  expect(room.call!.late).toBeGreaterThanOrEqual(15);
  expect(room.history[0].late).toBe(room.call!.late);
  expect(room.actor).toBeNull();
});
