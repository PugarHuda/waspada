import { isEcho } from "./echo";

// Microphone to AssemblyAI streaming speech-to-text, and playing the caller's voice.

const SAMPLE_RATE = 16000;
const WORKLET = `registerProcessor("pcm", class extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Int16Array(800); this.n = 0; }
  process([input]) {
    for (const s of input[0] ?? []) {
      this.buf[this.n++] = Math.max(-1, Math.min(1, s)) * 32767;
      if (this.n === 800) { this.port.postMessage(this.buf.slice().buffer); this.n = 0; }
    }
    return true;
  }
});`;

export type Mic = { stop: () => void };

export async function listen(
  token: string,
  terms: string[],
  on: { partial: (text: string) => void; final: (text: string) => void; closed: () => void },
): Promise<Mic> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
  });
  const audio = new AudioContext({ sampleRate: SAMPLE_RATE });
  const query = new URLSearchParams({
    sample_rate: String(SAMPLE_RATE),
    speech_model: "assemblyai-stt-3-7-realtime-agent",
    // The words the score depends on: the family word, who is calling, and the ways to end or lose the call.
    keyterms_prompt: JSON.stringify(terms),
    token,
  });
  const socket = new WebSocket(`wss://streaming.assemblyai.com/v3/ws?${query}`);
  let stopped = false;
  // Did this turn start while the caller was still talking?
  let over = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    // Without Terminate the session keeps billing until its cap.
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: "Terminate" }));
    setTimeout(() => socket.close(), 500);
    stream.getTracks().forEach((t) => t.stop());
    void audio.close();
    on.closed();
  };
  socket.onclose = stop;
  socket.onerror = stop;
  socket.onmessage = (event) => {
    if (stopped) return;
    const msg = JSON.parse(event.data as string) as { type: string; transcript?: string; end_of_turn?: boolean };
    if (msg.type !== "Turn" || !msg.transcript) return;
    over ||= busy;
    if (over && isEcho(msg.transcript, saying)) {
      if (msg.end_of_turn) { over = false; on.partial(""); }
      return;
    }
    // A real interruption stops the caller, as it would on the phone.
    if (busy) hush();
    if (msg.end_of_turn) over = false;
    if (msg.end_of_turn) on.final(msg.transcript);
    else on.partial(msg.transcript);
  };
  try {
    const url = URL.createObjectURL(new Blob([WORKLET], { type: "text/javascript" }));
    await audio.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    const node = new AudioWorkletNode(audio, "pcm");
    node.port.onmessage = ({ data }) => {
      if (socket.readyState === WebSocket.OPEN) socket.send(data as ArrayBuffer);
    };
    audio.createMediaStreamSource(stream).connect(node);
  } catch (error) {
    stop();
    throw error;
  }
  return { stop };
}

type Line = { text: string; url: string | null };

// One element for every line: iPhones only let it play once a tap has started it.
const player = new Audio();
let bell: AudioContext | undefined;
let queue: Line[] = [];
let busy = false;
let saying = "";

/** Call this from a tap or click, before any sound is due. */
export function unlock() {
  bell ??= new AudioContext();
  void bell.resume();
  if (busy) return;
  player.src = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";
  player.play().catch(() => {});
}

const playClip = (url: string) => new Promise<void>((resolve, reject) => {
  player.onended = player.onpause = () => resolve();
  player.onerror = () => reject(new Error("clip failed"));
  player.src = url;
  player.play().catch(reject);
});

/** The browser's own voice, for when there is no recording. */
const readOut = (text: string) => new Promise<void>((resolve) => {
  const line = new SpeechSynthesisUtterance(text);
  line.lang = "en-US";
  line.onend = line.onerror = () => resolve();
  // Some browsers never report the end.
  setTimeout(resolve, 3000 + text.length * 110);
  speechSynthesis.speak(line);
});

/** Lines wait their turn, so two people never talk over each other. */
export async function speak(line: Line, blocked: () => void) {
  queue.push(line);
  if (busy) return;
  busy = true;
  for (let next = queue.shift(); next; next = queue.shift()) {
    const { text, url } = next;
    saying = text;
    try {
      await (url ? playClip(url) : readOut(text));
    } catch (e) {
      if (e instanceof DOMException && e.name === "NotAllowedError") { queue = []; blocked(); }
      else if (!(e instanceof DOMException && e.name === "AbortError")) await readOut(text);
    }
  }
  busy = false;
}

export function hush() {
  queue = [];
  player.pause();
  speechSynthesis.cancel();
}

/** Two short rings, and a buzz on phones that can. */
export function ring() {
  navigator.vibrate?.([350, 150, 350]);
  if (bell?.state !== "running") return;
  const volume = bell.createGain();
  volume.gain.value = 0;
  volume.connect(bell.destination);
  for (const start of [0, 0.5]) {
    volume.gain.setTargetAtTime(0.09, bell.currentTime + start, 0.01);
    volume.gain.setTargetAtTime(0, bell.currentTime + start + 0.35, 0.03);
  }
  for (const pitch of [440, 480]) {
    const tone = new OscillatorNode(bell, { frequency: pitch });
    tone.connect(volume);
    tone.start();
    tone.stop(bell.currentTime + 1.1);
  }
}
