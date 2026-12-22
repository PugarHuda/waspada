import { useMutation, useQuery } from "convex/react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { api } from "../convex/_generated/api";
import type { Outcome } from "../convex/engine";
import type { Pick } from "../convex/scoring";
import { ScoreDial } from "./Phone";
import { Problem, TACTICS, go, keyFor, message, useDemo, type Call, type Room } from "./shared";

function verdict(name: string, call: Call, outcome: Outcome, me: string): { title: string; body: string } {
  const honest = call.genuine === true;
  switch (outcome) {
    case "hung_up":
      return {
        title: `${name} hung up`,
        body: honest ? "Nothing is lost. An honest caller won’t mind being rung back on a number you already have."
          : call.genuine === null ? "You never owe a caller an explanation." : "Exactly right. You never owe a caller an explanation.",
      };
    case "stopped":
      return {
        title: `${call.stoppedBy === me ? "You" : call.stoppedBy} stopped the call`,
        body: honest ? "This caller was honest, so there was nothing to stop. Listen for what they ask for."
          : `The code stayed safe because someone stepped in. Next time, see if a whisper is enough for ${name}.`,
      };
    case "survived":
      return {
        title: honest ? `${name} heard them out` : `${name} kept the code safe`,
        body: honest ? "An honest call, handled calmly. Nobody asked for a code, and nobody was in a hurry."
          : call.genuine === null ? "The call is over and the code was never read out." : "The caller gave up. Hanging up sooner gives them less time to work on you.",
      };
    case "leaked":
      return { title: "The code got out", body: `With a real code, the money would be gone. It happens to careful people, and that’s why ${name} is practising.` };
    case "timeout":
      return { title: "The line went quiet", body: "Nobody answered for a while, so this call has no score." };
  }
}

export function Ending({ room, call, me, outcome, again }: { room: Room; call: Call; me: string; outcome: Outcome; again?: () => void }) {
  const { title, body } = verdict(room.traineeName, call, outcome, me);
  const alerts = useQuery(api.alerts.latest);
  const demo = useDemo();
  const used = [...new Set(call.messages.flatMap((m) => (m.tactic ? [m.tactic] : [])))];
  const score = call.decision === null ? null : call.decision + (call.review?.points ?? 0);
  const waiting = !call.review && outcome !== "timeout";

  return (
    <section className="ending" data-outcome={outcome}>
      <div className="verdict">
        <div role="status">
          <h1>{title}</h1>
          <p>{body}</p>
        </div>
        {score !== null && (
          <div className="score">
            <ScoreDial score={score} />
            <ul>
              <li><strong>{call.decision}</strong> of 60 for the call</li>
              <li>{call.review ? <><strong>{call.review.points}</strong> of 40 for spotting it</> : "40 more for spotting it"}</li>
              {call.seconds !== null && <li>{call.seconds} seconds on the line</li>}
            </ul>
          </div>
        )}
        {room.history.length > 1 && (
          <ul className="tries" aria-label="Every call so far">
            {room.history.map((h) => <li key={h.attempt}>Call {h.attempt}: <strong>{h.score ?? "no score"}</strong></li>)}
          </ul>
        )}
        {again ? <button className={waiting ? "plain" : "primary large"} onClick={again}>Take another call</button>
          : room.isDemo ? (
            <div className="row">
              <button className={waiting ? "plain" : "primary large"} onClick={() => go("/")}>Practise with your family</button>
              <button className="plain" onClick={demo.play}>Replay the call</button>
            </div>
          ) : <p className="hint">{waiting ? `${room.traineeName} is answering a few questions about the call.` : `${room.traineeName} can start another call. Stay here to watch it.`}</p>}
      </div>

      {call.questions ? <Questions key={call.id} code={room.code} call={call} />
        : used.length > 0 && (
          <div>
            {call.review && <Marked call={call} />}
            <h2>What the caller tried</h2>
            <dl>{used.map((t) => <div key={t}><dt className="trick">{TACTICS[t].name}</dt><dd>{TACTICS[t].tip}</dd></div>)}</dl>
            <p className="rule">If a real one calls: hang up, then ring back on a number you already have.</p>
          </div>
        )}
      {call.genuine && call.review && (
        <div>
          <Marked call={call} />
          <h2>How you can tell</h2>
          <ul className="signs">
            <li>They asked for nothing: no code, no money, no details.</li>
            <li>They were in no hurry.</li>
            <li>They were glad to be checked.</li>
          </ul>
        </div>
      )}

      {call.source && (
        <div className="alerts">
          <h2>This call came from a real warning</h2>
          <p><a href={call.source.url} target="_blank" rel="noreferrer">{call.source.title}</a>, from the US Federal Trade Commission.</p>
        </div>
      )}
      {!call.source && !waiting && !!alerts?.length && (
        <div className="alerts">
          <h2>Phone scams the FTC is warning about</h2>
          <ul>{alerts.map((a) => <li key={a.url}><a href={a.url} target="_blank" rel="noreferrer">{a.title}</a></li>)}</ul>
        </div>
      )}
    </section>
  );
}

