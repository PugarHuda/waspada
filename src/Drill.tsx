import usePresence from "@convex-dev/presence/react";
import { useMutation, useQuery } from "convex/react";
import { useEffect, useState, type ReactNode } from "react";
import { api } from "../convex/_generated/api";
import { Coach, TraineeControls } from "./Controls";
import { Lines, Swap } from "./Caller";
import { Cord } from "./Cord";
import { Ending, Transcript } from "./Ending";
import { Problem, TACTICS, go, keyFor, type Room } from "./shared";
import { forget, recall } from "./memory";
import { Surprise } from "./Surprise";
import { useCallSound } from "./useCallSound";
import { unlock } from "./voice";

export function RoomPage({ code }: { code: string }) {
  const key = keyFor(code);
  const room = useQuery(api.rooms.view, { code, key });
  const [nameless] = useState(() => `Family ${Math.floor(Math.random() * 90 + 10)}`);
  // The room updates before a new key is stored, so taking the phone needs one more render.
  const [, refresh] = useState(0);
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
      took={(newKey) => { sessionStorage.setItem(`waspada:${code}`, newKey); refresh((n) => n + 1); }}
      rename={(n) => { sessionStorage.setItem("waspada:me", n); setMe(n); }}
    />
  );
}

function Drill({ room, secret, me, rename, took }: {
  room: Room; secret?: string; me: string; rename: (n: string) => void; took: (key: string) => void;
}) {
  const { call, isTrainee, code } = room;
  const [visit] = useState(() => crypto.randomUUID().slice(0, 8));
  const present = usePresence(api.rooms, code, `${isTrainee ? "trainee" : "family"}|${visit}|${isTrainee ? room.traineeName : me}`) ?? [];
  const watchers = present.filter((p) => p.online && p.userId.startsWith("family|")).map((p) => p.userId.split("|")[2]?.slice(0, 24));
  const start = useMutation(api.calls.start);
  const [sound, setSound] = useState(isTrainee || room.isDemo);
  const live = !!call && !call.outcome;
  const latest = call?.messages.findLast((m) => m.role === "caller");

  // The wall itself warms up as the caller pushes.
  const heat = live ? call.pressure : 0;
  useEffect(() => {
    document.documentElement.style.setProperty("--heat", `${Math.round(heat * 100)}%`);
    return () => { document.documentElement.style.removeProperty("--heat"); };
  }, [heat]);

  useCallSound(room, sound, () => setSound(false));

  const begin = () => {
    unlock();
    if (secret) void start({ code, key: secret, missed: recall(room.traineeName)?.missed });
  };

  const replay = useMutation(api.calls.replay);
  const retry = () => { unlock(); if (secret) void replay({ code, key: secret }); };

  const surprise = isTrainee && secret ? <Surprise room={room} secret={secret} answer={begin} /> : undefined;
  if (!call) return <Lobby room={room} watchers={watchers} me={me} rename={rename} begin={begin} surprise={surprise} took={took} />;
  return (
    <div className="drill" data-live={live} data-watching={!isTrainee}>
      {live && <h1 className="unseen">Call from {call.caller}</h1>}
      <div className="line">
        <p><strong>{call.caller}</strong><span>claims to be from {call.org}</span></p>
        <p><strong>{room.traineeName}</strong><span>{watchers.length ? `${watchers.length} watching` : "nobody watching yet"}</span></p>
      </div>
      <Cord pressure={call.pressure} snapped={call.outcome === "leaked"} />
      {live && !isTrainee && (
        <p className="now" data-calm={!!latest && !latest.tactic}>
          {!latest ? "Ringing. Each trick is named here as the caller uses it."
            : latest.tactic ? <><strong key={latest.id}>{TACTICS[latest.tactic].name}</strong> <span>{TACTICS[latest.tactic].tip}</span></>
            : <><strong key={latest.id}>No trick there</strong> <span>Nothing risky so far. Keep listening for what they ask for.</span></>}
        </p>
      )}

      {call.outcome && <Ending room={room} call={call} me={me} outcome={call.outcome} again={isTrainee ? begin : undefined} retry={isTrainee ? retry : undefined} surprise={surprise} took={took} />}

      <div className="stage">
        <div>
          {!live && call.messages.length > 0 && <h2>The whole call</h2>}
          <Transcript call={call} trainee={room.traineeName} />
        </div>
        {live && (
          <aside>
            {isTrainee && secret ? <TraineeControls room={room} call={call} secret={secret} /> : call.choices && secret ? <Lines call={call} choices={call.choices} code={code} secret={secret} trainee={room.traineeName} /> : <Coach call={call} code={code} me={me} trainee={room.traineeName} guide={room.isDemo} />}
            <label className="check">
              <input type="checkbox" checked={sound} onChange={(e) => { unlock(); setSound(e.target.checked); }} />
              Hear the call, in AI voices
            </label>
            {!room.isDemo && <Invite code={code} />}
          </aside>
        )}
      </div>
    </div>
  );
}

function Lobby({ room, watchers, me, rename, begin, surprise, took }: { room: Room; took: (key: string) => void; watchers: string[]; me: string; rename: (n: string) => void; begin: () => void; surprise?: ReactNode }) {
  return (
    <section className="lobby">
      <h1>{room.isTrainee ? `Ready when you are, ${room.traineeName}` : `Waiting for ${room.traineeName} to pick up`}</h1>
      {room.isTrainee ? (
        <>
          <ol>
            <li>Send the family code to anyone who should watch.</li>
            <li>Someone will call. They may be after the made-up code or money on your screen, or they may be honest. You decide.</li>
            <li>Your family can whisper to you. Hang up whenever you like, or ring back on a number you trust.</li>
          </ol>
          {room.word && <p>If a caller says they’re family, ask for the family word. Today it’s a pretend one: <strong className="the-word">{room.word}</strong>. Keep your real one to yourselves.</p>}
          <LastTime name={room.traineeName} />
          <Invite code={room.code} big />
        </>
      ) : (
        <>
          <p className="lead">You’ll see every trick the caller uses. {room.traineeName} won’t. Whisper what to do, and cut the line if it goes too far.</p>
          <label htmlFor="me">Your name</label>
          <input id="me" defaultValue={me} maxLength={24} onBlur={(e) => rename(e.target.value.trim() || me)} />
          <Swap room={room} me={me} took={took} />
        </>
      )}
      <p aria-live="polite">{watchers.length ? `Watching: ${watchers.join(", ")}` : "Nobody is watching yet. You can still start."}</p>
      {room.isTrainee && room.actor && <p><strong>{room.actor.name} will play the caller.</strong> It could be a scam or honest.</p>}
      {room.isTrainee && <button className="primary large" onClick={begin}>Answer the call</button>}
      {surprise}
    </section>
  );
}

function LastTime({ name }: { name: string }) {
  const [last, setLast] = useState(() => recall(name));
  if (!last) return null;
  return (
    <p>
      Last time {name} scored <strong>{last.score} of 100</strong>{last.missed.length > 0 && <>, and missed {last.missed.map((t) => `“${TACTICS[t]?.name}”`).join(" and ")}. We’ll ask about that again</>}.{" "}
      <button className="link" onClick={() => { forget(name); setLast(null); }}>Forget this</button>
    </p>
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
