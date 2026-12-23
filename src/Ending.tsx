import { useQuery } from "convex/react";
import { useEffect, useRef, type ReactNode } from "react";
import { isPush } from "../drill/scoring";
import { remember } from "./memory";
import { api } from "../convex/_generated/api";
import type { Outcome } from "../drill/engine";
import { ScoreDial } from "./Phone";
import { Marked, Questions } from "./Questions";
import { TACTICS, go, publisher, useDemo, type Call, type Room } from "./shared";
import { Swap } from "./Caller";
import { NextSteps, TakeTurn } from "./NextSteps";
import { Timeline } from "./Timeline";
import { verdict } from "./verdict";

export function Ending({ room, call, me, outcome, again, retry, took, surprise }: {
  room: Room; call: Call; me: string; outcome: Outcome; again?: () => void; retry?: () => void; took: (key: string) => void; surprise?: ReactNode;
}) {
  const { title, body } = verdict(room.traineeName, call, outcome, me);
  const alerts = useQuery(api.alerts.latest);
  const demo = useDemo();
  const used = [...new Set(call.messages.flatMap((m) => (m.tactic ? [m.tactic] : [])))];
  const score = call.decision === null ? null : call.decision + (call.review?.points ?? 0);
  const desk = call.messages.find((m) => m.role === "desk");
  const waiting = !call.review && !call.replay && outcome !== "timeout";
  // Most first-time visitors only listen, and never learn that she would have listened to them.
  const silent = room.isDemo && outcome === "leaked" && !call.messages.some((m) => m.role === "family");

  const before = room.history.findLast((h) => h.attempt < call.attempt && h.name === room.traineeName && h.late !== null)?.late;

  const mine = !!again;
  useEffect(() => {
    if (mine && call.review && score !== null) remember(room.traineeName, { score, missed: call.review.missed ?? [], at: Date.now() });
  }, [mine, call.review, score, room.traineeName]);

  const timeline = !waiting && outcome !== "timeout" && <Timeline call={call} trainee={room.traineeName} />;

  return (
    <section className="ending" data-outcome={outcome}>
      <div className="verdict">
        <div role="status">
          <h1>{title}</h1>
          <p>{body}</p>
          {call.wordUse === "told" && <p>The family word was said out loud before the caller proved they knew it. Ask for it, and let them say it.</p>}
          {call.wordUse === "asked" && <p>Asking for the family word was a good move. Only real family can answer.</p>}
          {call.replay && outcome !== "leaked" && outcome !== "timeout" && <p><strong>That was the moment that got past you before.</strong> This time you gave nothing away.</p>}
          {call.playedBy && !waiting && <p>{call.playedBy} played the caller. {call.genuine ? "They were dealt an honest one." : "They were dealt a scammer."}</p>}
          {again && room.actor && <p><strong>{room.actor.name} will play your next caller.</strong> It could be a scam or honest.</p>}
          {silent && <p><strong>Nobody whispered to her.</strong> She does what her family tells her. Try again, and help her this time.</p>}
        </div>
        {desk && <div className="desk"><h2>{desk.from}</h2><p>“{desk.text}”</p></div>}
        {silent && <button className="stop" onClick={demo.play} disabled={demo.busy}>{demo.busy ? "Connecting…" : "Help her this time"}</button>}
        {score !== null && (
          <div className="score">
            <ScoreDial score={score} />
            <ul>
              <li><strong>{call.decision}</strong> of 60 for the call</li>
              <li>{call.review ? <><strong>{call.review.points}</strong> of 40 for spotting it</> : "40 more for spotting it"}</li>
              {call.seconds !== null && <li>{call.seconds} {call.seconds === 1 ? "second" : "seconds"} on the line</li>}
              {call.late !== null && <li><strong>{call.late}</strong> of them after the first trick{typeof before === "number" && before !== call.late && <>, {Math.abs(before - call.late)} {before > call.late ? "fewer" : "more"} than last time</>}</li>}
            </ul>
          </div>
        )}
        {room.history.length > 1 && (
          <ul className="tries" aria-label="Every call so far">
            {room.history.map((h) => <li key={h.attempt}>{h.name}, call {h.attempt}: <strong>{h.score ?? "no score"}</strong>{h.late !== null && `, stayed ${h.late} s after the first trick`}</li>)}
          </ul>
        )}
        {retry && call.canRetry && (
          <div>
            <button className={outcome === "leaked" ? "primary large" : "plain"} onClick={retry}>Try that moment again</button>
            <p className="hint">The same caller, from the line that got past you. It isn’t scored.</p>
          </div>
        )}
        {again ? <button className={waiting || outcome === "leaked" ? "plain" : "primary large"} onClick={again}>Take another call</button>
          : room.isDemo ? (
            <div className="row">
              <button className={waiting ? "plain" : "primary large"} onClick={() => go("/")}>Practise with your family</button>
              {!silent && <button className="plain" onClick={demo.play}>Replay the call</button>}
            </div>
          ) : waiting ? <p className="hint">{room.traineeName} is answering a few questions about the call.</p>
          : <><TakeTurn room={room} me={me} took={took} /><Swap room={room} me={me} took={took} /></>}
        {call.coaching && <Coached coaching={call.coaching} />}
        {!waiting && surprise}
        {!waiting && <NextSteps room={room} score={score} />}
      </div>

      {call.questions ? <Questions key={call.id} code={room.code} call={call} />
        : used.length > 0 && (
          <div>
            {call.review && <Marked call={call} />}
            <h2>What the caller tried</h2>
            <dl>{used.map((t) => <div key={t}><dt className="trick">{TACTICS[t].name}</dt><dd>{TACTICS[t].tip}</dd></div>)}</dl>
            <p className="rule">If a real one calls: hang up, then ring back on a number you already have.</p>
            {timeline}
          </div>
        )}
      {call.genuine && call.review && (
        <div>
          <Marked call={call} />
          <h2>How you can tell</h2>
          <ul className="signs">
            <li>They asked for nothing risky: no code, no money, no control.</li>
            <li>They were glad to be checked, on a number you already have.</li>
            <li>They didn’t mind you telling your family.</li>
            <li>Sounding worried or rushed proves nothing. Urgent news can be true.</li>
          </ul>
          {used.length === 0 && timeline}
        </div>
      )}

      {call.source && (
        <div className="alerts">
          <h2>This call came from a real warning</h2>
          <p><a href={call.source.url} target="_blank" rel="noreferrer">{call.source.title}</a>, from {publisher(call.source.url)}.</p>
        </div>
      )}
      {!call.source && !waiting && !!alerts?.length && (
        <div className="alerts">
          <h2>Phone scams in official warnings</h2>
          <ul>{alerts.map((a) => <li key={a.url}><a href={a.url} target="_blank" rel="noreferrer">{a.title}</a></li>)}</ul>
        </div>
      )}
    </section>
  );
}

