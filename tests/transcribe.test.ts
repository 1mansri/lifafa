import { test } from "node:test";
import assert from "node:assert/strict";
import { GET, POST } from "../app/api/transcribe/route";

/** A silent 16 kHz mono 16-bit WAV of the given length, base64-encoded. */
function wav(seconds: number): string {
  const n = Math.round(seconds * 16000);
  const buf = Buffer.alloc(44 + n * 2);
  buf.write("RIFF", 0);
  buf.write("WAVE", 8);
  return buf.toString("base64");
}

function post(body: object) {
  return POST(new Request("http://localhost/api/transcribe", { method: "POST", body: JSON.stringify(body) }));
}

test("no key: the page is told so, and transcription says 'key not set'", async () => {
  delete process.env.SARVAM_API_KEY;
  assert.deepEqual(await (await GET()).json(), { sarvam: false });
  const res = await post({ audio: wav(1), dictionary: [], lang: "hi-IN" });
  assert.equal(res.status, 503);
  assert.match((await res.json()).error, /SARVAM_API_KEY not set/);
});

test("Sarvam: Saaras v4 with the register's names as keyterms, key kept on the server", async () => {
  process.env.SARVAM_API_KEY = "test-key";
  const realFetch = globalThis.fetch;
  let seen: { url: string; headers: Headers; form: FormData } | undefined;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    seen = { url, headers: new Headers(init.headers), form: init.body as FormData };
    return Response.json({ request_id: "r1", transcript: "शर्मा जी कानपुर वाले 1101", language_code: "hi-IN" });
  }) as typeof fetch;
  try {
    const names = Array.from({ length: 70 }, (_, i) => `Name${i}`);
    assert.deepEqual(await (await GET()).json(), { sarvam: true });
    const res = await post({ audio: wav(2), dictionary: ["Sharma", "Kanpur", ...names], lang: "hi-IN" });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { text: "शर्मा जी कानपुर वाले 1101" });
    assert.equal(seen?.url, "https://api.sarvam.ai/speech-to-text");
    assert.equal(seen?.headers.get("api-subscription-key"), "test-key");
    assert.equal(seen?.form.get("model"), "saaras:v4");
    assert.equal(seen?.form.get("mode"), "transcribe");
    assert.equal(seen?.form.get("language_code"), "hi-IN");
    const keyterms = JSON.parse(String(seen?.form.get("keyterms")));
    assert.equal(keyterms.length, 50);
    assert.equal(keyterms[0], "Sharma");
    assert.ok(seen?.form.get("file") instanceof Blob);
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.SARVAM_API_KEY;
  }
});

test("Sarvam: clips over 30 seconds are refused before calling out", async () => {
  process.env.SARVAM_API_KEY = "test-key";
  try {
    const res = await post({ audio: wav(31), dictionary: [], lang: "en-IN" });
    assert.equal(res.status, 413);
  } finally {
    delete process.env.SARVAM_API_KEY;
  }
});
