// One spoken sentence -> what the desk person meant.
//
// No language model is involved. Every word is either a known concept
// (from lexicon.ts), part of a number (numbers.ts), or open vocabulary: a
// name or a place. The small grammar of a gift desk then decides which open
// words are a name and which are a place:
//
//   "Sharma ji Kanpur wale gyarah sau ek"
//     Sharma  + ji    -> name
//     Kanpur  + wale  -> place
//     gyarah sau ek   -> amount 1101
//
// Because it is rules, it runs offline, in milliseconds, with no key, and
// writes down exactly what was said: it cannot invent a name or round an amount.

import { conceptOf, isVerbStem, isWordDo } from "./lexicon";
import { findNumbers, type NumberSpan } from "./numbers";
import { titleCase, tokenize, type Token } from "./text";
import type { GiverRef, Intent, Mode, SearchQuery, Side } from "./types";

type Tok = Token & {
  c?: string;
  /** Part of a number. */
  num?: boolean;
  /** Already used for something other than a name or place. */
  used?: boolean;
};

const FILLER = new Set(["filler", "glue", "aux", "write", "gave", "rupee", "envelope", "wedding", "aur", "ka", "ki",
  "ke", "ne", "ko", "se", "mein", "taraf", "saath", "entry", "amount", "name", "new", "last", "hua", "people",
  "today", "show", "goods"]);

const LOOKUP = new Set(["kya", "kitna", "batao", "dena", "kaun"]);

const isDigits = (t: Token) => /^\d+$/.test(t.norm);

type Analysis = {
  toks: Tok[];
  amounts: NumberSpan[];
  item?: string;
  mode: Mode;
};

function annotate(tokens: Token[]): Tok[] {
  return tokens.map((t) => ({ ...t, c: conceptOf(t) }));
}

function analyze(toks: Tok[]): Analysis {
  toks.forEach((t) => {
    t.num = false;
    t.used = false;
  });

  const skip = (i: number) => {
    const t = toks[i];
    // "likh do", "kar do": "do" is the verb, not the number two.
    if (isWordDo(t) && i > 0 && isVerbStem(toks[i - 1])) return true;
    // "Das ji": a surname that happens to be a number word.
    if (!isDigits(t) && toks[i + 1]?.c === "ji") return true;
    return false;
  };

  const spans = findNumbers(toks, skip);
  const amounts: NumberSpan[] = [];
  for (const span of spans) {
    for (let k = span.start; k < span.end; k++) toks[k].num = true;
    const before = toks[span.start - 1]?.c;
    const after = toks[span.end]?.c;
    if (before === "sector" || before === "numword") continue; // "Sector 15", "gali number 3"
    if (after === "people") continue; // "50 log"
    if ((after === "item" || after === "material" || after === "envelope") && span.value <= 10) continue; // "ek saree"
    amounts.push(span);
  }

  // Gifts that are not money: "chandi ka sikka", "ek saree", "dinner set".
  const items: string[] = [];
  for (let i = 0; i < toks.length; i++) {
    if (toks[i].c !== "item" || toks[i].used) continue;
    let start = i;
    while (start > 0) {
      const p = toks[start - 1].c;
      if (p === "material") start--;
      else if ((p === "ka" || p === "ki" || p === "ke") && toks[start - 2]?.c === "material") start -= 2;
      else break;
    }
    let end = i + 1;
    while (end < toks.length && (toks[end].c === "itemtail" || toks[end].c === "item")) end++;
    const qty = spans.find((s) => s.end === start && s.value <= 10);
    const words = toks.slice(start, end).map((t) => t.raw);
    if (qty && qty.value > 1) words.unshift(String(qty.value));
    for (let k = start; k < end; k++) toks[k].used = true;
    if (qty) for (let k = qty.start; k < qty.end; k++) toks[k].used = true;
    items.push(words.join(" "));
    i = end - 1;
  }

  const hasUpi = toks.some((t) => t.c === "upi");
  const item = items.length ? items.join(", ") : undefined;
  const mode: Mode = hasUpi ? "upi" : amounts.length ? "cash" : item ? "item" : "cash";
  return { toks, amounts, item, mode };
}

/** The amount meant: the one after a spoken correction ("1100, nahi, 2100"), else the last one. */
function pickAmount(a: Analysis): number | undefined {
  if (!a.amounts.length) return undefined;
  const noAt = lastIndex(a.toks, (t) => t.c === "no");
  const after = a.amounts.filter((s) => s.start > noAt);
  return (after.length ? after[after.length - 1] : a.amounts[a.amounts.length - 1]).value;
}

