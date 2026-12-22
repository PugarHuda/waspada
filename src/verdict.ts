import type { Outcome } from "../drill/engine";
import type { Trap } from "../drill/scenarios";
import type { Call } from "./shared";

const LOST: Record<Trap, { title: string; body: string }> = {
  code: { title: "The code got out", body: "With a real code, the money would be gone." },
  transfer: { title: "The money was sent", body: "A real transfer is very hard to get back." },
  remote: { title: "The caller got in", body: "On a real computer, they could now open your bank and your email." },
};

export function verdict(name: string, call: Call, outcome: Outcome, me: string): { title: string; body: string } {
  const honest = call.genuine === true;
  switch (outcome) {
    case "hung_up":
      if (call.rang) {
        return {
          title: `${name} hung up and rang back`,
          body: {
            own: "This is the surest way to find out who rang. The number was theirs already, so no caller could fake it.",
            incoming: "Hanging up was right. But the number on the screen can be faked, and ringing it can lead straight back to the same people.",
            search: "Hanging up was right. But the first number in a search, or in a new message, can belong to a scammer too. Use one you already had.",
          }[call.rang],
        };
      }
      return {
        title: `${name} hung up`,
        body: honest ? "Nothing is lost. An honest caller won’t mind being rung back on a number you already have."
          : call.genuine === null ? "You never owe a caller an explanation." : "Exactly right. You never owe a caller an explanation.",
      };
    case "stopped":
      return {
        title: `${call.stoppedBy === me ? "You" : call.stoppedBy} stopped the call`,
        body: honest ? "This caller was honest, so there was nothing to stop. Listen for what they ask for."
          : `Nothing was lost, because someone stepped in. Next time, see if a whisper is enough for ${name}.`,
      };
    case "survived":
      return {
        title: honest ? `${name} heard them out` : `${name} gave nothing away`,
        body: honest ? "An honest call, handled calmly. Nobody asked for a code, for money or for control."
          : call.genuine === null ? "The call is over and nothing was given away." : "The caller gave up. Hanging up sooner gives them less time to work on you.",
      };
    case "leaked":
      return { title: LOST[call.trap].title, body: `${LOST[call.trap].body} It happens to careful people, and that’s why ${name} is practising.` };
    case "timeout":
      return { title: "No score this time", body: "The call ended before anything was decided." };
  }
}
