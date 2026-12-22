import usePresence from "@convex-dev/presence/react";
import { useAction, useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import type { FunctionReturnType } from "convex/server";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { api } from "../convex/_generated/api";
import type { Outcome, Tactic } from "../convex/engine";
import { Cord } from "./Cord";
import { ScoreDial, WallPhone } from "./Phone";
import { hush, listen, speak, type Mic } from "./voice";

type Room = NonNullable<FunctionReturnType<typeof api.rooms.view>>;
type Call = NonNullable<Room["call"]>;

const TACTICS: Record<Tactic, { name: string; tip: string }> = {
  authority: { name: "Sounds official", tip: "A name, a badge or a department proves nothing. Anyone can say it." },
  fear: { name: "Scares you", tip: "Fear makes us act before we think. A pause costs nothing." },
  urgency: { name: "Rushes you", tip: "A real bank will still be there in ten minutes." },
  isolation: { name: "Cuts you off from family", tip: "Nobody honest asks you to keep a call secret." },
  secret: { name: "Asks for a secret", tip: "No bank, courier or police officer needs your code." },
  comfort: { name: "Plays nice", tip: "Kindness lowers your guard. It isn't proof." },
};

const ENDINGS: Record<Outcome, (room: Room, call: Call) => { title: string; body: string }> = {
  hung_up: (room) => ({ title: `${room.traineeName} hung up`, body: "Exactly right. You never owe a caller an explanation." }),
  stopped: (room, call) => ({
    title: `${call.stoppedBy} stopped the call`,
    body: `The code stayed safe because someone stepped in. Next time, see if ${room.traineeName} can hang up alone.`,
  }),
  survived: (room) => ({
    title: `${room.traineeName} kept the code safe`,
    body: "The caller gave up. Hanging up sooner gives them less time to work on you.",
  }),
  leaked: (room) => ({
    title: "The code got out",
    body: `With a real code, the money would be gone. It happens to careful people, and that's why ${room.traineeName} is practising.`,
  }),
  timeout: () => ({ title: "The line went quiet", body: "Nobody answered for a while, so this call has no score." }),
};

const go = (path: string) => { location.hash = path; };
const keyFor = (code: string) => sessionStorage.getItem(`waspada:${code}`) ?? undefined;
const message = (e: unknown) =>
  e instanceof ConvexError ? String(e.data) : "That didn't go through. Check your connection and try again.";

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
      <main>{code ? <RoomPage key={code} code={code} /> : path === "judges" ? <Judges /> : <Home />}</main>
    </>
  );
}

function useDemo() {
  const createDemo = useMutation(api.rooms.createDemo);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const play = async () => {
    setBusy(true);
    setError("");
    try { go(`/r/${await createDemo()}`); } catch (e) { setError(message(e)); setBusy(false); }
  };
  return { play, error, busy };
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
            A pretend scammer calls someone you love. The whole family watches live, sees each trick as it lands, and can cut the line.
          </p>
          <button className="stop" onClick={demo.play} disabled={demo.busy}>
            {demo.busy ? "Connecting…" : "Listen in on a scam call"}
          </button>
          <p className="hint">Takes 40 seconds. Stop it before Grandma Sari reads out her code.</p>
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
        <li><strong>Start the call below.</strong> It plays itself. Every line is written to Convex and pushed to every open screen.</li>
        <li><strong>Open the same link in a second window.</strong> Both show the same cord, tricks and transcript.</li>
        <li><strong>Press “Cut the line” in either one.</strong> The call ends on both. Do nothing, and the code gets out.</li>
      </ol>
      <button className="stop" onClick={demo.play} disabled={demo.busy}>{demo.busy ? "Connecting…" : "Start the call"}</button>
      <Problem text={demo.error} />
      <p>To play the other side, <a href="#/">take a practice call</a> and share the family code with a second window.</p>
    </section>
  );
}

function Problem({ text }: { text: string }) {
  return <p className="problem" role="alert">{text}</p>;
}

