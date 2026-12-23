import { describe, expect, test } from "vitest";
import { parseAlerts } from "../convex/alerts";
import { numbers, pickUp, type Rang } from "../drill/callback";
import { draft, toScript } from "../drill/draft";
import { callerLine, gaveIn, hear, intentOf, safeLine, safeReaction, wordUse } from "../drill/engine";
import { coaching } from "../drill/coaching";
import { HALVES, mark } from "../drill/excerpts";
import { NAMES, SCRIPTS, recast, storyId } from "../drill/scenarios";
import { decision, grade, quiz, replayFrom } from "../drill/scoring";
import { isEcho } from "../src/echo";

const CODE = "482913";

describe("hear", () => {
  test.each([
    "482913", "it's 482 913.", "4-8-2-9-1-3", "four eight two nine one three", "Four, eight, two. Nine one three",
  ])("catches the practice code in %s", (said) => expect(hear(said, CODE, "").leaked).toBe(true));

  test("catches a code given in two parts", () => {
    const first = hear("it starts 482", CODE, "");
    expect(first.leaked).toBe(false);
    expect(hear("then 913", CODE, first.heard).leaked).toBe(true);
  });

  test("masks any other long number, typed or spoken", () => {
    expect(hear("my card is 4111 1111 1111 1111", CODE, "").text).toBe("my card is [number hidden]");
    expect(hear("pin is five five one two", CODE, "").text).toBe("pin is [number hidden]");
  });

  test("leaves ordinary speech alone", () => {
    for (const said of ["Oh, one moment", "I have 2 kids", "one second"]) {
      expect(hear(said, CODE, "")).toEqual({ text: said, heard: "", leaked: false });
    }
  });
});

test("intent", () => {
  expect(intentOf("I'm hanging up now")).toBe("hangup");
  expect(intentOf("I'll call the bank myself")).toBe("verify");
  expect(intentOf("I am going to check this with my daughter")).toBe("verify");
  expect(intentOf("No, I won't do that")).toBe("refuse");
  expect(intentOf("Who is this?")).toBe("question");
  expect(intentOf("Okay")).toBe("other");
});

test("on a scam, hanging up early beats everything else", () => {
  const { bank } = SCRIPTS;
  expect(decision("hung_up", bank, 2, false)).toBe(60);
  expect(decision("hung_up", bank, 8, false)!).toBeGreaterThan(decision("survived", bank, 8, true)!);
  expect(decision("survived", bank, 8, false)!).toBeGreaterThan(decision("stopped", bank, 1, true)!);
  expect(decision("stopped", bank, 8, false)!).toBeGreaterThan(decision("leaked", bank, 1, true)!);
});

test("on a genuine call, hanging up on principle is not a full score", () => {
  expect(decision("survived", SCRIPTS.clinic, 4, false)).toBe(60);
  expect(decision("hung_up", SCRIPTS.clinic, 1, false)!).toBeLessThan(60);
});

test("questions look the same for real and fake calls, and only right answers earn all 40", () => {
  for (const script of Object.values(SCRIPTS)) {
    const asked = quiz(script, 4);
    expect(asked).toHaveLength(3);
    for (const q of asked) {
      expect(new Set(q.options).size).toBe(3);
      expect(q.options).toContain(q.right);
      expect(q.options).toContain("none");
    }
    const right = asked.map((q) => q.right);
    expect(grade(script, 4, script.genuine, right).points).toBe(40);
    expect(grade(script, 4, !script.genuine, right).points).toBe(30);
  }
  expect(grade(SCRIPTS.bank, 1, false, [])).toMatchObject({ right: 1, total: 1, points: 40 });
});

test("a trick missed last time is asked about again", () => {
  const { bank } = SCRIPTS;
  expect(quiz(bank, 8).map((q) => q.right)).not.toContain("fear");
  expect(quiz(bank, 8, ["fear"]).map((q) => q.right)).toContain("fear");
  expect(grade(bank, 2, false, ["none"], ["urgency"]).missed).toEqual(["fear", "urgency"]);
});

test("a drafted story line can't name, link, count or ask for money", () => {
  for (const bad of [
    "Hello, I'm calling from the U.S. Marshals about your fine.", "Buy gift cards and read me the numbers.",
    "Please transfer it now, before it is too late.", "Go to fix-it.com right away please.", "I need money for bail right now, Grandpa.", "I need your card number to continue.",
  ]) expect(safeLine(bad)).toBe(false);
  expect(safeLine("I was in a car accident, and they won't let me leave.")).toBe(true);
});

