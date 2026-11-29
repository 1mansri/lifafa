// The register itself, and the part that recognises a family again.
//
// The lookup that matters a year later ("what did the Sharmas give us?")
// only works if today's "शर्मा जी कानपुर वाले" is recognised as the same
// family as "Sharma ji, Kanpur" written at a wedding two years ago, and is
// NOT confused with the Sharmas from Lucknow. Names are compared by sound
// key across scripts; places and relations separate families that share a
// surname; and when two families still fit, the desk is asked which one.

import { relationHindi } from "./lexicon";
import { keysMatch, soundKey, titleCase } from "./text";
import type { Family, Gift, GiverRef, Ledger, Mode, Side, WeddingEvent } from "./types";

let counter = 0;
export function newId(prefix: string): string {
  counter += 1;
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

function wordKeys(s?: string): string[] {
  return s ? s.split(/\s+/).map(soundKey).filter(Boolean) : [];
}

function keyString(s?: string): string | undefined {
  const k = wordKeys(s).join(" ");
  return k || undefined;
}

/** Display name: "Sharma", "Sunita bua", "Bade mama". */
export function familyDisplay(g: GiverRef): string {
  const rel = g.relation ? g.relation.split(" ").map(titleCase).join(" ") : "";
  if (g.name && rel) return `${g.name} ${rel.toLowerCase()}`;
  if (g.name) return g.name;
  if (rel) return rel;
  if (g.group) return `${g.group} wale`;
  return g.place ? `${g.place} wale` : "?";
}

export function makeFamily(g: GiverRef, side?: Side): Family {
  return {
    id: newId("fam"),
    display: familyDisplay(g),
    name: g.name,
    relation: g.relation,
    place: g.place,
    group: g.group,
    nameKey: keyString(g.name),
    placeKey: keyString(g.place),
    groupKey: keyString(g.group),
    side,
  };
}

/** Fill in fields the family did not have yet (e.g. a place said for the first time). */
export function enrichFamily(f: Family, g: GiverRef): Family {
  const next: Family = { ...f };
  if (!next.place && g.place) {
    next.place = g.place;
    next.placeKey = keyString(g.place);
  }
  if (!next.group && g.group) {
    next.group = g.group;
    next.groupKey = keyString(g.group);
  }
  if (!next.relation && g.relation) next.relation = g.relation;
  if (!next.name && g.name) {
    next.name = g.name;
    next.nameKey = keyString(g.name);
  }
  next.display = familyDisplay(next);
  return next;
}

// --- Matching ----------------------------------------------------------------

const CONFLICT = -1;

function nameScore(q: string[], f: string[]): number {
  if (!q.length || !f.length) return 0;
  const hits = q.filter((k) => f.some((fk) => keysMatch(k, fk))).length;
  if (!hits) return CONFLICT;
  // "Ramesh Sharma" and "Suresh Sharma" are different people.
  if (q.length >= 2 && f.length >= 2 && hits < Math.min(q.length, f.length)) return CONFLICT;
  return hits === q.length && q.length === f.length ? 3 : 2;
}

function fieldScore(q: string[], f: string[]): number {
  if (!q.length || !f.length) return 0;
  return q.some((k) => f.some((fk) => keysMatch(k, fk))) ? 2 : CONFLICT;
}

function relationScore(q?: string, f?: string): number {
  if (!q || !f) return 0;
  if (q === f) return 3;
  const qs = q.split(" ");
  const fs = f.split(" ");
  const qBase = qs[qs.length - 1];
  const fBase = fs[fs.length - 1];
  if (qBase !== fBase) return CONFLICT;
  // "mama" fits "bade mama"; "chhote mama" does not fit "bade mama".
  return qs.length === 1 || fs.length === 1 ? 1 : CONFLICT;
}

export type Candidate = { family: Family; score: number };

export function matchFamilies(families: Family[], g: GiverRef): Candidate[] {
  const qName = wordKeys(g.name);
  const qPlace = wordKeys(g.place);
  const qGroup = wordKeys(g.group);
  const out: Candidate[] = [];

  for (const f of families) {
    const n = nameScore(qName, f.nameKey ? f.nameKey.split(" ") : []);
    const r = relationScore(g.relation, f.relation);
    const p = fieldScore(qPlace, f.placeKey ? f.placeKey.split(" ") : []);
    const gr = fieldScore(qGroup, f.groupKey ? f.groupKey.split(" ") : []);
    if (n === CONFLICT || r === CONFLICT || p === CONFLICT || gr === CONFLICT) continue;

    // Something must identify the family, not just agree with it.
    const anchored = n > 0 || (!qName.length && r > 0) || (!qName.length && !g.relation && (gr > 0 || p > 0));
    if (!anchored) continue;
    // A name was said but the family has none (or the reverse): too weak.
    if (qName.length && !f.nameKey && r <= 0) continue;
    if (g.relation && !f.relation && n <= 0) continue;

    out.push({ family: f, score: n + r + p + gr });
  }
  return out.sort((a, b) => b.score - a.score);
}

export type Resolution =
  | { kind: "new" }
  | { kind: "found"; family: Family }
  | { kind: "ambiguous"; candidates: Family[] };

export function resolveFamily(families: Family[], g: GiverRef): Resolution {
  const c = matchFamilies(families, g);
  if (!c.length) return { kind: "new" };
  if (c.length === 1 || c[0].score > c[1].score) return { kind: "found", family: c[0].family };
  const top = c.filter((x) => x.score === c[0].score).map((x) => x.family);
  return { kind: "ambiguous", candidates: top.slice(0, 4) };
}

// --- Register operations ------------------------------------------------------

export function currentEvent(l: Ledger): WeddingEvent {
  return l.events.find((e) => e.current) ?? l.events[l.events.length - 1];
}

export function upsertFamily(l: Ledger, f: Family): Ledger {
  const exists = l.families.some((x) => x.id === f.id);
  return { ...l, families: exists ? l.families.map((x) => (x.id === f.id ? f : x)) : [...l.families, f] };
}

export function addGift(
  l: Ledger,
  familyId: string,
  amount: number,
  mode: Mode,
  item: string | undefined,
  heard: string,
  by?: string,
): { ledger: Ledger; gift: Gift } {
  const gift: Gift = {
    id: newId("gift"),
    familyId,
    eventId: currentEvent(l).id,
    amount,
    mode,
    item,
    heard,
    by,
    at: Date.now(),
  };
  return { ledger: { ...l, gifts: [...l.gifts, gift] }, gift };
}

export function updateGift(l: Ledger, id: string, patch: Partial<Gift>): Ledger {
  return { ...l, gifts: l.gifts.map((g) => (g.id === id ? { ...g, ...patch } : g)) };
}

/**
 * Point a gift at the family that fits `giver`: another family already on record,
 * the same family renamed (when this was its only gift), or a new family.
 */
export function regiftTo(l: Ledger, giftId: string, giver: GiverRef): { ledger: Ledger; familyId: string } {
  const gift = l.gifts.find((g) => g.id === giftId);
  if (!gift) return { ledger: l, familyId: "" };
  const old = familyOf(l, gift.familyId);
  const others = l.families.filter((f) => f.id !== gift.familyId);
  const found = matchFamilies(others, giver)[0]?.family;
  const onlyThisGift = l.gifts.filter((g) => g.familyId === gift.familyId).length === 1;
  if (found) {
    let ledger = updateGift(l, gift.id, { familyId: found.id });
    if (onlyThisGift) ledger = { ...ledger, families: ledger.families.filter((f) => f.id !== gift.familyId) };
    return { ledger, familyId: found.id };
  }
  if (onlyThisGift && old) {
    return { ledger: upsertFamily(l, { ...makeFamily(giver, old.side), id: old.id }), familyId: old.id };
  }
  const fresh = makeFamily(giver, old?.side);
  return { ledger: updateGift(upsertFamily(l, fresh), gift.id, { familyId: fresh.id }), familyId: fresh.id };
}

export function removeGift(l: Ledger, id: string): Ledger {
  const gift = l.gifts.find((g) => g.id === id);
  let next: Ledger = { ...l, gifts: l.gifts.filter((g) => g.id !== id) };
  // Drop a family that existed only because of this entry.
  if (gift && !next.gifts.some((g) => g.familyId === gift.familyId)) {
    next = { ...next, families: next.families.filter((f) => f.id !== gift.familyId) };
  }
  return next;
}

export function familyOf(l: Ledger, id: string): Family | undefined {
  return l.families.find((f) => f.id === id);
}

export function eventOf(l: Ledger, id: string): WeddingEvent | undefined {
  return l.events.find((e) => e.id === id);
}

/** Every gift from one family, newest first. */
export function historyOf(l: Ledger, familyId: string): Gift[] {
  return l.gifts.filter((g) => g.familyId === familyId).sort((a, b) => b.at - a.at);
}

export function giftsToday(l: Ledger): Gift[] {
  const ev = currentEvent(l);
  return l.gifts.filter((g) => g.eventId === ev.id).sort((a, b) => b.at - a.at);
}

export type Totals = { entries: number; cash: number; upi: number; items: number; total: number };

export function totals(l: Ledger): Totals {
  const t: Totals = { entries: 0, cash: 0, upi: 0, items: 0, total: 0 };
  for (const g of giftsToday(l)) {
    t.entries += 1;
    if (g.mode === "upi") t.upi += g.amount;
    else t.cash += g.amount;
    if (g.item) t.items += 1;
    t.total += g.amount;
  }
  return t;
}

// --- Labels -------------------------------------------------------------------

/** "Sharma ji, Kanpur wale" */
export function labelEn(f: Family | GiverRef): string {
  const name = "display" in f ? f.display : familyDisplay(f);
  const honorific = f.name && !f.relation ? " ji" : f.relation && !f.name ? " ji" : "";
  const where = f.place ? `, ${f.place} wale` : f.group && f.name ? `, ${f.group} wale` : "";
  return `${name}${honorific}${where}`;
}

/** "शर्मा जी कानपुर वाले", for the speech voice. */
export function labelHi(f: Family | GiverRef): string {
  const rel = f.relation ? relationHindi(f.relation) : "";
  let who = "";
  if (f.name && rel) who = `${f.name} ${rel}`;
  else if (f.name) who = `${f.name} जी`;
  else if (rel) who = `${rel} जी`;
  const where = f.place ? ` ${f.place} वाले` : f.group ? ` ${f.group} वाले` : "";
  return `${who}${where}`.trim();
}
