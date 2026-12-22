import { useMutation, useQuery } from "convex/react";
import { useState, type FormEvent } from "react";
import { api } from "../convex/_generated/api";
import { Problem, go, message } from "./shared";

const KEY = "waspada:test";
type Mark = { scams: number; genuine: number };

/** Six short calls, two drills, six more calls. Shows whether practising made a difference. */
export function Study() {
  const [key, setKey] = useState(() => localStorage.getItem(KEY));
  const progress = useQuery(api.study.progress, key ? { key } : "skip");
  const begin = useMutation(api.study.begin);
  const [error, setError] = useState("");
  const start = () => begin().then((k) => { localStorage.setItem(KEY, k); setKey(k); }, (e) => setError(message(e)));

  if (key && progress === undefined) return <p className="waiting">Connecting…</p>;
  if (!key || !progress) {
    return (
      <section className="prose">
        <h1>Could you tell?</h1>
        <p className="lead">Find out whether practising helps you spot a scam call.</p>
        <ol>
          <li>Listen to six short calls and say which are scams.</li>
          <li>Take two practice calls.</li>
          <li>Listen to six new ones, and see how you did.</li>
        </ol>
        <button className="primary large" onClick={start}>Start the test</button>
        <Problem text={error} />
        <p className="hint">Takes about ten minutes. We keep your scores and nothing else: no name, and no way to know who you are.</p>
        <Results />
      </section>
    );
  }
  const { calls, drills, drillsNeeded, before, after } = progress;
  if (before && after) {
    return (
      <section className="prose">
        <h1>{total(after) > total(before) ? "You got better" : total(after) === total(before) ? "You held steady" : "A little lower this time"}</h1>
        <Compare before={before} after={after} />
        <p>Six calls is a small test, so one lucky or unlucky guess counts for a lot. Skills like this fade, so practise again in a month.</p>
        <button className="plain" onClick={() => { localStorage.removeItem(KEY); setKey(null); }}>Clear my test from this browser</button>
        <Results />
      </section>
    );
  }
  if (!calls) return <Practise studyKey={key} drills={drills} needed={drillsNeeded} />;
  return <Sorting key={calls[0].clip} studyKey={key} calls={calls} second={drills >= drillsNeeded} />;
}

const total = (m: Mark) => m.scams + m.genuine;
const show = (n: number) => (Number.isInteger(n) ? n : n.toFixed(1));

function Compare({ before, after }: { before: Mark; after: Mark }) {
  return (
    <table>
      <thead><tr><td /><th scope="col">Before</th><th scope="col">After</th></tr></thead>
      <tbody>
        <tr><th scope="row">Scams spotted, of 3</th><td>{show(before.scams)}</td><td>{show(after.scams)}</td></tr>
        <tr><th scope="row">Honest calls trusted, of 3</th><td>{show(before.genuine)}</td><td>{show(after.genuine)}</td></tr>
      </tbody>
    </table>
  );
}

function Results() {
  const results = useQuery(api.study.results);
  if (!results) return null;
  const { people, needed, before, after } = results;
  return (
    <div className="results">
      <h2>Everyone so far</h2>
      {before && after
        ? <><p>Averages from {people} people who finished. There was no comparison group, so treat this as a first sign, not proof.</p><Compare before={before} after={after} /></>
        : <p>{people} of the {needed} people we need have finished. Averages appear after that.</p>}
    </div>
  );
}

function Practise({ studyKey, drills, needed }: { studyKey: string; drills: number; needed: number }) {
  const practise = useMutation(api.study.practise);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const room = sessionStorage.getItem("waspada:test-room");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    practise({ key: studyKey, name }).then(({ code, traineeKey }) => {
      sessionStorage.setItem(`waspada:${code}`, traineeKey);
      sessionStorage.setItem("waspada:test-room", code);
      go(`/r/${code}`);
    }, (err) => setError(message(err)));
  };
  return (
    <section className="prose">
      <h1>Now practise</h1>
      <p className="lead">Take {needed} practice calls, and answer the questions after each one. You’ve done {drills}.</p>
      <p>Your first score is saved. You’ll see it at the end, next to the second one.</p>
      {drills > 0 && room ? <button className="primary large" onClick={() => go(`/r/${room}`)}>Back to my practice calls</button> : (
        <form onSubmit={submit}>
          <label htmlFor="who">Your first name</label>
          <div className="row">
            <input id="who" value={name} onChange={(e) => setName(e.target.value)} maxLength={24} autoComplete="off" required />
            <button className="primary">Start practising</button>
          </div>
          <Problem text={error} />
        </form>
      )}
    </section>
  );
}

function Sorting({ studyKey, calls, second }: { studyKey: string; calls: Array<{ text: string; clip: string }>; second: boolean }) {
  const submit = useMutation(api.study.submit);
  const [said, setSaid] = useState<Array<boolean | undefined>>([]);
  const [error, setError] = useState("");
  const ready = calls.every((_, i) => said[i] !== undefined);
  return (
    <form className="prose sorting" onSubmit={(e) => {
      e.preventDefault();
      submit({ key: studyKey, saidScam: said as boolean[] }).then(() => scrollTo(0, 0), (err) => setError(message(err)));
    }}>
      <h1>{second ? "Six new calls" : "Scam or genuine?"}</h1>
      <p className="lead">Play each one as if you had just picked up. Go with your first thought.</p>
      {calls.map(({ text, clip }, i) => (
        <fieldset key={clip}>
          <legend>Call {i + 1}</legend>
          <div className="heard">
            <audio controls preload="none" src={`/test/${clip}.mp3`} aria-label={`Call ${i + 1}`}
              onPlay={(e) => document.querySelectorAll("audio").forEach((a) => { if (a !== e.currentTarget) a.pause(); })} />
            <details><summary>Read it instead</summary><p>“{text}”</p></details>
          </div>
          <div className="picks">
            {([[true, "Scam"], [false, "Genuine"]] as const).map(([value, label]) => (
              <label key={label}><input type="radio" name={`call${i}`} checked={said[i] === value} onChange={() => setSaid(calls.map((_, n) => (n === i ? value : said[n])))} />{label}</label>
            ))}
          </div>
        </fieldset>
      ))}
      <button className="primary large" disabled={!ready}>{second ? "See how I did" : "Save my answers"}</button>
      <Problem text={error} />
    </form>
  );
}
