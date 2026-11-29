// Speak replies aloud with the browser's own voices. Free and instant.
// Replies are always shown as text too, because not every device has a
// Hindi voice installed.

let cachedVoice: SpeechSynthesisVoice | null | undefined;

function hindiVoice(): SpeechSynthesisVoice | null {
  if (cachedVoice !== undefined && cachedVoice !== null) return cachedVoice;
  const voices = window.speechSynthesis.getVoices();
  cachedVoice =
    voices.find((v) => v.lang === "hi-IN" && /google/i.test(v.name)) ??
    voices.find((v) => v.lang === "hi-IN") ??
    voices.find((v) => v.lang.startsWith("hi")) ??
    null;
  return cachedVoice;
}

export function canSpeak(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function speak(text: string): void {
  if (!canSpeak() || !text) return;
  const synth = window.speechSynthesis;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const voice = hindiVoice();
  if (voice) u.voice = voice;
  u.lang = voice?.lang ?? "hi-IN";
  u.rate = 1.05;
  synth.speak(u);
}

export function stopSpeaking(): void {
  if (canSpeak()) window.speechSynthesis.cancel();
}
