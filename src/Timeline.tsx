import { useState } from "react";
import { TACTICS, type Call } from "./shared";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** The call at a glance: when each trick landed, when the family stepped in, and when it could have ended. */
export function Timeline({ call, trainee }: { call: Call; trainee: string }) {
  const [open, setOpen] = useState<string | null>(null);
  const spoken = call.messages.filter((m) => m.role !== "desk");
  const end = Math.max(call.seconds ?? 0, spoken.at(-1)?.at ?? 0, 1);
  const lanes = [
    { name: call.caller, kind: "caller", marks: spoken.filter((m) => m.role === "caller") },
    { name: "Family", kind: "family", marks: spoken.filter((m) => m.role === "family") },
    { name: trainee, kind: "trainee", marks: spoken.filter((m) => m.role === "trainee") },
  ].filter((l) => l.marks.length);
  // An introduction alone is no reason to hang up. The first push after it is.
  const enough = call.genuine === false ? spoken.find((m) => m.tactic && m.tactic !== "authority") : undefined;
  const left = (at: number) => `${(Math.min(at, end) / end) * 100}%`;
  const shown = spoken.find((m) => m.id === open);
  if (spoken.length < 2) return null;
  return (
    <section className="timeline" aria-labelledby="timeline">
      <h2 id="timeline">How the call went</h2>
      <div className="lanes">
        {lanes.map(({ name, kind, marks }) => (
          <div className="lane" key={kind} data-kind={kind}>
            <span>{name}</span>
            <div>
              {enough && <i style={{ left: left(enough.at) }} />}
              {marks.map((m) => (
                <button key={m.id} style={{ left: left(m.at) }} data-trick={!!m.tactic} aria-pressed={open === m.id}
                  aria-label={`${clock(m.at)}, ${name}${m.tactic ? `, ${TACTICS[m.tactic].name}` : ""}`}
                  onClick={() => setOpen(m.id)} onMouseEnter={() => setOpen(m.id)} onFocus={() => setOpen(m.id)} />
              ))}
            </div>
          </div>
        ))}
        <div className="lane ends"><span /><div><span>0:00</span><span>{clock(end)}</span></div></div>
      </div>
      <p aria-live="polite">
        {shown ? <><strong>{clock(shown.at)}{shown.tactic && ` ${TACTICS[shown.tactic].name}`}.</strong> “{shown.text}”</>
          : enough ? <><strong>The red line, at {clock(enough.at)},</strong> is the best moment to hang up. Yellow marks are tricks. Pick a mark to read it.</>
          : "Pick a mark to read what was said."}
      </p>
    </section>
  );
}
