import { test } from "node:test";
import assert from "node:assert/strict";
import { handle, searchFor, type DeskState } from "../lib/desk";
import { currentEvent, familyOf, giftsToday, previousGift, searchLedger, startWedding, switchWedding } from "../lib/ledger";
import { parse } from "../lib/parse";
import { seedLedger } from "../lib/seed";

function desk(): DeskState {
  return { ledger: seedLedger(new Date("2026-11-29")) };
}

function found(s: DeskState, line: string) {
  const t = handle(s, line);
  const gifts = (t.reply.found ?? []).map((id) => t.state.ledger.gifts.find((g) => g.id === id)!);
  return { t, gifts, families: new Set(gifts.map((g) => familyOf(t.state.ledger, g.familyId)?.display)) };
}

test("search by place across every wedding, in either script", () => {
  const s = handle(desk(), "Sharma ji Kanpur wale gyarah sau ek").state;
  for (const line of ["Kanpur wale kaun aaye?", "कानपुर वाले कौन आए", "Kanpur se kaun aaya?"]) {
    const { t, gifts, families } = found(s, line);
    assert.equal(t.intents[0].kind, "search", line);
    // Sharma of Kanpur at Neha's, Rohit's and today's wedding; Pandey of Kanpur at Neha's.
    assert.equal(gifts.length, 4, line);
    assert.deepEqual([...families].sort(), ["Pandey", "Sharma"]);
    assert.match(t.reply.text, /₹5,401 in all/);
  }
});

test("search by amount: exact, more than, less than", () => {
  const exact = found(desk(), "2100 kisne diye?");
  assert.ok(exact.gifts.length > 0 && exact.gifts.every((g) => g.amount === 2100));
  const more = found(desk(), "5000 se zyada kisne diya?");
  assert.deepEqual(more.gifts.map((g) => g.amount).sort((a, b) => a - b), [5100, 11000]);
  assert.match(more.t.reply.say, /पाँच हज़ार से ज़्यादा/);
  const less = found(desk(), "1000 se kam kisne diya");
  assert.ok(less.gifts.every((g) => g.amount > 0 && g.amount < 1000));
  assert.equal(parse("more than 5000").kind, "search");
});

test("search by payment method, item and wedding", () => {
  const upi = found(desk(), "UPI wale dikhao");
  assert.ok(upi.gifts.length >= 1 && upi.gifts.every((g) => g.mode === "upi"));
  const silver = found(desk(), "chandi kisne di");
  assert.equal(silver.gifts.length, 1);
  assert.match(silver.gifts[0].item ?? "", /chandi/);
  const rohit = found(desk(), "Rohit ki shaadi mein kisne kitna diya?");
  assert.ok(rohit.gifts.length > 0 && rohit.gifts.every((g) => g.eventId === "ev_rohit"));
  const neha = found(desk(), "Neha wali shaadi mein kisne diya");
  assert.ok(neha.gifts.every((g) => g.eventId === "ev_neha"));
  const none = handle(desk(), "Ankit ki shaadi mein kisne diya");
  assert.equal(none.reply.tone, "warn");
});

test("one family's question stays a lookup; writing an entry stays an entry", () => {
  assert.equal(parse("Bade mama ne kya diya tha?").kind, "lookup");
  assert.equal(parse("Sharma ji Kanpur wale ne kya diya tha").kind, "lookup");
  assert.equal(parse("Verma ji 2100 online").kind, "add");
  assert.equal(parse("kul kitna hua").kind, "total");
  // A family at one wedding is a search: it may match more than one family.
  const q = parse("Sharma ji ne Rohit ki shaadi mein kya diya tha?");
  assert.equal(q.kind, "search");
});

test("a search with one result reads it out; none says so", () => {
  const one = handle(desk(), "office walon ne kitna diya");
  assert.equal(one.reply.found?.length, 1);
  assert.match(one.reply.text, /Mishra ji, Office wale gave ₹501 cash at Rohit ki shaadi/);
  const zero = handle(desk(), "saree kisne di");
  assert.equal(zero.reply.found?.length, 0);
  assert.match(zero.reply.text, /No entries/);
});

test("the search box: a name, an amount or a method alone is a search, not an entry", () => {
  const s = desk();
  for (const [text, check] of [
    ["Sharma", (n: number) => n === 4],
    ["2100", (n: number) => n >= 3],
    ["UPI", (n: number) => n >= 1],
  ] as const) {
    const t = searchFor(s, text);
    assert.equal(t.intents[0].kind, "search", text);
    assert.ok(check(t.reply.found?.length ?? 0), text);
    // Nothing was written.
    assert.equal(giftsToday(t.state.ledger).length, 0);
  }
});

test("separate weddings: start one, write to it, switch back", () => {
  const l1 = startWedding(desk().ledger, "Aman weds Neha", "2027-02-10");
  assert.equal(currentEvent(l1).title, "Aman weds Neha");
  const s = handle({ ledger: l1 }, "Sharma ji Kanpur wale 2100").state;
  const [g] = giftsToday(s.ledger);
  assert.equal(g.eventId, currentEvent(s.ledger).id);
  // Back to today's wedding: the new entry belongs to the other wedding.
  const back = switchWedding(s.ledger, "ev_today");
  assert.equal(giftsToday(back).length, 0);
  // Search still finds it, across weddings.
  const r = searchLedger(back, { giver: { name: "Sharma", place: "Kanpur" } });
  assert.ok(r.gifts.some((x) => x.id === g.id));
});

test("reopening an older wedding: 'last time' never looks forward in time", () => {
  const l = switchWedding(desk().ledger, "ev_rohit");
  // At Rohit's wedding (2024), the Sharmas of Kanpur last gave at Neha's (2023).
  const prev = previousGift(l, "fam_seed_1");
  assert.equal(prev?.eventId, "ev_neha");
});