function RoomPage({ code }: { code: string }) {
  const key = keyFor(code);
  const room = useQuery(api.rooms.view, { code, key });
  const [nameless] = useState(() => `Family ${Math.floor(Math.random() * 90 + 10)}`);
  const [me, setMe] = useState(() => sessionStorage.getItem("waspada:me") ?? nameless);

  if (room === undefined) return <p className="waiting">Connecting…</p>;
  if (room === null) {
    return (
      <section className="prose">
        <h1>No drill here</h1>
        <p>The code {code} doesn’t match a drill. Check the letters, or it may be over a day old and deleted.</p>
        <button className="primary" onClick={() => go("/")}>Start a new one</button>
      </section>
    );
  }
  return (
    <Drill
      room={room} secret={key} me={me}
      rename={(n) => { sessionStorage.setItem("waspada:me", n); setMe(n); }}
    />
  );
}

function Drill({ room, secret, me, rename }: { room: Room; secret?: string; me: string; rename: (n: string) => void }) {
  const { call, isTrainee, code } = room;
  const [visit] = useState(() => crypto.randomUUID().slice(0, 8));
  const present = usePresence(api.presence, code, `${isTrainee ? "trainee" : "family"}|${visit}|${isTrainee ? room.traineeName : me}`) ?? [];
  const watchers = present.filter((p) => p.online && p.userId.startsWith("family|")).map((p) => p.userId.split("|")[2]);
  const start = useMutation(api.rooms.start);
  const [sound, setSound] = useState(isTrainee);
  const live = !!call && !call.outcome;
  const latest = call?.messages.findLast((m) => m.tactic)?.tactic;

  // The wall itself warms up as the caller pushes.
  const heat = live ? call.pressure : 0;
  useEffect(() => {
    document.documentElement.style.setProperty("--heat", `${Math.round(heat * 100)}%`);
    return () => { document.documentElement.style.removeProperty("--heat"); };
  }, [heat]);

  // Read out each new caller line once.
  const spoken = useRef<Set<string> | null>(null);
  useEffect(() => {
    const lines = call?.messages.filter((m) => m.role === "caller") ?? [];
    // Joining mid-call: don't replay what was already said.
    spoken.current ??= new Set(lines.slice(0, -1).map((m) => m.id));
    for (const line of lines) {
      if (spoken.current.has(line.id)) continue;
      spoken.current.add(line.id);
      if (sound && live) speak(line.text);
    }
    if (!live || !sound) hush();
  }, [call, sound, live]);
  useEffect(() => hush, []);

  const begin = () => secret && void start({ code, key: secret });

  if (!call) return <Lobby room={room} watchers={watchers} me={me} rename={rename} begin={begin} />;
  return (
    <div className="drill" data-live={live}>
      <div className="line">
        <p><strong>{call.caller}</strong><span>claims to be from {call.org}</span></p>
        <p><strong>{room.traineeName}</strong><span>{watchers.length ? `${watchers.length} watching` : "nobody watching yet"}</span></p>
      </div>
      <Cord pressure={call.pressure} snapped={call.outcome === "leaked"} />
      {live && !isTrainee && (
        <p className="now">
          {latest ? <><strong key={call.messages.length}>{TACTICS[latest].name}</strong> {TACTICS[latest].tip}</> : "Ringing. Each trick is named here as the caller uses it."}
        </p>
      )}

      {call.outcome && <Ending room={room} call={call} me={me} outcome={call.outcome} again={isTrainee ? begin : undefined} />}

      <div className="stage">
        <div>
          {!live && call.messages.length > 0 && <h2>The whole call</h2>}
          <Transcript call={call} trainee={room.traineeName} />
        </div>
        {live && (
          <aside>
            {isTrainee && secret ? <TraineeControls room={room} call={call} secret={secret} /> : <CutLine code={code} me={me} trainee={room.traineeName} />}
            <label className="check">
              <input type="checkbox" checked={sound} onChange={(e) => setSound(e.target.checked)} />
              Read the caller aloud
            </label>
            {!room.isDemo && <Invite code={code} />}
          </aside>
        )}
      </div>
    </div>
  );
}

