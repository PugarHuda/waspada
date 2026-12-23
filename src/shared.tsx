import { useMutation } from "convex/react";
import { ConvexError } from "convex/values";
import type { FunctionReturnType } from "convex/server";
import { useState } from "react";
import { api } from "../convex/_generated/api";
import type { Tactic } from "../drill/scenarios";
import { unlock } from "./voice";

export type Room = NonNullable<FunctionReturnType<typeof api.rooms.view>>;
export type Call = NonNullable<Room["call"]>;

export const TACTICS: Record<Tactic, { name: string; tip: string }> = {
  authority: { name: "Sounds official", tip: "A name, a badge or a department proves nothing. Anyone can say it." },
  fear: { name: "Scares you", tip: "Fear makes us act before we think. A pause costs nothing." },
  urgency: { name: "Rushes you", tip: "A real bank will still be there in ten minutes." },
  isolation: { name: "Cuts you off from family", tip: "Nobody honest asks you to keep a call secret." },
  secret: { name: "Asks for something risky", tip: "A code, a transfer, your screen: nobody honest rings you up to ask for these." },
  comfort: { name: "Plays nice", tip: "Kindness lowers your guard. It isn't proof." },
};

/** Who put out the warning a story came from. */
export const publisher = (url: string) => (url.includes("ic3.gov") ? "the FBI’s Internet Crime Complaint Center" : "the US Federal Trade Commission");

export const go = (path: string) => { location.hash = path; };
export const keyFor = (code: string) => sessionStorage.getItem(`waspada:${code}`) ?? undefined;
export const message = (e: unknown) =>
  e instanceof ConvexError ? String(e.data) : "That didn't go through. Check your connection and try again.";

export function useDemo() {
  const createDemo = useMutation(api.rooms.createDemo);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const play = async () => {
    unlock();
    setBusy(true);
    setError("");
    try { go(`/r/${await createDemo()}`); } catch (e) { setError(message(e)); setBusy(false); }
  };
  return { play, error, busy };
}

export function Problem({ text }: { text: string }) {
  return <p className="problem" role="alert">{text}</p>;
}
