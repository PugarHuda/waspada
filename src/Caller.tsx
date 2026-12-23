import { useMutation } from "convex/react";
import { useState } from "react";
import { api } from "../convex/_generated/api";
import { Problem, TACTICS, message, type Call, type Room } from "./shared";

/** Playing the scammer shows how the tricks work from the inside. */
export function Swap({ room, me, took }: { room: Room; me: string; took: (key: string) => void }) {
  const play = useMutation(api.coach.playCaller);
  const [error, setError] = useState("");
  if (room.actor) {
    return <p role="status"><strong>{room.actor.isMe ? "You’ll play the next caller." : `${room.actor.name} will play the next caller.`}</strong>{room.actor.isMe && ` You’ll be dealt a scammer or an honest one when ${room.traineeName} picks up. Don’t tell them which.`}</p>;
  }
  return (
    <div>
      <button className="plain" onClick={() => play({ code: room.code, name: me }).then(took, (e) => setError(message(e)))}>I’ll play the caller</button>
      <p className="hint">You choose the caller’s lines, and an AI voice says them.</p>
      <Problem text={error} />
    </div>
  );
}

/** The caller's side of the phone. Only written lines, so it stays a drill. */
export function Lines({ call, choices, code, secret, trainee }: { call: Call; choices: NonNullable<Call["choices"]>; code: string; secret: string; trainee: string }) {
  const choose = useMutation(api.calls.choose);
  const [error, setError] = useState("");
  const honest = choices.every((c) => !c.tactic);
  const ready = call.callerBusy && call.messages.length > 0;
  return (
    <section className="lines" aria-labelledby="lines">
      <h2 id="lines">You are {call.caller}, {honest ? "an honest caller" : "a scammer"}</h2>
      <p aria-live="polite">{ready ? `${trainee} answered. Say something in 15 seconds, or ${call.caller} carries on alone.` : `Wait for ${trainee} to answer.`}</p>
      {choices.map((c) => (
        <button key={c.text} disabled={!ready} onClick={() => { setError(""); choose({ code, key: secret, line: c.line }).catch((e) => setError(message(e))); }}>
          {c.tactic && <strong>{TACTICS[c.tactic].name}</strong>}
          <span>{c.text}</span>
        </button>
      ))}
      <Problem text={error} />
    </section>
  );
}
