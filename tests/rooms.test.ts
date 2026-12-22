/// <reference types="vite/client" />
import rateLimiter from "@convex-dev/rate-limiter/test";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import schema from "../convex/schema";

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
  await t.mutation(api.rooms.start, { code, key });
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
  await t.mutation(api.rooms.say, { code, key, text: `it is ${secret}` });
  expect((await t.query(api.rooms.view, { code }))!.call).toMatchObject({ outcome: "leaked", score: 10 });
});

test("a watcher can stop the call but can't speak or hang up", async () => {
  const t = setup();
  const { code } = await liveRoom(t);
  await expect(t.mutation(api.rooms.say, { code, key: "guess", text: "hi" })).rejects.toThrow();
  await expect(t.mutation(api.rooms.hangUp, { code, key: "guess" })).rejects.toThrow();
  await t.mutation(api.rooms.stop, { code, name: "Budi" });
  expect((await t.query(api.rooms.view, { code }))!.call).toMatchObject({ outcome: "stopped", stoppedBy: "Budi" });
});

test("a call runs through all eight lines, then the second uses another story", async () => {
  const t = setup();
  const { code, key } = await liveRoom(t);
  for (let i = 0; i < 8; i++) {
    await t.mutation(api.rooms.say, { code, key, text: "Hmm" });
    vi.advanceTimersByTime(1200);
    await t.finishInProgressScheduledFunctions();
  }
  const first = (await t.query(api.rooms.view, { code }))!.call!;
  expect(first.outcome).toBe("survived");
  expect(first.messages.filter((m) => m.role === "caller")).toHaveLength(8);
  await t.mutation(api.rooms.start, { code, key });
  const second = (await t.query(api.rooms.view, { code }))!;
  expect(second.call).toMatchObject({ attempt: 2, caller: "Maya" });
  expect(second.history).toHaveLength(1);
});

test("a late AI line never doubles up the script", async () => {
  const t = setup();
  const { code } = await liveRoom(t);
  const callId = (await t.query(api.rooms.view, { code }))!.call!.id;
  await t.mutation(internal.rooms.deliver, { callId, index: 0, reaction: "late" });
  expect((await t.query(api.rooms.view, { code }))!.call!.messages).toHaveLength(1);
});

test("the demo leaks unless someone stops it", async () => {
  const t = setup();
  const code = await t.mutation(api.rooms.createDemo, {});
  for (let i = 0; i < 14; i++) { vi.advanceTimersByTime(4300); await t.finishInProgressScheduledFunctions(); }
  expect((await t.query(api.rooms.view, { code }))!.call!.outcome).toBe("leaked");
});

test("old drills are deleted with everything said in them", async () => {
  const t = setup();
  const { code, key } = await liveRoom(t);
  await t.mutation(api.rooms.hangUp, { code, key });
  vi.advanceTimersByTime(25 * 60 * 60 * 1000);
  await t.mutation(internal.rooms.cleanUp, {});
  expect(await t.query(api.rooms.view, { code })).toBeNull();
  expect(await t.run((ctx) => ctx.db.query("messages").collect())).toHaveLength(0);
});
