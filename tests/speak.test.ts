import { test } from "node:test";
import assert from "node:assert/strict";
import { POST } from "../app/api/speak/route";

function post(body: object) {
  return POST(new Request("http://localhost/api/speak", { method: "POST", body: JSON.stringify(body) }));
}

test("spoken replies: no key means 'key not set' (the page uses the browser's voice)", async () => {
  delete process.env.SARVAM_API_KEY;
  const res = await post({ text: "लिख लिया।", lang: "hi" });
  assert.equal(res.status, 503);
  assert.match((await res.json()).error, /SARVAM_API_KEY not set/);
});

test("spoken replies: Sarvam Bulbul, Hindi voice, audio returned to the page", async () => {
  process.env.SARVAM_API_KEY = "test-key";
  const realFetch = globalThis.fetch;
  let sent: { url: string; key: string | null; body: Record<string, unknown> } | undefined;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    sent = { url, key: new Headers(init.headers).get("api-subscription-key"), body: JSON.parse(String(init.body)) };
    return Response.json({ request_id: "r1", audios: [Buffer.from("ID3-fake-mp3").toString("base64")] });
  }) as typeof fetch;
  try {
    const res = await post({ text: "लिख लिया। पिछली बार इक्कीस सौ।", lang: "hi" });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("content-type"), "audio/mpeg");
    assert.equal(Buffer.from(await res.arrayBuffer()).toString(), "ID3-fake-mp3");
    assert.equal(sent?.url, "https://api.sarvam.ai/text-to-speech");
    assert.equal(sent?.key, "test-key");
    assert.equal(sent?.body.language_code, "hi-IN");
    assert.equal(sent?.body.model, "bulbul:v4-flash");
    assert.equal(sent?.body.text, "लिख लिया। पिछली बार इक्कीस सौ।");
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.SARVAM_API_KEY;
  }
});
