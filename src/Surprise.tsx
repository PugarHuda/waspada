import { useMutation } from "convex/react";
import { useEffect, useState } from "react";
import { api } from "../convex/_generated/api";
import { Problem, message, type Room } from "./shared";
import { ring, unlock } from "./voice";

/** Real scams don't wait until you're ready. Agree to a call, then get on with your day. */
export function Surprise({ room, secret, answer }: { room: Room; secret: string; answer: () => void }) {
  const ask = useMutation(api.calls.surprise);
  const [error, setError] = useState("");
  const { code, phone } = room;
  const set = (minutes: 0 | 10 | 60) => {
    unlock();
    setError("");
    // Asked for here because browsers only allow it after a tap. Saying no is fine: the page still rings.
    if (minutes && "Notification" in window && Notification.permission === "default") void Notification.requestPermission();
    ask({ code, key: secret, minutes }).catch((e) => setError(message(e)));
  };
  useEffect(() => {
    if (phone !== "ringing") return;
    ring();
    const again = setInterval(ring, 3000);
    let note: Notification | undefined;
    // Phones only allow these from a service worker, and throw.
    try { if (document.hidden && Notification.permission === "granted") note = new Notification("Your practice phone is ringing", { body: "Answer it in Waspada." }); } catch { /* the page still rings */ }
    return () => { clearInterval(again); note?.close(); };
  }, [phone]);

  if (phone === "ringing") {
    return (
      <div className="surprise" data-ringing role="alert">
        <h2>Your phone is ringing</h2>
        <div className="row"><button className="primary large" onClick={answer}>Pick up</button><button className="plain" onClick={() => set(0)}>Let it ring out</button></div>
      </div>
    );
  }
  if (phone === "expecting") {
    return (
      <div className="surprise">
        <h2>A call is on its way</h2>
        <p>Get on with something else. Keep this page open, with your sound on.</p>
        <button className="link" onClick={() => set(0)}>Call it off</button>
      </div>
    );
  }
  return (
    <div className="surprise">
      <h2>Or be caught off guard</h2>
      <p>Real scams don’t wait until you’re ready. We’ll ring this page at a moment you can’t guess.</p>
      <div className="row"><button className="plain" onClick={() => set(10)}>Within ten minutes</button><button className="plain" onClick={() => set(60)}>Within the hour</button></div>
      <Problem text={error} />
    </div>
  );
}