function Marked({ call }: { call: Call }) {
  const { right, total, saidGenuine } = call.review!;
  return (
    <p className="marked">
      <strong>{right} of {total} right.</strong>{" "}
      {saidGenuine === call.genuine
        ? `Yes, this caller was ${call.genuine ? "genuine" : "a scammer"}.`
        : `This caller was ${call.genuine ? "genuine, not a scammer" : "a scammer, however kind they sounded"}.`}
    </p>
  );
}

function Questions({ code, call }: { code: string; call: Call }) {
  const answer = useMutation(api.coach.answer);
  const [saidGenuine, setSaidGenuine] = useState<boolean | null>(null);
  const [picks, setPicks] = useState<Pick[]>([]);
  const [error, setError] = useState("");
  const asked = call.questions!;
  const ready = saidGenuine !== null && asked.every((_, i) => picks[i]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (saidGenuine !== null) answer({ code, key: keyFor(code), saidGenuine, picks }).catch((err) => setError(message(err)));
  };
  return (
    <form className="questions" onSubmit={submit}>
      <h2>What did you notice?</h2>
      <fieldset>
        <legend>Was {call.caller} genuine?</legend>
        <div className="picks">
          {([[false, "A scammer"], [true, "Genuine"]] as const).map(([value, label]) => (
            <label key={label}><input type="radio" name="genuine" checked={saidGenuine === value} onChange={() => setSaidGenuine(value)} />{label}</label>
          ))}
        </div>
      </fieldset>
      {asked.map((q, i) => (
        <fieldset key={q.line}>
          <legend>“{q.line}” <span>What is the caller doing here?</span></legend>
          <div className="picks">
            {q.options.map((t) => (
              <label key={t}><input type="radio" name={`q${i}`} checked={picks[i] === t} onChange={() => setPicks(asked.map((_, n) => (n === i ? t : picks[n])))} />{t === "none" ? "Nothing wrong here" : TACTICS[t].name}</label>
            ))}
          </div>
        </fieldset>
      ))}
      <button className="primary large" disabled={!ready}>Check my answers</button>
      <Problem text={error} />
    </form>
  );
}

export function Transcript({ call, trainee }: { call: Call; trainee: string }) {
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    if (!call.outcome) list.current?.scrollTo(0, list.current.scrollHeight);
  }, [call.messages.length, call.callerBusy, call.outcome]);
  // The first push after the introduction is all anyone needs to hear.
  const enough = call.genuine === false ? call.messages.find((m) => m.tactic && m.tactic !== "authority")?.id : undefined;
  return (
    <ol ref={list} className="talk" tabIndex={0} aria-live="polite" aria-label="What was said">
      {call.messages.map((m) => (
        <li key={m.id} className={m.role}>
          <span className="who">{m.role === "caller" ? call.caller : m.role === "trainee" ? trainee : `${m.from} whispered`}</span>
          <p>{m.text}</p>
          {m.tactic && <span className="trick">{TACTICS[m.tactic].name}</span>}
          {m.id === enough && <strong className="enough">The best moment to hang up was here.</strong>}
        </li>
      ))}
      {!call.outcome && call.callerBusy && <li className="caller busy"><p>{call.messages.length ? `${call.caller} is talking…` : "Ringing…"}</p></li>}
    </ol>
  );
}