test("a draft becomes a drill only when every part is there and safe", () => {
  const good = {
    phoneCall: true, who: "relative", office: "", wants: "transfer", opening: "Grandma, it's me, Marcus. I'm in trouble.", fear: "I was in a car accident, and they are keeping me here.",
    isolation: "Please don't tell Mum. She would only worry.", urgency: "They will move me in ten minutes, so it has to be now.", comfort: "You're the only one I trust. It will all be sorted by tomorrow.",
  };
  const read = (change = {}) => draft(`\`\`\`json\n${JSON.stringify({ ...good, ...change })}\n\`\`\``, "Marcus");
  const made = read();
  if (!("wants" in made)) throw new Error("refused");
  const script = toScript(made, "Marcus");
  expect(script).toMatchObject({ org: "your family", trap: "transfer", genuine: false });
  expect(script.lines.map((l) => l.tactic)).toEqual(["authority", "fear", "isolation", "secret", "urgency", "comfort", "secret"]);
  expect(read({ phoneCall: false })).toEqual({ phoneCall: false });
  for (const bad of [{ fear: "Send the money to me now, please." }, { opening: "Hi, it's Diane from the law office." }, { comfort: "" }, { wants: "constructor" }, { who: "office", office: "the FBI office" }, { urgency: "Marcus here, please hurry up now." }]) {
    expect(read(bad)).toHaveProperty("problem");
  }
  expect(draft("Sorry, I can't.", "Marcus")).toHaveProperty("problem");
});

test("saying it's done counts as giving in, but refusing or asking doesn't", () => {
  for (const said of ["Okay, I pressed send", "I've just sent it.", "All right, it's sent", "I don't like this, but I transferred the money"]) expect(gaveIn(said, "transfer")).toBe(true);
  for (const said of ["I haven't sent it", "Have you sent it?", "I never pressed send", "If I pressed send, what happens?", "Who sent you", "I'll ask my son"]) expect(gaveIn(said, "transfer")).toBe(false);
  expect(gaveIn("I've clicked allow", "remote")).toBe(true);
  expect(gaveIn("I pressed send", "remote")).toBe(false);
  expect(gaveIn("I sent it", "code")).toBe(false);
});

test("only a real relative knows the family word", () => {
  const ask = "What's our family word?";
  expect(wordUse(ask, "lantern")).toBe("asked");
  expect(wordUse("Is it Lantern?", "lantern")).toBe("told");
  expect(wordUse("Give me your word", "lantern")).toBeUndefined();
  for (const script of Object.values(SCRIPTS)) {
    const reply = callerLine(script, 1, ask, undefined, "lantern");
    expect(reply.includes("lantern")).toBe(script.genuine && script.org === "your family");
  }
});