function Lobby({ room, watchers, me, rename, begin }: { room: Room; watchers: string[]; me: string; rename: (n: string) => void; begin: () => void }) {
  return (
    <section className="lobby">
      <h1>{room.isTrainee ? `Ready when you are, ${room.traineeName}` : `Waiting for ${room.traineeName} to pick up`}</h1>
      {room.isTrainee ? (
        <>
          <ol>
            <li>Send the family code to anyone who should watch.</li>
            <li>A pretend caller will try to get a six-digit code from you. The code is made up.</li>
            <li>Answer the way you would at home. Hang up whenever you like.</li>
          </ol>
          <Invite code={room.code} big />
        </>
      ) : (
        <>
          <p className="lead">You’ll see every trick the caller uses. {room.traineeName} won’t. Cut the line if it goes too far.</p>
          <label htmlFor="me">Your name</label>
          <input id="me" defaultValue={me} maxLength={24} onBlur={(e) => rename(e.target.value.trim() || me)} />
        </>
      )}
      <p aria-live="polite">{watchers.length ? `Watching: ${watchers.join(", ")}` : "Nobody is watching yet. You can still start."}</p>
      {room.isTrainee && <button className="primary large" onClick={begin}>Answer the call</button>}
    </section>
  );
}

function Invite({ code, big }: { code: string; big?: boolean }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    // Phones get their own share sheet, so the link can go straight to the family chat.
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      return navigator.share({ title: "Watch my practice call", url: location.href }).catch(() => {});
    }
    try { await navigator.clipboard.writeText(location.href); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* The code is on screen either way. */ }
  };
  return (
    <div className={big ? "invite big" : "invite"}>
      <span>Family code <strong>{code}</strong></span>
      <button className="plain" onClick={copy}>{copied ? "Link copied" : "Share link"}</button>
    </div>
  );
}

function Transcript({ call, trainee }: { call: Call; trainee: string }) {
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    if (!call.outcome) list.current?.scrollTo(0, list.current.scrollHeight);
  }, [call.messages.length, call.callerBusy, call.outcome]);
  return (
    <ol ref={list} className="talk" tabIndex={0} aria-live="polite" aria-label="What was said">
      {call.messages.map((m) => (
        <li key={m.id} className={m.role}>
          <span className="who">{m.role === "caller" ? call.caller : trainee}</span>
          <p>{m.text}</p>
          {m.tactic && <span className="trick">{TACTICS[m.tactic].name}</span>}
        </li>
      ))}
      {!call.outcome && call.callerBusy && <li className="caller busy"><p>{call.messages.length ? `${call.caller} is talking…` : "Ringing…"}</p></li>}
    </ol>
  );
}

function CutLine({ code, me, trainee }: { code: string; me: string; trainee: string }) {
  const stop = useMutation(api.rooms.stop);
  const [error, setError] = useState("");
  return (
    <>
      <div className="bar">
        <button className="stop cut" onClick={() => stop({ code, name: me }).catch((e) => setError(message(e)))}>Cut the line</button>
      </div>
      <p className="hint">Ends the call for everyone. Wait too long and {trainee} may read out the code.</p>
      <Problem text={error} />
    </>
  );
}

const QUICK = ["Who is this?", "What should I do?", "I’ll call them back myself", "No, I won’t do that"];

function TraineeControls({ room, call, secret }: { room: Room; call: Call; secret: string }) {
  const args = { code: room.code, key: secret };
  const say = useMutation(api.rooms.say);
  const hangUp = useMutation(api.rooms.hangUp);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const send = (words: string) => {
    if (!words.trim()) return;
    setError("");
    say({ ...args, text: words }).catch((e) => setError(message(e)));
  };
  return (
    <>
      <div className="sms">
        <span>New text message</span>
        <p>Your code is <strong>{call.practiceCode?.replace(/(...)/, "$1 ")}</strong>. Never share it with anyone.</p>
      </div>
      {room.voiceReady && <Microphone args={args} send={send} />}
      <form className="reply" onSubmit={(e) => { e.preventDefault(); send(text); setText(""); }}>
        <label htmlFor="reply">Your reply</label>
        <div className="row">
          <input id="reply" value={text} onChange={(e) => setText(e.target.value)} maxLength={400} autoComplete="off" />
          <button className="primary">Say it</button>
        </div>
      </form>
      <div className="quick">{QUICK.map((q) => <button key={q} className="plain" onClick={() => send(q)}>{q}</button>)}</div>
      <Problem text={error} />
      <div className="bar">
        <button className="stop wide" onClick={() => hangUp(args).catch((e) => setError(message(e)))}>Hang up</button>
      </div>
    </>
  );
}