function lastIndex<T>(xs: T[], f: (x: T) => boolean): number {
  for (let i = xs.length - 1; i >= 0; i--) if (f(xs[i])) return i;
  return -1;
}

type Unit = {
  type: "open" | "rel" | "group" | "sector";
  words: string[];
  start: number;
  end: number;
};

const isOpen = (t: Tok) => t.c === undefined && !t.num && !t.used;

function units(toks: Tok[]): { list: Unit[]; side?: Side } {
  const list: Unit[] = [];
  let side: Side | undefined;
  for (let i = 0; i < toks.length; ) {
    const t = toks[i];
    if (t.used) {
      i++;
      continue;
    }
    if (isOpen(t)) {
      const start = i;
      const words: string[] = [];
      while (i < toks.length && (isOpen(toks[i]) || (toks[i].c === "locality" && words.length > 0))) {
        words.push(toks[i].raw);
        i++;
      }
      list.push({ type: "open", words, start, end: i });
      continue;
    }
    const c = t.c ?? "";
    if (c.startsWith("qual:") && toks[i + 1]?.c?.startsWith("rel:")) {
      list.push({ type: "rel", words: [c.slice(5), toks[i + 1].c!.slice(4)], start: i, end: i + 2 });
      i += 2;
      continue;
    }
    if (c.startsWith("rel:")) {
      list.push({ type: "rel", words: [c.slice(4)], start: i, end: i + 1 });
      i++;
      continue;
    }
    if (c === "group") {
      list.push({ type: "group", words: [t.raw], start: i, end: i + 1 });
      i++;
      continue;
    }
    if (c === "sector") {
      const start = i;
      const words = [t.raw];
      i++;
      while (i < toks.length && (toks[i].num || toks[i].c === "numword")) {
        if (toks[i].num) words.push(toks[i].raw);
        i++;
      }
      list.push({ type: "sector", words, start, end: i });
      continue;
    }
    if (c.startsWith("side:")) side = c === "side:groom" ? "groom" : "bride";
    i++;
  }
  return { list, side };
}

function joinWords(words: string[]): string {
  return words.map(titleCase).join(" ");
}

/** "Rohit ki shaadi", "Rohit wali shaadi": these open words name a wedding. */
function namesWedding(toks: Tok[], u: Unit): boolean {
  if (u.type !== "open") return false;
  const n = toks[u.end]?.c;
  return (n === "ki" || n === "ka" || n === "ke" || n === "wale") && toks[u.end + 1]?.c === "wedding";
}

/** The words naming another wedding, if the sentence has them. */
function weddingRef(toks: Tok[]): string | undefined {
  const u = units(toks).list.find((x) => namesWedding(toks, x));
  return u ? joinWords(u.words) : undefined;
}

/** "5000 se zyada", "1000 se kam", "more than 5000", "above 5000". */
function comparison(toks: Tok[], amounts: NumberSpan[]): { min?: number; max?: number; span?: NumberSpan } {
  const cmpAt = (i: number) => (toks[i]?.c === "more" || toks[i]?.c === "less" ? toks[i].c : undefined);
  const link = (i: number) => ["se", "ke", "ka", "ki", "glue"].includes(toks[i]?.c ?? "");
  for (const span of amounts) {
    const c =
      cmpAt(span.end) ??
      (link(span.end) ? cmpAt(span.end + 1) : undefined) ??
      cmpAt(span.start - 1) ??
      (link(span.start - 1) ? cmpAt(span.start - 2) : undefined);
    if (c === "more") return { min: span.value, span };
    if (c === "less") return { max: span.value, span };
  }
  return {};
}

/**
 * A question about the whole register rather than one family: "Kanpur wale kaun aaye?",
 * "2100 kisne diye?", "5000 se zyada kisne diya?", "UPI wale dikhao", "saree kisne di?",
 * "Rohit ki shaadi mein kisne kitna diya?". "Sharma ji ne kya diya tha?" stays a lookup.
 */