function Coached({ coaching }: { coaching: NonNullable<Call["coaching"]> }) {
  const { points, met, pushes, unanswered, people } = coaching;
  return (
    <div className="coached">
      <h2>Your family’s coaching: {points} of 100</h2>
      <p>{pushes > 0 ? `You answered ${met} of ${pushes} tricks in time.` : "The caller never got to push."}{unanswered.length > 0 && ` Nobody helped with ${unanswered.map((t) => `“${TACTICS[t].name}”`).join(" or ")}.`}</p>
      <ul>{people.map((p) => <li key={p.name}><strong>{p.name}</strong>: {p.helpful} of {p.whispers} {p.whispers === 1 ? "whisper" : "whispers"} helped</li>)}</ul>
    </div>
  );
}

export function Transcript({ call, trainee }: { call: Call; trainee: string }) {
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    if (!call.outcome) list.current?.scrollTo(0, list.current.scrollHeight);
  }, [call.messages.length, call.callerBusy, call.outcome]);
  // The first push after the introduction is all anyone needs to hear.
  const enough = call.genuine === false ? call.messages.find((m) => isPush(m.tactic))?.id : undefined;
  return (
    <ol ref={list} className="talk" tabIndex={0} aria-live="polite" aria-label="What was said">
      {call.messages.map((m) => (
        <li key={m.id} className={m.role}>
          <span className="who">{m.role === "caller" ? call.caller : m.role === "trainee" ? trainee : m.role === "desk" ? `Rang back: ${m.from}` : `${m.from} whispered`}</span>
          <p>{m.text}</p>
          {m.tactic && <span className="trick">{TACTICS[m.tactic].name}</span>}
          {m.id === enough && <strong className="enough">The best moment to hang up was here.</strong>}
        </li>
      ))}
      {!call.outcome && call.callerBusy && !(call.choices && call.messages.length) && <li className="caller busy"><p>{!call.messages.length ? "Ringing…" : call.playedBy ? `${call.caller} is thinking…` : `${call.caller} is talking…`}</p></li>}
    </ol>
  );
}
