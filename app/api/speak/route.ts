// Spoken replies through Sarvam's Bulbul voices, when SARVAM_API_KEY is set.
// Without a key the page speaks with the browser's own voice instead.
//
// POST { text, lang: "hi" | "en" } -> audio/mpeg
//
// Sarvam (docs.sarvam.ai, Bulbul v4 Flash): JSON body with `text`,
// `language_code`, `model`, `speaker`; response `audios[0]` is base64 audio.

const SARVAM_TTS_URL = "https://api.sarvam.ai/text-to-speech";
const MAX_CHARS = 600; // a desk reply is one or two short sentences

export async function POST(request: Request) {
  const key = process.env.SARVAM_API_KEY;
  if (!key) return Response.json({ error: "SARVAM_API_KEY not set. Using the browser's voice instead." }, { status: 503 });

  let body: { text?: unknown; lang?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Body must be JSON." }, { status: 400 });
  }
  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (!text) return Response.json({ error: "Missing text." }, { status: 400 });
  if (text.length > MAX_CHARS) return Response.json({ error: "Text is too long." }, { status: 413 });
  const hindi = body.lang !== "en";

  try {
    const res = await fetch(process.env.SARVAM_TTS_URL || SARVAM_TTS_URL, {
      method: "POST",
      headers: { "api-subscription-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({
        text,
        language_code: hindi ? "hi-IN" : "en-IN",
        model: process.env.SARVAM_TTS_MODEL || "bulbul:v4-flash",
        // A voice made for reading numbers: amounts are most of what the desk says.
        speaker: hindi ? process.env.SARVAM_VOICE_HI || "ishita_hi_numbers" : process.env.SARVAM_VOICE_EN || "ishita_en_numbers",
        // A little brisk: the desk is busy, and the reply is on screen too.
        pace: 1.1,
        speech_sample_rate: 24000,
        output_audio_codec: "mp3",
      }),
      signal: AbortSignal.timeout(20_000),
    });
    const data = (await res.json().catch(() => ({}))) as { audios?: string[]; error?: { message?: string }; message?: string };
    if (!res.ok || !data.audios?.[0]) {
      const detail = data.error?.message ?? data.message ?? `Sarvam returned ${res.status}`;
      return Response.json({ error: `Sarvam: ${detail}` }, { status: 502 });
    }
    return new Response(new Uint8Array(Buffer.from(data.audios[0], "base64")), {
      headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" },
    });
  } catch (err) {
    const message = err instanceof Error && err.name === "TimeoutError" ? "Sarvam did not answer in time." : "Could not reach Sarvam.";
    return Response.json({ error: message }, { status: 502 });
  }
}
