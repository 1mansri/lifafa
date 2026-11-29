import { test } from "node:test";
import assert from "node:assert/strict";
import { parse, parseAll } from "../lib/parse";
import { findNumbers, toHindiWords } from "../lib/numbers";
import { tokenize, soundKey, keysMatch } from "../lib/text";
import type { Intent } from "../lib/types";

function add(text: string) {
  const i = parse(text);
  assert.equal(i.kind, "add", `"${text}" should be an entry, got ${JSON.stringify(i)}`);
  return i as Extract<Intent, { kind: "add" }>;
}

const num = (s: string) => findNumbers(tokenize(s))[0]?.value;

test("spoken amounts in Hindi, English and digits", () => {
  const cases: [string, number][] = [
    ["gyarah sau ek", 1101],
    ["ग्यारह सौ एक", 1101],
    ["ek hazaar ek sau ek", 1101],
    ["इक्कीस सौ", 2100],
    ["paanch hazaar ek", 5001],
    ["पांच हज़ार एक", 5001],
    ["dhai hazaar", 2500],
    ["साढ़े तीन हज़ार", 3500],
    ["sava lakh", 125000],
    ["डेढ़ लाख", 150000],
    ["paune do sau", 175],
    ["11 सौ 1", 1101],
    ["1,101", 1101],
    ["₹2100", 2100],
    ["eleven hundred", 1100],
    ["twenty one hundred", 2100],
    ["five thousand one", 5001],
    ["one thousand one hundred and one", 1101],
    ["इक्यावन सौ", 5100],
    ["5k", 5000],
  ];
  for (const [said, want] of cases) assert.equal(num(said), want, said);
});

test("amounts spoken back the way people say them", () => {
  assert.equal(toHindiWords(1101), "ग्यारह सौ एक");
  assert.equal(toHindiWords(2100), "इक्कीस सौ");
  assert.equal(toHindiWords(5001), "पाँच हज़ार एक");
  assert.equal(toHindiWords(125000), "एक लाख पच्चीस हज़ार");
  assert.equal(toHindiWords(500), "पाँच सौ");
});

test("the same name in either script and common spellings", () => {
  assert.equal(soundKey("Sharma"), soundKey("शर्मा"));
  assert.ok(keysMatch(soundKey("Srivastava"), soundKey("श्रीवास्तव")));
  assert.ok(keysMatch(soundKey("Agarwal"), soundKey("Aggarwal")));
  assert.ok(keysMatch(soundKey("Verma"), soundKey("वर्मा")));
  assert.ok(keysMatch(soundKey("Kanpur"), soundKey("कानपुर")));
  assert.ok(!keysMatch(soundKey("Sharma"), soundKey("Verma")));
  assert.ok(!keysMatch(soundKey("Kanpur"), soundKey("Lucknow")));
});

test("name, place and amount from one sentence", () => {
  let i = add("Sharma ji Kanpur wale gyarah sau ek");
  assert.equal(i.giver.name, "Sharma");
  assert.equal(i.giver.place, "Kanpur");
  assert.equal(i.amount, 1101);
  assert.equal(i.mode, "cash");

  i = add("शर्मा जी कानपुर वाले ग्यारह सौ एक");
  assert.equal(i.giver.name, "शर्मा");
  assert.equal(i.giver.place, "कानपुर");
  assert.equal(i.amount, 1101);

  i = add("Kanpur wale Sharma ji ne 1100 rupaye diye");
  assert.equal(i.giver.name, "Sharma");
  assert.equal(i.giver.place, "Kanpur");
  assert.equal(i.amount, 1100);

  i = add("Ramesh Gupta Gomti Nagar wale 2100 likh do");
  assert.equal(i.giver.name, "Ramesh Gupta");
  assert.equal(i.giver.place, "Gomti Nagar");
  assert.equal(i.amount, 2100);

  i = add("Sharma Kanpur wale 501");
  assert.equal(i.giver.name, "Sharma");
  assert.equal(i.giver.place, "Kanpur");
});

