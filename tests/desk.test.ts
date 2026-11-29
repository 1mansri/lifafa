import { test } from "node:test";
import assert from "node:assert/strict";
import { deleteEntry, editEntry, handle, type DeskState } from "../lib/desk";
import { giftsToday, familyOf, totals } from "../lib/ledger";
import { seedLedger } from "../lib/seed";

function desk(): DeskState {
  return { ledger: seedLedger(new Date("2026-11-29")) };
}

function say(s: DeskState, ...lines: string[]) {
  let state = s;
  const replies = [];
  for (const line of lines) {
    const t = handle(state, line);
    state = t.state;
    replies.push(t.reply);
  }
  return { state, replies, last: replies[replies.length - 1] };
}

test("an entry for a known family, recognised across scripts", () => {
  const { state, last } = say(desk(), "शर्मा जी कानपुर वाले ग्यारह सौ एक");
  assert.equal(last.tone, "ok");
  const [g] = giftsToday(state.ledger);
  assert.equal(g.amount, 1101);
  // Matched the Sharmas of Kanpur from earlier weddings, not a new family.
  assert.equal(g.familyId, "fam_seed_1");
  assert.match(last.text, /Last time, at Rohit ki shaadi: ₹2,100/);
  assert.match(last.say, /इक्कीस सौ/);
});

test("two Sharma families: the desk asks which one", () => {
  const s1 = say(desk(), "Sharma ji 2100");
  assert.equal(s1.last.tone, "ask");
  assert.match(s1.last.text, /Kanpur wale, or Sharma ji, Lucknow wale/);
  const s2 = say(s1.state, "Lucknow wale");
  assert.equal(s2.last.tone, "ok");
  const [g] = giftsToday(s2.state.ledger);
  assert.equal(g.familyId, "fam_seed_2");
  assert.equal(g.amount, 2100);
});

test("choosing by position, or a new family", () => {
  const a = say(desk(), "Sharma ji 1100", "pehle wale");
  assert.equal(giftsToday(a.state.ledger)[0].familyId, "fam_seed_1");
  const b = say(desk(), "Sharma ji 1100", "Agra wale");
  const g = giftsToday(b.state.ledger)[0];
  assert.equal(familyOf(b.state.ledger, g.familyId)?.place, "Agra");
});

test("a missing amount is asked for, then filled by a short answer", () => {
  const { state, replies } = say(desk(), "Verma ji Aliganj wale", "ikkis sau");
  assert.equal(replies[0].tone, "ask");
  const [g] = giftsToday(state.ledger);
  assert.equal(g.amount, 2100);
  assert.equal(g.familyId, "fam_seed_4");
});

test("correct and undo the last entry by voice", () => {
  let r = say(desk(), "Pandey ji Kanpur wale 1100", "nahi, 2100");
  assert.equal(giftsToday(r.state.ledger)[0].amount, 2100);
  r = say(r.state, "pichli entry hatao");
  assert.equal(giftsToday(r.state.ledger).length, 0);
});

test("lookup: what did they give us last time?", () => {
  const { last } = say(desk(), "Bade mama ne kya diya tha");
  assert.equal(last.tone, "info");
  assert.match(last.say, /रोहित की शादी/);
  assert.match(last.text, /₹11,000/);
});

test("a new family is created, then recognised next time", () => {
  const r = say(desk(), "Tiwari ji Jhansi wale 501", "Tiwari ji ne kya diya");
  assert.match(r.replies[0].text, /New family/);
  assert.match(r.last.text, /gave ₹501 cash today/);
});

test("totals and the end-of-night cash count", () => {
  const r = say(desk(), "Sharma ji Kanpur wale 1100", "Verma ji 2100 online", "Das ji 500", "kul kitna hua", "cash gina 1000");
  const t = totals(r.state.ledger);
  assert.equal(t.cash, 1600);
  assert.equal(t.upi, 2100);
  assert.match(r.replies[3].text, /3 entries/);
  assert.equal(r.last.tone, "warn");
  assert.match(r.last.text, /₹600 short/);
});

test("several entries in one breath", () => {
  const r = say(desk(), "Mishra ji office wale 501, Das ji Kolkata wale 1100");
  assert.equal(giftsToday(r.state.ledger).length, 2);
});

test("edit any entry by hand: amount, method and item", () => {
  const r = say(desk(), "Sharma ji Kanpur wale 1100", "Verma ji 2100 online");
  const sharma = giftsToday(r.state.ledger).find((g) => g.familyId === "fam_seed_1")!;
  const t = editEntry(r.state, sharma.id, { name: "Sharma", place: "Kanpur", amount: 1101, mode: "upi", item: "saree" });
  const g = t.state.ledger.gifts.find((x) => x.id === sharma.id)!;
  assert.equal(g.amount, 1101);
  assert.equal(g.mode, "upi");
  assert.equal(g.item, "saree");
  assert.equal(g.familyId, "fam_seed_1");
  assert.equal(t.reply.tone, "ok");
  assert.match(t.reply.say, /बदल दिया/);
});

test("edit by hand: a new place moves the entry to the other Sharma family", () => {
  const r = say(desk(), "Sharma ji Kanpur wale 1100");
  const [g] = giftsToday(r.state.ledger);
  const t = editEntry(r.state, g.id, { name: "Sharma", place: "Lucknow", amount: 1100, mode: "cash" });
  assert.equal(t.state.ledger.gifts.find((x) => x.id === g.id)!.familyId, "fam_seed_2");
  // The Kanpur Sharmas keep their history from earlier weddings.
  assert.ok(familyOf(t.state.ledger, "fam_seed_1"));
});

test("edit by hand: a spelling fix keeps the family and its history", () => {
  const r = say(desk(), "Verma ji 2100 online");
  const [g] = giftsToday(r.state.ledger);
  const t = editEntry(r.state, g.id, { name: "Varma", place: "Aliganj", amount: 2100, mode: "upi" });
  assert.equal(t.state.ledger.gifts.find((x) => x.id === g.id)!.familyId, g.familyId);
});

test("delete any entry by hand", () => {
  const r = say(desk(), "Sharma ji Kanpur wale 1100", "Tiwari ji Jhansi wale 501");
  const tiwari = giftsToday(r.state.ledger).find((g) => g.amount === 501)!;
  const t = deleteEntry(r.state, tiwari.id);
  assert.equal(giftsToday(t.state.ledger).length, 1);
  // Tiwari ji was new tonight, so the family goes with the entry.
  assert.equal(familyOf(t.state.ledger, tiwari.familyId), undefined);
});
