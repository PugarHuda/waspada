import { describe, expect, test } from "vitest";
import { parseAlerts } from "../convex/alertParser";
import { SCENARIOS, callerLine, hear, intentOf, safeReaction, score } from "../convex/engine";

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
  expect(intentOf("No, I won't do that")).toBe("refuse");
  expect(intentOf("Who is this?")).toBe("question");
  expect(intentOf("Okay")).toBe("other");
});

test("hanging up early always beats everything else", () => {
  expect(score("hung_up", 2, false)).toBe(100);
  expect(score("hung_up", 8, false)!).toBeGreaterThan(score("survived", 8, true)!);
  expect(score("survived", 8, false)!).toBeGreaterThan(score("stopped", 1, true)!);
  expect(score("stopped", 8, false)!).toBeGreaterThan(score("leaked", 1, true)!);
});

test("AI reactions that instruct, ask or carry numbers are refused", () => {
  for (const bad of ["", "Go to https://x.co", "Call 555 010 2222", "Simply try logging into your account.", "Are you alone?", "I am not a bank.", "This is not a real bank.", "a".repeat(200)]) {
    expect(safeReaction(bad)).toBe(false);
  }
  expect(safeReaction("Enjoy your cooking, I'll make it quick for you.")).toBe(true);
});

test("the written line always survives, whatever the AI adds", () => {
  for (const [id, s] of Object.entries(SCENARIOS)) {
    expect(s.lines).toHaveLength(8);
    s.lines.forEach((line, i) => {
      expect(callerLine(id, i, "hmm")).toContain(line.text);
      expect(callerLine(id, i, "hmm", "Enjoy your cooking.")).toContain(line.text);
    });
  }
});

test("alerts keep only FTC alert links about scams", () => {
  const md = [
    "[Did you get a call about a fake bank charge?](https://consumer.ftc.gov/consumer-alerts/2026/12/did-you-get-call)",
    "[Did you get a call about a fake bank charge?](https://consumer.ftc.gov/consumer-alerts/2026/12/did-you-get-call)",
    "[Holiday recipes for everyone](https://consumer.ftc.gov/consumer-alerts/2026/12/recipes)",
    "[A scam link from elsewhere](https://evil.example/consumer-alerts/2026/12/x)",
  ].join("\n");
  expect(parseAlerts(md)).toEqual([
    { title: "Did you get a call about a fake bank charge?", url: "https://consumer.ftc.gov/consumer-alerts/2026/12/did-you-get-call" },
  ]);
});
