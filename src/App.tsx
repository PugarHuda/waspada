import { useMutation } from "convex/react";
import { useEffect, useState, type FormEvent } from "react";
import { api } from "../convex/_generated/api";
import { Cord } from "./Cord";
import { RoomPage } from "./Drill";
import { WallPhone } from "./Phone";
import { Study } from "./Study";
import { Card, Today } from "./Today";
import { Problem, TACTICS, go, message, useDemo } from "./shared";

function useHash() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const update = () => { setHash(location.hash); scrollTo(0, 0); };
    addEventListener("hashchange", update);
    return () => removeEventListener("hashchange", update);
  }, []);
  return hash.replace(/^#\/?/, "");
}

export function App() {
  const path = useHash();
  const code = path.match(/^r\/([A-Za-z]{5})$/)?.[1].toUpperCase();
  return (
    <>
      <header className="top">
        <a href="#/" className="brand">Waspada</a>
        <span className="brand-note">Indonesian for “stay alert”</span>
      </header>
      <main>{code ? <RoomPage key={code} code={code} /> : path === "judges" ? <Judges /> : path === "test" ? <Study /> : path === "today" ? <Today /> : path === "card" ? <Card /> : <Home />}</main>
    </>
  );
}

function Home() {
  const create = useMutation(api.rooms.create);
  const demo = useDemo();
  const [name, setName] = useState("");
  const [join, setJoin] = useState("");
  const [error, setError] = useState("");

  const begin = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      const { code, traineeKey } = await create({ name });
      sessionStorage.setItem(`waspada:${code}`, traineeKey);
      go(`/r/${code}`);
    } catch (err) { setError(message(err)); }
  };

  return (
    <>
      <section className="hero">
        <div className="pitch">
          <h1>Practise the scam call before the real one rings</h1>
          <p className="lead">
            A pretend caller rings someone you love. The family watches live, whispers what to do, and can cut the line.
          </p>
          <button className="stop" onClick={demo.play} disabled={demo.busy}>
            {demo.busy ? "Connecting…" : "Listen in on a scam call"}
          </button>
          <p className="hint">Sound on. Takes about a minute and a half. Help Grandma Sari before she reads out her code.</p>
          <Problem text={demo.error} />
        </div>
        <WallPhone />
        <Cord pressure={0.2} phone />
      </section>

      <section className="ways">
        <form onSubmit={begin}>
          <h2>Take a practice call</h2>
          <label htmlFor="name">Who is practising?</label>
          <div className="row">
            <input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={24} placeholder="First name" autoComplete="off" required />
            <button className="primary">Set up the call</button>
          </div>
          <p className="hint">Nobody’s real number is called. It all happens on this page.</p>
          <Problem text={error} />
        </form>
        <form onSubmit={(e) => { e.preventDefault(); go(`/r/${join.trim().toUpperCase()}`); }}>
          <h2>Watch over someone</h2>
          <label htmlFor="join">Family code</label>
          <div className="row">
            <input id="join" value={join} onChange={(e) => setJoin(e.target.value)} maxLength={5} minLength={5} pattern="[A-Za-z]{5}" title="Five letters" placeholder="Five letters" autoComplete="off" required />
            <button className="primary">Join the family</button>
          </div>
          <p className="hint">Ask the person practising for their code.</p>
        </form>
      </section>

      <p className="invite-test"><a href="#/test">Could you tell a scam from a real call?</a> Take the ten-minute test, before and after practising.</p>

      <p className="more"><a href="#/today">Try today’s call</a>, one short one a day. Or <a href="#/card">print a card for the fridge</a>.</p>

      <section className="tricks">
        <h2>Six tricks to listen for</h2>
        <dl>{Object.values(TACTICS).map((t) => <div key={t.name}><dt className="trick">{t.name}</dt><dd>{t.tip}</dd></div>)}</dl>
      </section>
    </>
  );
}

function Judges() {
  const demo = useDemo();
  return (
    <section className="prose">
      <h1>See it in a minute</h1>
      <ol>
        <li><strong>Turn your sound on and start the call below.</strong> It plays itself. Every line is written to Convex and pushed to every open screen.</li>
        <li><strong>Whisper to Grandma Sari.</strong> She does what you tell her, and the highlighted whisper is a good answer. <strong>Ring them back yourself</strong> has the best ending. Say nothing, and she reads out the code.</li>
        <li><strong>Open the same link in a second window.</strong> Whisper or cut the line in one, and watch the other.</li>
        <li><strong>Answer the questions afterwards.</strong> They make up 40 of the 100 points, and your whispers get a coaching score of their own.</li>
      </ol>
      <button className="stop" onClick={demo.play} disabled={demo.busy}>{demo.busy ? "Connecting…" : "Start the call"}</button>
      <Problem text={demo.error} />
      <p>Can’t play it now? <a href="/demo.mp4">Watch a one-minute recording</a> of a real run.</p>
      <p>To play the other side, <a href="#/">take a practice call</a>. From the second call on, some callers are genuine, some want a transfer or control of your screen, some say they’re family, and some stories come from FTC and FBI warnings. <a href="#/test">The test</a> measures whether practising helps.</p>
    </section>
  );
}
