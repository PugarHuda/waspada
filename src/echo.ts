const words = (text: string) => text.toLowerCase().replace(/[’'-]/g, "").match(/[a-z0-9]+/g) ?? [];
const CUTS_IN = new Set(["no", "stop", "wait", "bye", "goodbye", "hello", "who", "why"]);

/** While the caller talks, the microphone may pick them up, or just a "mm-hm". Neither is an interruption. */
export function isEcho(heard: string, saying: string): boolean {
  const said = words(heard);
  if (said.length < 2) return !CUTS_IN.has(said[0] ?? "");
  const theirs = new Set(words(saying));
  return said.filter((w) => theirs.has(w)).length / said.length >= 0.6;
}