test("relations, groups and localities", () => {
  let i = add("Bade mama Lucknow wale 5100");
  assert.equal(i.giver.relation, "bade mama");
  assert.equal(i.giver.place, "Lucknow");
  assert.equal(i.amount, 5100);

  i = add("Sunita bua ne 2100 diye");
  assert.equal(i.giver.name, "Sunita");
  assert.equal(i.giver.relation, "bua");

  i = add("office wale Mishra ji 1100");
  assert.equal(i.giver.name, "Mishra");
  assert.equal(i.giver.group, "Office");

  i = add("Sector 15 wale Gupta ji 2100");
  assert.equal(i.giver.place, "Sector 15");
  assert.equal(i.amount, 2100);

  i = add("मामा जी 5100");
  assert.equal(i.giver.relation, "mama");
});

test("surnames that are also number words", () => {
  const i = add("Das ji Kolkata wale 1100");
  assert.equal(i.giver.name, "Das");
  assert.equal(i.amount, 1100);
});

test("payment mode and gifts that are not money", () => {
  let i = add("Verma ji ki taraf se 2100 online");
  assert.equal(i.mode, "upi");
  assert.equal(i.amount, 2100);

  i = add("Gupta ji ne ek saree di");
  assert.equal(i.mode, "item");
  assert.equal(i.item, "saree");
  assert.equal(i.amount, undefined);

  i = add("Pandey ji 1100 aur chandi ka sikka");
  assert.equal(i.amount, 1100);
  assert.equal(i.item, "chandi ka sikka");
});

test("a correction in the same breath", () => {
  let i = add("Pandey ji 1100 nahi nahi 2100");
  assert.equal(i.amount, 2100);

  i = add("Sharma ji Kanpur wale nahi Lucknow wale 1100");
  assert.equal(i.giver.name, "Sharma");
  assert.equal(i.giver.place, "Lucknow");
});

test("several entries in one breath", () => {
  const all = parseAll("Sharma ji 1100, Verma ji 2100 aur Gupta ji 501");
  assert.equal(all.length, 3);
  assert.deepEqual(
    all.map((x) => (x.kind === "add" ? [x.giver.name, x.amount] : null)),
    [["Sharma", 1100], ["Verma", 2100], ["Gupta", 501]],
  );
});

test("questions, corrections and commands", () => {
  assert.equal(parse("Sharma ji Kanpur wale ne kya diya tha").kind, "lookup");
  assert.equal(parse("शर्मा जी के यहाँ शादी है, कितना देना है").kind, "lookup");
  assert.equal(parse("Verma ji ka hisaab batao").kind, "lookup");
  assert.equal(parse("kul kitna hua").kind, "total");
  assert.equal(parse("total batao").kind, "total");
  assert.equal(parse("pichli entry hatao").kind, "undo");
  assert.equal(parse("haan sahi hai").kind, "yes");
  assert.equal(parse("nahi").kind, "no");
  assert.deepEqual(parse("doosre wale"), { kind: "choose", index: 1 });

  const c = parse("nahi, 2100");
  assert.equal(c.kind, "correct");
  assert.equal(c.kind === "correct" && c.amount, 2100);

  const p = parse("nahi Lucknow wale");
  assert.equal(p.kind, "correct");
  assert.equal(p.kind === "correct" && p.giver?.place, "Lucknow");

  const n = parse("cash gina 45000");
  assert.deepEqual(n, { kind: "count", amount: 45000 });
});

test("missing pieces are left empty, never guessed", () => {
  const onlyName = add("Sharma ji Kanpur wale");
  assert.equal(onlyName.amount, undefined);
  const onlyAmount = add("1100");
  assert.equal(onlyAmount.giver.name, undefined);
  assert.equal(onlyAmount.amount, 1100);
});
