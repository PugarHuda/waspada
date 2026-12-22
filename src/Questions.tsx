import { useMutation } from "convex/react";
import { useState, type FormEvent } from "react";
import { api } from "../convex/_generated/api";
import type { Pick } from "../convex/scoring";
import { Problem, TACTICS, keyFor, message, type Call } from "./shared";

export function Marked({ call }: { call: Call }) {
  const { right, total, saidGenuine, missed = [] } = call.review!;
  return (
    <p className="marked">
      <strong>{right} of {total} right.</strong>{" "}
      {saidGenuine === call.genuine
        ? `Yes, this caller was ${call.genuine ? "genuine" : "a scammer"}.`
        : `This caller was ${call.genuine ? "genuine, not a scammer" : "a scammer, however kind they sounded"}.`}
      {missed.length > 0 && ` Next time you’ll be asked again about ${missed.map((t) => `“${TACTICS[t].name}”`).join(" and ")}.`}
    </p>
  );
}

export function Questions({ code, call }: { code: string; call: Call }) {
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
