import { test } from "node:test";
import assert from "node:assert/strict";
import { handle, type DeskState } from "../lib/desk";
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
  assert.match(last.text, /Pichhli baar \(Rohit ki shaadi\) ₹2,100/);
  assert.match(last.say, /इक्कीस सौ/);
});

test("two Sharma families: the desk asks which one", () => {
  const s1 = say(desk(), "Sharma ji 2100");
  assert.equal(s1.last.tone, "ask");
  assert.match(s1.last.text, /Kanpur wale ya Sharma ji, Lucknow wale/);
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
  assert.match(r.replies[0].text, /Naya parivar/);
  assert.match(r.last.text, /Aaj: ₹501 cash/);
});

test("totals and the end-of-night cash count", () => {
  const r = say(desk(), "Sharma ji Kanpur wale 1100", "Verma ji 2100 online", "Das ji 500", "kul kitna hua", "cash gina 1000");
  const t = totals(r.state.ledger);
  assert.equal(t.cash, 1600);
  assert.equal(t.upi, 2100);
  assert.match(r.replies[3].text, /3 entries/);
  assert.equal(r.last.tone, "warn");
  assert.match(r.last.text, /₹600 kam/);
});

test("several entries in one breath", () => {
  const r = say(desk(), "Mishra ji office wale 501, Das ji Kolkata wale 1100");
  assert.equal(giftsToday(r.state.ledger).length, 2);
});