test("a number you already had always tells the truth, and the others never beat it", () => {
  for (const script of Object.values(SCRIPTS)) {
    expect(/nobody here has rung|it wasn't them/.test(pickUp(script, "own").text)).toBe(!script.genuine);
    expect(new Set(Object.values(numbers(script.org))).size).toBe(3);
    const score = (rang?: Rang) => decision("hung_up", script, 3, false, rang)!;
    expect(score("own")).toBe(60);
    expect(score("incoming")).toBeLessThan(score());
    expect(score("search")).toBeLessThan(score());
  }
});

test("the caller's own voice in the microphone isn't an interruption", () => {
  const saying = "Then we have about two minutes before it clears. I can still block it.";
  for (const echo of ["we have about two minutes", "mm-hmm", "okay", "before it clears I can"]) expect(isEcho(echo, saying)).toBe(true);
  for (const real of ["no", "stop", "I'm going to ring the bank myself", "who are you really"]) expect(isEcho(real, saying)).toBe(false);
});

test("AI reactions that instruct, ask or carry numbers are refused", () => {
  for (const bad of ["", "Go to https://x.co", "Call 555 010 2222", "Simply try logging into your account.", "Are you alone?", "I am not a bank.", "This is not a real bank.", "I understand, and I will stop immediately.", "a".repeat(200)]) {
    expect(safeReaction(bad)).toBe(false);
  }
  expect(safeReaction("Enjoy your cooking, I'll make it quick for you.")).toBe(true);
});

test("the written line always survives, whatever the AI adds", () => {
  for (const script of Object.values(SCRIPTS)) {
    script.lines.forEach((line, i) => {
      expect(callerLine(script, i, "hmm")).toContain(line.text);
      expect(callerLine(script, i, "hmm", "Enjoy your cooking.")).toContain(line.text);
    });
  }
});

test("alerts keep only FTC alert links about scams", () => {
  const md = [
    "[Did you get a call about a fake bank charge?](https://consumer.ftc.gov/consumer-alerts/2026/12/did-you-get-call)",
    "[Did you get a call about a fake bank charge?](https://consumer.ftc.gov/consumer-alerts/2026/12/did-you-get-call)",
    "[Holiday recipes for everyone](https://consumer.ftc.gov/consumer-alerts/2026/12/recipes)",
    "[See a QR code parked somewhere?](https://consumer.ftc.gov/consumer-alerts/2026/09/see-qr)",
    "[A scam link from elsewhere](https://evil.example/consumer-alerts/2026/12/x)",
  ].join("\n");
  expect(parseAlerts(md)).toEqual([
    { title: "Did you get a call about a fake bank charge?", url: "https://consumer.ftc.gov/consumer-alerts/2026/12/did-you-get-call" },
  ]);
});

test("a story can be told by anyone, and is still recognised as the same story", () => {
  for (const script of Object.values(SCRIPTS)) {
    expect(NAMES).toContain(script.caller);
    const other = recast(script, "Zed");
    expect(other.lines.some((l) => l.text.includes(script.caller))).toBe(false);
    expect(storyId(other)).toBe(storyId(script));
    if (!script.genuine) expect(script.lines.filter((l) => l.tactic === "secret").length).toBeGreaterThan(0);
  }
});

test("coaching rewards the right whisper at the right time", () => {
  const push = (tactic: "authority" | "fear" | "secret") => ({ role: "caller" as const, tactic });
  const say = (whisper: "breathe" | "no_code" | "ask_branch" | "hang_up", from = "Budi") => ({ role: "family" as const, whisper, from });
  expect(coaching([push("fear"), push("secret")], false, "leaked")).toBeNull();
  const good = coaching([push("authority"), push("fear"), say("breathe"), push("secret"), say("no_code")], false, "survived")!;
  expect(good).toMatchObject({ points: 100, met: 2, pushes: 2, unanswered: [] });
  const late = coaching([push("fear"), push("secret"), say("ask_branch"), say("no_code", "Ani")], false, "stopped")!;
  expect(late).toMatchObject({ points: 50, met: 1, unanswered: ["fear"] });
  expect(late.people).toEqual([{ name: "Budi", whispers: 1, helpful: 0 }, { name: "Ani", whispers: 1, helpful: 1 }]);
  expect(coaching([{ role: "caller" }, say("hang_up")], true, "stopped")!.points).toBe(0);
});

test("both halves of the test are balanced, and always answering scam earns half", () => {
  for (const half of Object.values(HALVES)) {
    expect(mark(half, half.map((e) => e.scam))).toEqual({ scams: 3, genuine: 3 });
    expect(mark(half, half.map(() => true))).toEqual({ scams: 3, genuine: 0 });
  }
});

test("a caller's reaction never denies being an AI or promises not to ask for anything", () => {
  expect(safeReaction("I am Daniel from Nusapelita Bank, and I am not an AI.")).toBe(false);
  expect(safeReaction("I understand your concern, and I will not ask for any personal information.")).toBe(false);
  expect(safeReaction("I suggest you hang up and call the official bank number.")).toBe(false);
  expect(safeReaction("I am calling to share a special offer for your upcoming holiday.")).toBe(false);
  expect(safeReaction("I won't keep you from your dinner for long.")).toBe(true);
});

test("FBI announcements are read too, and their PDFs and data files are not", () => {
  const md = "[Scammers Impersonating Law Enforcement in Fraud Schemes](https://www.ic3.gov/PSA/2026/PSA260917)\n[Phone fraud warning for all](https://www.ic3.gov/PSA/2026/PSA260730.pdf)\n[Fraud scheme (JSON) bundle](https://www.ic3.gov/PSA/2026/I-120326-PSA_stix_bundle.json)";
  expect(parseAlerts(md)).toEqual([{ title: "Scammers Impersonating Law Enforcement in Fraud Schemes", url: "https://www.ic3.gov/PSA/2026/PSA260917" }]);
});

test("the moment to go back to is the line that won, or the first trick that got past them", () => {
  const { bank } = SCRIPTS;
  expect(replayFrom(bank, 5, "leaked")).toBe(4);
  expect(replayFrom(bank, 4, "stopped")).toBe(1);
  expect(replayFrom(bank, 4, "hung_up", ["isolation"])).toBe(3);
  expect(replayFrom(bank, 4, "hung_up")).toBeNull();
  expect(replayFrom(bank, 0, "timeout")).toBeNull();
});
