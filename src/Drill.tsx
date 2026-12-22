import usePresence from "@convex-dev/presence/react";
import { useAction, useMutation, useQuery } from "convex/react";
import { useEffect, useRef, useState } from "react";
import { api } from "../convex/_generated/api";
import { Cord } from "./Cord";
import { Ending, Transcript } from "./Ending";
import { Problem, TACTICS, go, keyFor, message, type Call, type Room } from "./shared";
import { hush, listen, speak, type Mic } from "./voice";

export function RoomPage({ code }: { code: string }) {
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
  const start = useMutation(api.calls.start);
  const [sound, setSound] = useState(isTrainee);
  const live = !!call && !call.outcome;
  const latest = call?.messages.findLast((m) => m.role === "caller");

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
        <p className="now" data-calm={!!latest && !latest.tactic}>
          {!latest ? "Ringing. Each trick is named here as the caller uses it."
            : latest.tactic ? <><strong key={latest.id}>{TACTICS[latest.tactic].name}</strong> {TACTICS[latest.tactic].tip}</>
            : <><strong key={latest.id}>No trick there</strong> This caller may be honest. Let {room.traineeName} listen.</>}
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
            {isTrainee && secret ? <TraineeControls room={room} call={call} secret={secret} /> : <Coach call={call} code={code} me={me} trainee={room.traineeName} />}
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
            <li>Someone will call. They may want the made-up code on your screen, or they may be honest. You decide.</li>
            <li>Your family can whisper to you. Hang up whenever you like.</li>
          </ol>
          <Invite code={room.code} big />
        </>
      ) : (
        <>
          <p className="lead">You’ll see every trick the caller uses. {room.traineeName} won’t. Whisper what to do, and cut the line if it goes too far.</p>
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

const WHISPERS = [
  ["breathe", "Take a breath"],
  ["ask_branch", "Ask which branch"],
  ["call_back", "Ring them back yourself"],
  ["no_code", "Don’t read out the code"],
  ["hang_up", "Hang up now"],
] as const;

/** The family's controls. Whispering comes first: the aim is that the person on the phone ends it alone. */
function Coach({ call, code, me, trainee }: { call: Call; code: string; me: string; trainee: string }) {
  const stop = useMutation(api.coach.stop);
  const whisper = useMutation(api.coach.send);
  const [error, setError] = useState("");
  const said = call.messages.findLast((m) => m.role === "family");
  const run = (work: Promise<null>) => { setError(""); work.catch((e) => setError(message(e))); };
  return (
    <>
      <section className="whispers" aria-labelledby="whisper">
        <h2 id="whisper">Whisper to {trainee}</h2>
        <div>{WHISPERS.map(([id, label]) => (
          <button key={id} onClick={() => run(whisper({ code, name: me, whisper: id }))}>{label}</button>
        ))}</div>
        <p aria-live="polite">{said ? `${said.from === me ? "You" : said.from} whispered: “${said.text}”` : "The caller can’t hear you."}</p>
      </section>
      <div className="bar">
        <button className="stop cut" onClick={() => run(stop({ code, name: me }))}>Cut the line</button>
      </div>
      <p className="hint">Cutting the line ends the call for everyone. It’s the last resort.</p>
      <Problem text={error} />
    </>
  );
}

const QUICK = ["Who is this?", "What should I do?", "I’ll call them back myself", "No, I won’t do that"];

function TraineeControls({ room, call, secret }: { room: Room; call: Call; secret: string }) {
  const args = { code: room.code, key: secret };
  const say = useMutation(api.calls.say);
  const hangUp = useMutation(api.calls.hangUp);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  // A whisper stays up until the person has answered the caller.
  const whisper = call.messages.slice(call.messages.findLastIndex((m) => m.role === "trainee") + 1).findLast((m) => m.role === "family");
  const send = (words: string) => {
    if (!words.trim()) return;
    setError("");
    say({ ...args, text: words }).catch((e) => setError(message(e)));
  };
  return (
    <>
      {whisper && (
        <div className="whisper" role="alert" key={whisper.id}>
          <span>{whisper.from} whispers</span>
          <p>{whisper.text}</p>
        </div>
      )}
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
