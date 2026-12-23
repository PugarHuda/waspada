import { useState } from "react";
import { SCRIPTS } from "../drill/scenarios";
import { TACTICS } from "./shared";

const KEY = "waspada:days";
const ALL = Object.entries(SCRIPTS);
type Done = { day: number; run: number; saidScam: boolean };
const read = (): Done | null => { try { return JSON.parse(localStorage.getItem(KEY) ?? "null") as Done | null; } catch { return null; } };

/** One short call a day, the same for everyone. Seven is coprime with most list lengths, so neighbours rarely look alike. */
export function Today() {
  const now = new Date();
  const day = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000);
  const [name, script] = ALL[(day * 7) % ALL.length];
  const [done, setDone] = useState(read);
  const answered = done?.day === day ? done : null;
  const guess = (saidScam: boolean) => {
    const next = { day, saidScam, run: done?.day === day - 1 ? done.run + 1 : 1 };
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* it just won't be remembered */ }
    setDone(next);
  };
  const lines = script.lines.slice(0, 4);
  return (
    <section className="prose">
      <h1>Today’s call</h1>
      <p className="lead">{script.caller} rings, and says they’re from {script.org}. Scam or genuine?</p>
      <div className="heard">
        <audio controls preload="none" src={`/today/${name}.mp3`} aria-label="Today’s call" />
        {!answered && <details><summary>Read it instead</summary>{lines.map((l) => <p key={l.text}>{l.text}</p>)}</details>}
      </div>
      {answered && <ol className="talk">
        {lines.map((l) => <li key={l.text} className="caller"><p>{l.text}</p>{l.tactic && <span className="trick">{TACTICS[l.tactic].name}</span>}</li>)}
      </ol>}
      {answered ? (
        <>
          <p className="marked" role="status"><strong>{answered.saidScam === !script.genuine ? "You got it." : "Not this time."}</strong> {script.genuine ? "This caller was genuine. They asked for nothing risky, and didn’t mind being checked." : "This caller was a scammer."}</p>
          <p>{answered.run > 1 ? `That’s ${answered.run} days in a row. ` : ""}A new one comes tomorrow.</p>
          <a href="#/">Take a full practice call</a>
        </>
      ) : <div className="row"><button className="primary" onClick={() => guess(true)}>Scam</button><button className="primary" onClick={() => guess(false)}>Genuine</button></div>}
    </section>
  );
}

/** For the fridge. The word itself stays off it, because visitors read fridges too. */
export function Card() {
  return (
    <section className="prose">
      <div className="fridge">
        <h1>If a call feels wrong</h1>
        <ol>
          <li><strong>Hang up.</strong> You don’t owe anyone a reason.</li>
          <li><strong>Ring back</strong> on a number you already have. Never the one that rang you.</li>
          <li><strong>Family in trouble?</strong> Ask for our family word.</li>
          <li><strong>Never</strong> read out a code, move money or share your screen.</li>
        </ol>
        <p>Call me first: <span /></p>
        <p>My bank’s own number: <span /></p>
      </div>
      <p className="noprint">Fill in the numbers by hand. Agree on the family word out loud, and don’t write it here.</p>
      <button className="primary large noprint" onClick={() => print()}>Print the card</button>
    </section>
  );
}