function searchIntent(a: Analysis, giver: GiverRef, asks: boolean, has: (c: string) => boolean): Intent | null {
  const cmp = comparison(a.toks, a.amounts);
  const wedding = weddingRef(a.toks);
  const mode: Mode | undefined = has("upi") ? "upi" : has("goods") ? "item" : has("cash") ? "cash" : undefined;
  const material = a.toks.filter((t) => t.c === "material").map((t) => t.raw);
  const item = a.item ?? (material.length ? material.join(" ") : undefined);
  const named = Boolean(giver.name || giver.relation);
  const about = Boolean(wedding || (!named && (giver.place || giver.group || mode || item)));
  if (!(has("show") || has("kaun") || cmp.span || (asks && about))) return null;

  const query: SearchQuery = {};
  if (!giverIsEmpty(giver)) query.giver = giver;
  const exact = a.amounts.find((s) => s !== cmp.span);
  if (exact) query.amount = exact.value;
  if (cmp.min !== undefined) query.min = cmp.min;
  if (cmp.max !== undefined) query.max = cmp.max;
  if (mode) query.mode = mode;
  if (item) query.item = item;
  if (wedding) query.wedding = wedding;
  if (has("today")) query.today = true;
  return { kind: "search", query };
}

/** Decide which open words are the name, the place, the relation and the group. */
export function extractGiver(toks: Tok[]): { giver: GiverRef; side?: Side } {
  const { list, side } = units(toks);
  const giver: GiverRef = {};
  const next = (u: Unit) => toks[u.end]?.c;
  const prev = (u: Unit) => toks[u.start - 1]?.c;

  // Is there a name marked some other way ("ji", "Shri", a relation after it)?
  const nameMarked = list.some(
    (u) => u.type === "open" && (next(u) === "ji" || prev(u) === "hon" || next(u)?.startsWith("rel:") || next(u)?.startsWith("qual:")),
  );

  const unmarked: string[] = [];
  const withSe: string[] = [];

  for (const u of list) {
    if (u.type === "rel") {
      giver.relation = giver.relation ?? u.words.join(" ");
      continue;
    }
    if (u.type === "group") {
      giver.group = giver.group ?? titleCase(u.words[0]);
      continue;
    }
    if (u.type === "sector") {
      giver.place = giver.place ?? joinWords(u.words);
      continue;
    }

    const n = next(u);
    // "Neha ki shaadi mein", "Neha wali shaadi": a reference to another wedding, not a person.
    if (namesWedding(toks, u)) continue;

    if (n === "wale") {
      let words = u.words;
      // "Sharma Kanpur wale" with no other name: split into name + place.
      if (!nameMarked && !giver.name && words.length >= 2) {
        const lastIsLocality = toks[u.end - 1]?.c === "locality";
        const placeLen = lastIsLocality && words.length >= 3 ? 2 : 1;
        if (!(lastIsLocality && words.length === 2)) {
          giver.name = joinWords(words.slice(0, words.length - placeLen));
          words = words.slice(words.length - placeLen);
        }
      }
      if (!giver.place) giver.place = joinWords(words);
      else unmarked.push(joinWords(words));
      continue;
    }
    if (n === "ji" || prev(u) === "hon" || n?.startsWith("rel:") || n?.startsWith("qual:")) {
      if (!giver.name) giver.name = joinWords(u.words);
      else unmarked.push(joinWords(u.words));
      continue;
    }
    if (n === "se") {
      withSe.push(joinWords(u.words));
      continue;
    }
    unmarked.push(joinWords(u.words));
  }

  for (const w of unmarked) {
    if (!giver.name && !giver.relation) giver.name = w;
    else if (!giver.place) giver.place = w;
  }
  for (const w of withSe) {
    if (!giver.place && (giver.name || giver.relation || giver.group)) giver.place = w;
    else if (!giver.name) giver.name = w;
  }
  return { giver, side };
}

export function giverIsEmpty(g: GiverRef | undefined): boolean {
  return !g || (!g.name && !g.relation && !g.place && !g.group);
}

/** Merge a spoken self-correction: fields said after "nahi" win. */
function giverWithCorrection(toks: Tok[]): { giver: GiverRef; side?: Side } {
  const noAt = lastIndex(toks, (t) => t.c === "no");
  if (noAt <= 0) return extractGiver(toks);
  const before = extractGiver(toks.slice(0, noAt));
  const after = extractGiver(toks.slice(noAt + 1));
  const giver: GiverRef = { ...before.giver };
  for (const k of ["name", "relation", "place", "group"] as const) if (after.giver[k]) giver[k] = after.giver[k];
  return { giver, side: after.side ?? before.side };
}

