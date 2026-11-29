// Speech to text with the browser's built-in recogniser (Chrome, Edge).
// Needs no key. Chrome sends the audio to its own speech service, so it needs
// internet, and the microphone only works on https or localhost.

type RecognitionResult = { transcript: string };
type RecognitionEvent = { resultIndex: number; results: ArrayLike<ArrayLike<RecognitionResult> & { isFinal: boolean }> };
type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((e: RecognitionEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};

function ctor(): (new () => Recognition) | undefined {
  if (typeof window === "undefined") return undefined;
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

export function browserSpeechAvailable(): boolean {
  return Boolean(ctor());
}

export type ListenHandlers = {
  onInterim: (text: string) => void;
  onFinal: (text: string) => void;
  onError: (message: string) => void;
  onEnd: () => void;
};

const ERRORS: Record<string, string> = {
  "not-allowed": "Microphone permission was refused.",
  "service-not-allowed": "This browser blocked speech recognition. Use Chrome, or type below.",
  "no-speech": "Kuch sunai nahi diya. Phir se boliye.",
  network: "Speech recognition needs internet in Chrome.",
  "audio-capture": "No microphone found.",
};

/** Listen for one sentence. Returns a function that stops listening. */
export function listenOnce(lang: string, h: ListenHandlers): () => void {
  const C = ctor();
  if (!C) {
    h.onError("This browser has no speech recognition. Use Chrome or Edge, or type below.");
    h.onEnd();
    return () => {};
  }
  const rec = new C();
  rec.lang = lang;
  rec.interimResults = true;
  rec.continuous = false;
  rec.maxAlternatives = 1;
  let final = "";
  rec.onresult = (e) => {
    let interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) final += r[0].transcript;
      else interim += r[0].transcript;
    }
    h.onInterim((final + " " + interim).trim());
  };
  rec.onerror = (e) => {
    if (e.error !== "aborted") h.onError(ERRORS[e.error] ?? `Speech error: ${e.error}`);
  };
  rec.onend = () => {
    if (final.trim()) h.onFinal(final.trim());
    h.onEnd();
  };
  rec.start();
  return () => rec.stop();
}
