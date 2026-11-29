import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// .env.example is public. A real key belongs in .env (gitignored), never here.
test(".env.example holds placeholders only, no real keys", () => {
  const lines = readFileSync(new URL("../.env.example", import.meta.url), "utf8").split(/\r?\n/);
  for (const line of lines) {
    const m = line.match(/^([A-Z0-9_]*(KEY|SECRET|TOKEN)[A-Z0-9_]*)=(.*)$/);
    if (m) assert.equal(m[3].trim(), "", `${m[1]} must be empty in .env.example; put the real value in .env`);
  }
});