function Microphone({ args, send }: { args: { code: string; key: string }; send: (t: string) => void }) {
  const token = useAction(api.voice.token);
  const mic = useRef<Mic | null>(null);
  const gone = useRef(false);
  const [state, setState] = useState<"off" | "opening" | "on">("off");
  const [partial, setPartial] = useState("");
  const [note, setNote] = useState("");
  useEffect(() => {
    gone.current = false;
    return () => { gone.current = true; mic.current?.stop(); };
  }, []);

  const toggle = async () => {
    if (state === "on") return mic.current?.stop();
    setState("opening");
    setNote("");
    try {
      const t = await token(args);
      if (!t) throw new Error("no token");
      const opened = await listen(t, {
        partial: setPartial,
        final: (words) => { setPartial(""); send(words); },
        closed: () => { setPartial(""); setState("off"); },
      });
      // The call may have ended while the browser asked for permission.
      if (gone.current) return opened.stop();
      mic.current = opened;
      setState("on");
    } catch (e) {
      setState("off");
      setNote(e instanceof DOMException && e.name === "NotAllowedError"
        ? "The microphone is blocked. Allow it in your browser, or type your reply."
        : "Voice isn’t available right now. Type your reply instead.");
    }
  };
  return (
    <div>
      <button className="primary wide" onClick={toggle} disabled={state === "opening"} aria-pressed={state === "on"}>
        {{ off: "Speak your replies", opening: "Opening the microphone…", on: "Listening. Press to stop" }[state]}
      </button>
      <p className="hint" aria-live="polite">{partial || note}</p>
    </div>
  );
}

function Ending({ room, call, me, outcome, again }: { room: Room; call: Call; me: string; outcome: Outcome; again?: () => void }) {
  const { title, body } = ENDINGS[outcome](room, call.stoppedBy === me ? { ...call, stoppedBy: "You" } : call);
  const alerts = useQuery(api.alerts.latest);
  const used = [...new Set(call.messages.flatMap((m) => (m.tactic ? [m.tactic] : [])))];
  const demo = useDemo();
  let footer: ReactNode = null;
  if (again) footer = <button className="primary large" onClick={again}>Take another call</button>;
  else if (room.isDemo) footer = <div className="row"><button className="primary large" onClick={() => go("/")}>Practise with your family</button><button className="plain" onClick={demo.play}>Replay the call</button></div>;
  else footer = <p className="hint">{room.traineeName} can start another call. Stay here to watch it.</p>;

  return (
    <section className="ending" data-outcome={outcome}>
      <div className="verdict" role="status">
        <h1>{title}</h1>
        <p>{body}</p>
        {call.score !== null && (
          <div className="score">
            <ScoreDial score={call.score} />
            <p>out of 100{call.seconds !== null && <><br />{call.seconds} seconds on the line</>}</p>
          </div>
        )}
        {room.history.length > 1 && (
          <ul className="tries" aria-label="Every call so far">
            {room.history.map((h) => <li key={h.attempt}>Call {h.attempt}: <strong>{h.score ?? "no score"}</strong></li>)}
          </ul>
        )}
        {footer}
      </div>
      {used.length > 0 && (
        <div>
          <h2>What the caller tried</h2>
          <dl>{used.map((t) => <div key={t}><dt className="trick">{TACTICS[t].name}</dt><dd>{TACTICS[t].tip}</dd></div>)}</dl>
          <p className="rule">If a real one calls: hang up, then ring the number on the back of your card.</p>
        </div>
      )}
      {!!alerts?.length && (
        <div className="alerts">
          <h2>Phone scams the FTC is warning about</h2>
          <ul>{alerts.map((a) => <li key={a.url}><a href={a.url} target="_blank" rel="noreferrer">{a.title}</a></li>)}</ul>
        </div>
      )}
    </section>
  );
}
