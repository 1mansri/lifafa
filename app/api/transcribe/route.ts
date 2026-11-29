// Server side of the optional cloud speech engine (Sarvam). The key never reaches the browser.
//
// GET  -> whether it is configured: { sarvam: boolean }.
// POST -> { audio: base64 16 kHz mono WAV, dictionary: string[], lang: "hi-IN" | "en-IN" }  -> { text }.
//
// Sarvam (docs.sarvam.ai, Saaras v4): multipart form with `file`, `model`,
// `mode`, `language_code` and up to 50 `keyterms`, `api-subscription-key`
// header; clips of at most 30 seconds on this endpoint.

const SARVAM_URL = "https://api.sarvam.ai/speech-to-text";
const MAX_BASE64 = 4 * 1024 * 1024; // far above a 30-second 16 kHz clip (about 1.3 MB as base64)
const SARVAM_MAX_SECONDS = 30;

type Body = { audio?: unknown; dictionary?: unknown; lang?: unknown };

export async function GET() {
  return Response.json({ sarvam: Boolean(process.env.SARVAM_API_KEY) });
}

export async function POST(request: Request) {
  const key = process.env.SARVAM_API_KEY;
  if (!key) return Response.json({ error: "SARVAM_API_KEY not set. Using browser speech recognition instead." }, { status: 503 });

  let body: Body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Body must be JSON." }, { status: 400 });
  }
  if (typeof body.audio !== "string" || !body.audio) {
    return Response.json({ error: "Missing audio." }, { status: 400 });
  }
  if (body.audio.length > MAX_BASE64) {
    return Response.json({ error: "Recording is too long." }, { status: 413 });
  }
  const wav = Buffer.from(body.audio, "base64");
  // 16 kHz mono 16-bit: 32,000 bytes a second after the 44-byte header.
  if ((wav.length - 44) / 32000 > SARVAM_MAX_SECONDS) {
    return Response.json({ error: "Sarvam takes up to 30 seconds at a time. Say one or two entries, then stop." }, { status: 413 });
  }
  const dictionary = Array.isArray(body.dictionary)
    ? [...new Set(body.dictionary.filter((w): w is string => typeof w === "string" && w.length > 0 && w.length <= 64))]
    : [];
  const lang = body.lang === "en-IN" ? "en-IN" : "hi-IN";

  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(wav)], { type: "audio/wav" }), "entry.wav");
  form.append("model", process.env.SARVAM_MODEL || "saaras:v4");
  // "transcribe" writes amounts as digits ("1101"), which the parser reads exactly.
  form.append("mode", "transcribe");
  // Hindi desk: Hindi with English mixed in. English desk: let Sarvam detect the language,
  // since names and amounts are often still said in Hindi.
  form.append("language_code", lang === "hi-IN" ? "hi-IN" : "unknown");
  // The register's family names and places, so names heard before are recognised again.
  if (dictionary.length) form.append("keyterms", JSON.stringify(dictionary.slice(0, 50)));

  try {
    const res = await fetch(process.env.SARVAM_API_URL || SARVAM_URL, {
      method: "POST",
      headers: { "api-subscription-key": key },
      body: form,
      signal: AbortSignal.timeout(30_000),
    });
    const data = (await res.json().catch(() => ({}))) as { transcript?: string; error?: { message?: string }; message?: string };
    if (!res.ok) {
      const detail = data.error?.message ?? data.message ?? `Sarvam returned ${res.status}`;
      return Response.json({ error: `Sarvam: ${detail}` }, { status: 502 });
    }
    return Response.json({ text: data.transcript ?? "" });
  } catch (err) {
    const message = err instanceof Error && err.name === "TimeoutError" ? "Sarvam did not answer in time." : "Could not reach Sarvam.";
    return Response.json({ error: message }, { status: 502 });
  }
}
