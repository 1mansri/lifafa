// Speak replies aloud with the browser's own voices. Free and instant.
// Replies are always shown as text too, because not every device has a
// Hindi (or Indian English) voice installed.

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
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function speak(text: string, lang: SpeakLang = "hi"): void {
  if (!canSpeak() || !text) return;
  const synth = window.speechSynthesis;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const voice = voiceFor(lang);
  if (voice) u.voice = voice;
  u.lang = voice?.lang ?? (lang === "hi" ? "hi-IN" : "en-IN");
  u.rate = 1.05;
  synth.speak(u);
}

export function stopSpeaking(): void {
  if (canSpeak()) window.speechSynthesis.cancel();
}
