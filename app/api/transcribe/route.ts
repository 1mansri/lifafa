// Server side of the Wispr Flow integration. The key never reaches the browser.
//
// GET  -> tells the page whether Wispr is configured.
// POST -> { audio: base64 16 kHz mono WAV, dictionary: string[], language: string[] }
//         forwarded to Wispr's REST transcription endpoint; returns { text }.
//
// Request format from Wispr's API docs (api-docs.wisprflow.ai): JSON body
// with `audio` (required), `language` (ISO 639-1 codes) and `context`
// (with `dictionary_context` for uncommon names), bearer-token auth.

const DEFAULT_URL = "https://platform-api.wisprflow.ai/api/v1/dash/api";
const MAX_BASE64 = 25 * 1024 * 1024 * 1.37; // Wispr's 25 MB audio limit, base64-encoded

export async function GET() {
  return Response.json({ wispr: Boolean(process.env.WISPR_API_KEY) });
}

export async function POST(request: Request) {
  const key = process.env.WISPR_API_KEY;
  if (!key) {
    return Response.json({ error: "WISPR_API_KEY not set. Using browser speech recognition instead." }, { status: 503 });
  }

  let body: { audio?: unknown; dictionary?: unknown; language?: unknown };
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

  const dictionary = Array.isArray(body.dictionary)
    ? body.dictionary.filter((w): w is string => typeof w === "string" && w.length < 60).slice(0, 200)
    : [];
  const language = Array.isArray(body.language)
    ? body.language.filter((l): l is string => typeof l === "string" && /^[a-z]{2}$/.test(l)).slice(0, 3)
    : [];

  try {
    const res = await fetch(process.env.WISPR_API_URL || DEFAULT_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        audio: body.audio,
        ...(language.length ? { language } : {}),
        context: {
          app: { name: "Lifafa shagun register", type: "other" },
          dictionary_context: dictionary,
        },
      }),
      signal: AbortSignal.timeout(30_000),
    });
    const data = (await res.json().catch(() => ({}))) as { text?: string; detail?: unknown };
    if (!res.ok) {
      const detail = typeof data.detail === "string" ? data.detail : `Wispr returned ${res.status}`;
      return Response.json({ error: detail }, { status: 502 });
    }
    return Response.json({ text: data.text ?? "" });
  } catch (err) {
    const message = err instanceof Error && err.name === "TimeoutError" ? "Wispr did not answer in time." : "Could not reach Wispr.";
    return Response.json({ error: message }, { status: 502 });
  }
}
