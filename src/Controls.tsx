import { useAction, useMutation } from "convex/react";
import { useEffect, useRef, useState } from "react";
import { api } from "../convex/_generated/api";
import { HELPS, type Whisper } from "../drill/coaching";
import { numbers, type Rang } from "../drill/callback";
import { FAMILY, type Trap } from "../drill/scenarios";
import { Problem, message, type Call, type Room } from "./shared";
import { listen, type Mic } from "./voice";

const REFUSE: Record<Trap, string> = {
  code: "Don’t read out the code",
  transfer: "Don’t send any money",
  remote: "Don’t let them in",
};
const whispers = (trap: Trap, org: string): Array<[Whisper, string]> => [
  ["breathe", "Take a breath"],
  ["ask_branch", org === FAMILY ? "Ask for the family word" : "Ask which branch"],
  ["call_back", "Ring them back yourself"],
  ["no_code", REFUSE[trap]],
  ["hang_up", "Hang up now"],
];

/** The family's controls. Whispering comes first: the aim is that the person on the phone ends it alone. */
export function Coach({ call, code, me, trainee, guide }: { call: Call; code: string; me: string; trainee: string; guide: boolean }) {
  const stop = useMutation(api.coach.stop);
  const whisper = useMutation(api.coach.send);
  const [error, setError] = useState("");
  const said = call.messages.findLast((m) => m.role === "family");
  // In the demo we point at a good answer. A real family has to choose, because that is what gets scored.
  const heard = call.messages.findLastIndex((m) => m.role === "caller");
  const tactic = call.messages[heard]?.tactic;
  const answered = call.messages.slice(heard + 1).some((m) => m.role === "family");
  const hint = guide && tactic && !answered ? HELPS[tactic][0] : undefined;
  const run = (work: Promise<null>) => { setError(""); work.catch((e) => setError(message(e))); };
  return (
    <>
      <section className="whispers" aria-labelledby="whisper">
        <h2 id="whisper">{hint ? `${trainee} needs you` : `Whisper to ${trainee}`}</h2>
        <div>{whispers(call.trap, call.org).map(([id, label]) => (
          <button key={id} data-hint={id === hint} onClick={() => run(whisper({ code, name: me, whisper: id }))}>{label}</button>
        ))}</div>
        <p aria-live="polite">{said ? `${said.from === me ? "You" : said.from} whispered: “${said.text}”` : guide ? "Pick one before she answers. The caller can’t hear you." : "The caller can’t hear you."}</p>
      </section>
      <div className="bar">
        <button className="stop cut" onClick={() => run(stop({ code, name: me }))}>Cut the line</button>
      </div>
      <p className="hint">Cutting the line ends the call for everyone. It’s the last resort.</p>
      <Problem text={error} />
    </>
  );
}

/** What a caller might be after. Honest calls come with one too, so it gives nothing away. */
function Screen({ call, giveIn }: { call: Call; giveIn: () => void }) {
  if (call.trap === "code") {
    return (
      <div className="sms">
        <span>New text message</span>
        <p>Your code is <strong>{call.practiceCode?.replace(/(...)/, "$1 ")}</strong>. Never share it with anyone.</p>
      </div>
    );
  }
  const money = call.trap === "transfer";
  return (
    <div className="sms">
      <span>{money ? "Your pretend bank app" : "Your pretend computer"}</span>
      <p>{money ? <>Transfer waiting: <strong>1,900 dollars</strong></> : "Someone wants to see and control this screen."}</p>
      <button onClick={giveIn}>{money ? "Send" : "Allow"}</button>
    </div>
  );
}

const QUICK = ["Who is this?", "What’s our family word?", "What should I do?", "No, I won’t do that"];

/** Three numbers, in an order that changes, so the right one has to be thought about. */
function RingBack({ call, ring }: { call: Call; ring: (to: Rang) => void }) {
  const names = numbers(call.org);
  const order: Rang[] = ["own", "incoming", "search"];
  const turn = call.attempt % 3;
  return (
    <details className="ringback">
      <summary>Hang up and ring them back</summary>
      <p>Which number would you use?</p>
      {[...order.slice(turn), ...order.slice(0, turn)].map((to) => <button key={to} className="plain wide" onClick={() => ring(to)}>{names[to]}</button>)}
    </details>
  );
}

export function TraineeControls({ room, call, secret }: { room: Room; call: Call; secret: string }) {
  const args = { code: room.code, key: secret };
  const say = useMutation(api.calls.say);
  const hangUp = useMutation(api.calls.hangUp);
  const giveIn = useMutation(api.calls.giveIn);
  const callBack = useMutation(api.calls.callBack);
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
      <Screen call={call} giveIn={() => giveIn(args).catch((e) => setError(message(e)))} />
      {room.word && <p className="word">Your pretend family word is <strong>{room.word}</strong></p>}
      {room.voiceReady && <Microphone args={args} send={send} terms={[room.word, call.caller, call.org, "family word", "hang up", "ring you back", "press send", "press allow"].filter((t) => t !== null)} />}
      <form className="reply" onSubmit={(e) => { e.preventDefault(); send(text); setText(""); }}>
        <label htmlFor="reply">Your reply</label>
        <div className="row">
          <input id="reply" value={text} onChange={(e) => setText(e.target.value)} maxLength={400} autoComplete="off" />
          <button className="primary">Say it</button>
        </div>
      </form>
      <div className="quick">{QUICK.map((q) => <button key={q} className="plain" onClick={() => send(q)}>{q}</button>)}</div>
      <RingBack call={call} ring={(to) => callBack({ ...args, to }).catch((e) => setError(message(e)))} />
      <Problem text={error} />
      <div className="bar">
        <button className="stop wide" onClick={() => hangUp(args).catch((e) => setError(message(e)))}>Hang up</button>
      </div>
    </>
  );
}

function Microphone({ args, send, terms }: { args: { code: string; key: string }; send: (t: string) => void; terms: string[] }) {
  const token = useAction(api.speech.token);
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
      const opened = await listen(t, terms, {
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
