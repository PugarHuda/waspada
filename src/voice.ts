// Microphone to AssemblyAI streaming speech-to-text, and the browser's own voice for the caller.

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
  on: { partial: (text: string) => void; final: (text: string) => void; closed: () => void },
): Promise<Mic> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
  });
  const audio = new AudioContext({ sampleRate: SAMPLE_RATE });
  const query = new URLSearchParams({
    sample_rate: String(SAMPLE_RATE),
    speech_model: "assemblyai-stt-3-7-realtime-agent",
    token,
  });
  const socket = new WebSocket(`wss://streaming.assemblyai.com/v3/ws?${query}`);
  let stopped = false;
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
    if (msg.end_of_turn) on.final(msg.transcript);
    else on.partial(msg.transcript);
  };
  try {
    const url = URL.createObjectURL(new Blob([WORKLET], { type: "text/javascript" }));
    await audio.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    const node = new AudioWorkletNode(audio, "pcm");
    node.port.onmessage = ({ data }) => {
      // Don't transcribe our own caller coming back through the speaker.
      if (socket.readyState === WebSocket.OPEN && !speechSynthesis.speaking) socket.send(data as ArrayBuffer);
    };
    audio.createMediaStreamSource(stream).connect(node);
  } catch (error) {
    stop();
    throw error;
  }
  return { stop };
}

export function speak(text: string) {
  const line = new SpeechSynthesisUtterance(text);
  line.lang = "en-US";
  line.rate = 1.02;
  speechSynthesis.speak(line);
}

export const hush = () => speechSynthesis.cancel();