// After an amount, these words still belong to the same entry.
const TRAILING = new Set(["rupee", "gave", "cash", "upi", "aur", "glue", "aux", "write", "filler", "envelope", "today"]);

/** "Sharma ji 1100, Verma ji 2100": several entries in one breath. */
function splitEntries(toks: Tok[]): Tok[][] {
  const a = analyze(toks);
  if (a.amounts.length < 2 || toks.some((t) => t.c === "no")) return [toks];
  const parts: Tok[][] = [];
  let start = 0;
  for (let k = 0; k < a.amounts.length - 1; k++) {
    let cut = a.amounts[k].end;
    while (cut < toks.length && TRAILING.has(toks[cut].c ?? "")) cut++;
    parts.push(toks.slice(start, cut));
    start = cut;
  }
  parts.push(toks.slice(start));
  const ok = parts.every((p) => {
    const pa = analyze(p.map((t) => ({ ...t })));
    return pa.amounts.length === 1 && !giverIsEmpty(extractGiver(pa.toks).giver);
  });
  return ok ? parts : [toks];
}

function addIntent(part: Tok[]): Intent {
  const toks = part.map((t) => ({ ...t }));
  const a = analyze(toks);
  const { giver, side } = giverWithCorrection(a.toks);
  return { kind: "add", giver, amount: pickAmount(a), mode: a.mode, item: a.item, side };
}

/** Parse one utterance into one or more intents (several only for multi-entry adds). */
export function parseAll(text: string): Intent[] {
  const toks = annotate(tokenize(text));
  if (!toks.length) return [{ kind: "unknown" }];

  const a = analyze(toks);
  const has = (c: string) => toks.some((t) => t.c === c);
  const content = toks.filter((t) => !FILLER.has(t.c ?? "") && t.c !== "ji");
  const amount = pickAmount(a);

  if (has("help")) return [{ kind: "help" }];
  if (has("undo")) return [{ kind: "undo" }];
  if (has("count") && amount !== undefined) return [{ kind: "count", amount }];

  // "naye wale": none of the families offered, make a new one.
  if (has("new") && content.every((t) => t.c === "wale")) return [{ kind: "choose", index: -1 }];

  // "haan", "sahi hai", "nahi"
  if (content.length && content.every((t) => t.c === "yes" || t.c === "no")) {
    return [{ kind: content.some((t) => t.c === "no") ? "no" : "yes" }];
  }

  // "pehle wale", "doosre wale"
  const ord = content.find((t) => t.c?.startsWith("ord:"));
  if (ord && content.every((t) => t === ord || t.c === "wale")) {
    return [{ kind: "choose", index: Number(ord.c!.slice(4)) - 1 }];
  }

  // "nahi, 2100" / "nahi, Lucknow wale" / "amount badlo 2100"
  if (content[0]?.c === "no" || has("change")) {
    const start = content[0]?.c === "no" ? toks.indexOf(content[0]) + 1 : 0;
    const rest = toks.slice(start).filter((t) => t.c !== "no" && t.c !== "change");
    const ra = analyze(rest.map((t) => ({ ...t })));
    const { giver } = extractGiver(ra.toks);
    const corrAmount = pickAmount(ra);
    if (corrAmount !== undefined || !giverIsEmpty(giver)) {
      return [{ kind: "correct", amount: corrAmount, giver: giverIsEmpty(giver) ? undefined : giver }];
    }
    return [{ kind: "no" }];
  }

  const { giver } = giverWithCorrection(a.toks);
  const asks = toks.some((t) => LOOKUP.has(t.c ?? ""));

  const search = searchIntent(a, giver, asks, has);
  if (search) return [search];

  if (asks && amount === undefined && !giverIsEmpty(giver) && !has("total")) return [{ kind: "lookup", giver }];
  if ((has("total") || (asks && (has("hua") || has("today")))) && giverIsEmpty(giver)) return [{ kind: "total" }];
  if (asks && amount === undefined && !giverIsEmpty(giver)) return [{ kind: "lookup", giver }];

  if (amount !== undefined || a.item) return splitEntries(toks).map(addIntent);
  if (!giverIsEmpty(giver)) return [addIntent(toks)];
  return [{ kind: "unknown" }];
}

export function parse(text: string): Intent {
  return parseAll(text)[0];
}
