import { useMutation } from "convex/react";
import { useState } from "react";
import { api } from "../convex/_generated/api";
import { Problem, message, type Room } from "./shared";

/** Lets someone who was watching answer the next call, so the helper and the helped swap places. */
export function TakeTurn({ room, me, took }: { room: Room; me: string; took: (key: string) => void }) {
  const take = useMutation(api.coach.takeTurn);
  const [name, setName] = useState(me.startsWith("Family ") ? "" : me);
  const [error, setError] = useState("");
  return (
    <form onSubmit={(e) => {
      e.preventDefault();
      take({ code: room.code, name }).then(took, (err) => setError(message(err)));
    }}>
      <p>{room.traineeName} can take another call, or you can swap places.</p>
      <label htmlFor="turn">Your name</label>
      <div className="row">
        <input id="turn" value={name} onChange={(e) => setName(e.target.value)} maxLength={24} autoComplete="off" required />
        <button className="primary">I’ll take the next call</button>
      </div>
      <Problem text={error} />
    </form>
  );
}

const stamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d+/g, "");

/** What to do once the call is over: tell the family, come back in a month, agree on a word. */
export function NextSteps({ room, score }: { room: Room; score: number | null }) {
  const [note, setNote] = useState("");
  const share = async () => {
    const text = `${room.traineeName} scored ${score} of 100 on a practice scam call. Can you beat it?`;
    const url = location.origin;
    // Dismissing the share sheet isn't a failure.
    if (navigator.share && matchMedia("(pointer: coarse)").matches) return navigator.share({ text, url }).catch(() => {});
    try { await navigator.clipboard.writeText(`${text} ${url}`); setNote("Result copied. Paste it in the family chat."); }
    catch { setNote(`${text} ${url}`); }
  };
  const remind = () => {
    // Wider gaps each time: practice that is spread out is forgotten more slowly.
    const event = [
      "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Waspada//EN",
      ...[1, 7, 30, 90].flatMap((days) => [
        "BEGIN:VEVENT", `UID:${crypto.randomUUID()}@waspada`, `DTSTAMP:${stamp(new Date())}`,
        `DTSTART:${stamp(new Date(Date.now() + days * 24 * 60 * 60 * 1000))}`, "DURATION:PT10M",
        "SUMMARY:Practise a scam call with the family", `DESCRIPTION:${location.origin}`, "END:VEVENT",
      ]),
      "END:VCALENDAR",
    ].join("\r\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([event], { type: "text/calendar" }));
    link.download = "waspada-practice.ics";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    setNote("Open the downloaded file to add reminders for tomorrow, next week, next month and three months from now.");
  };
  const testing = sessionStorage.getItem("waspada:test-room") === room.code;
  return (
    <div className="next">
      {testing && <p><a href="#/test">Back to the test</a> once you’ve taken two practice calls.</p>}
      <p><strong>Before you go:</strong> agree on a family word. If a relative calls in trouble, ask for it. Say it out loud, don’t type it here. <a href="#/card">Print a card for the fridge</a>.</p>
      <div className="row">
        {score !== null && !room.isDemo && <button className="plain" onClick={share}>Share the result</button>}
        <button className="plain" onClick={remind}>Remind us to practise</button>
      </div>
      <p className="hint" role="status">{note}</p>
    </div>
  );
}
