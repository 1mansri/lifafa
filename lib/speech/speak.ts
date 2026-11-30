// Speak replies aloud. With a Sarvam key on the server, replies use Sarvam's
// natural Hindi and Indian English voices (/api/speak); otherwise, or if that
// fails, the browser's own voices. Replies are always shown as text too,
// because not every device has a Hindi voice installed.

export type SpeakLang = "hi" | "en";

const cached: Partial<Record<SpeakLang, SpeechSynthesisVoice | null>> = {};

function voiceFor(lang: SpeakLang): SpeechSynthesisVoice | null {
  if (cached[lang]) return cached[lang]!;
  const voices = window.speechSynthesis.getVoices();
  const pick =
    lang === "hi"
      ? voices.find((v) => v.lang === "hi-IN" && /google/i.test(v.name)) ??
        voices.find((v) => v.lang === "hi-IN") ??
        voices.find((v) => v.lang.startsWith("hi"))
      : voices.find((v) => v.lang === "en-IN" && /google/i.test(v.name)) ??
        voices.find((v) => v.lang === "en-IN") ??
        voices.find((v) => v.lang.startsWith("en"));
  // Voices load late on some browsers: only remember a real find.
  if (pick) cached[lang] = pick;
  return pick ?? null;
}

export function canSpeak(): boolean {
  return typeof window !== "undefined" && ("speechSynthesis" in window || "Audio" in window);
}

function speakBrowser(text: string, lang: SpeakLang): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  const synth = window.speechSynthesis;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const voice = voiceFor(lang);
  if (voice) u.voice = voice;
  u.lang = voice?.lang ?? (lang === "hi" ? "hi-IN" : "en-IN");
  u.rate = 1.05;
  synth.speak(u);
}

// --- Sarvam voice ----------------------------------------------------------------

let player: HTMLAudioElement | null = null;
let pending: AbortController | null = null;
/** Recent replies, so "hear it again" replays without another request. */
const clips = new Map<string, string>();

function audioEl(): HTMLAudioElement {
  if (!player) player = new Audio();
  return player;
}

/**
 * Call from a tap (the mic button): phones only let a page play sound it was
 * allowed to start in a user gesture, so the player is started silently here
 * and reused for every reply.
 */
export function primeAudio(): void {
  if (typeof window === "undefined" || !("Audio" in window)) return;
  const a = audioEl();
  if (a.src) return;
  a.src = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";
  a.play().catch(() => {});
}

async function speakSarvam(text: string, lang: SpeakLang): Promise<boolean> {
  const id = `${lang}:${text}`;
  let url = clips.get(id);
  if (!url) {
    pending = new AbortController();
    try {
      const res = await fetch("/api/speak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, lang }),
        signal: pending.signal,
      });
      if (!res.ok) return false;
      url = URL.createObjectURL(await res.blob());
    } catch (err) {
      // Stopped on purpose (a new reply, or the mic): nothing more to say.
      return err instanceof Error && err.name === "AbortError";
    } finally {
      pending = null;
    }
    clips.set(id, url);
    if (clips.size > 30) {
      const [oldId, oldUrl] = clips.entries().next().value as [string, string];
      URL.revokeObjectURL(oldUrl);
      clips.delete(oldId);
    }
  }
  const a = audioEl();
  a.src = url;
  try {
    await a.play();
    return true;
  } catch {
    return false;
  }
}

/** Say a reply: Sarvam's voice when `natural` (a key is set), else the browser's. Falls back on failure. */
export function speak(text: string, lang: SpeakLang = "hi", natural = false): void {
  if (!text || typeof window === "undefined") return;
  stopSpeaking();
  if (!natural) return speakBrowser(text, lang);
  void speakSarvam(text, lang).then((ok) => {
    if (!ok) speakBrowser(text, lang);
  });
}

export function stopSpeaking(): void {
  if (typeof window === "undefined") return;
  pending?.abort();
  pending = null;
  if (player && !player.paused) player.pause();
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
}
