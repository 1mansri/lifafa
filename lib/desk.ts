// The conversation at the gift desk.
//
// Each spoken sentence is parsed, applied to the register, and answered with
// one short line that is shown and spoken back, in Hindi (`say`) or English
// (`text`), so the person at the desk can keep their eyes on the envelopes. When something is
// missing or ambiguous the desk asks one question and remembers what it was
// waiting for, so the answer can be just "1100" or "Kanpur wale".

import {
  addGift,
  enrichFamily,
  eventOf,
  familyOf,
  giftsToday,
  historyOf,
  labelEn,
  labelHi,
  makeFamily,
  matchFamilies,
  previousGift,
  regiftTo,
  removeGift,
  resolveFamily,
  searchLedger,
  sumGifts,
  totals,
  updateGift,
  upsertFamily,
} from "./ledger";
import { relationHindi } from "./lexicon";
import { formatRupees, toHindiWords } from "./numbers";
import { giverIsEmpty, parseAll } from "./parse";
import { titleCase } from "./text";
import type { Family, Gift, GiverRef, Intent, Ledger, Mode, SearchQuery, Side } from "./types";

type AddDraft = { giver: GiverRef; amount?: number; mode: Mode; item?: string; side?: Side; heard: string };

export type Pending =
  | { kind: "amount"; draft: AddDraft }
  | { kind: "giver"; draft: AddDraft }
  | { kind: "choose"; purpose: "add" | "lookup"; draft: AddDraft; candidates: string[] };

export type DeskState = {
  ledger: Ledger;
  pending?: Pending;
  lastGiftId?: string;
  by?: string;
};

export type Reply = {
  /** The reply in English: shown and spoken when the desk is set to English. */
  text: string;
  /** The reply in Hindi: shown and spoken when the desk is set to Hindi. */
  say: string;
  tone: "ok" | "ask" | "info" | "warn";
  /** Entries to highlight in the register. */
  giftIds?: string[];
  /** A family whose history should be shown. */
  familyId?: string;
  /** The entries a search found, newest first. */
  found?: string[];
};

export type Turn = { state: DeskState; reply: Reply; intents: Intent[] };

const rupeesHi = (n: number) => `${toHindiWords(n)} रुपये`;

function describeGift(g: { amount: number; mode: Mode; item?: string }): { en: string; hi: string } {
  const parts: string[] = [];
  const hi: string[] = [];
  if (g.amount) {
    parts.push(`${formatRupees(g.amount)}${g.mode === "upi" ? " UPI" : " cash"}`);
    hi.push(`${toHindiWords(g.amount)}${g.mode === "upi" ? " यूपीआई से" : ""}`);
  }
  if (g.item) {
    parts.push(g.item);
    hi.push(g.item);
  }
  return { en: parts.join(" + "), hi: hi.join(" और ") };
}

function lastTime(l: Ledger, familyId: string, excludeId?: string): Gift | undefined {
  return previousGift(l, familyId, excludeId);
}

function commit(state: DeskState, draft: AddDraft, family: Family, isNew: boolean): Turn {
  let ledger = upsertFamily(state.ledger, isNew ? family : enrichFamily(family, draft.giver));
  const res = addGift(ledger, family.id, draft.amount ?? 0, draft.mode, draft.item, draft.heard, state.by);
  ledger = res.ledger;
  const f = familyOf(ledger, family.id)!;
  const d = describeGift(res.gift);
  let text = `Written: ${labelEn(f)}, ${d.en}.`;
  let say = `लिख लिया। ${labelHi(f)}, ${d.hi}।`;

  const prev = lastTime(ledger, f.id, res.gift.id);
  if (prev) {
    const ev = eventOf(ledger, prev.eventId);
    const p = describeGift(prev);
    text += ` Last time, at ${ev?.title}: ${p.en}.`;
    say += ` पिछली बार ${p.hi}।`;
  } else if (isNew) {
    text += " New family.";
  }
  return {
    state: { ...state, ledger, pending: undefined, lastGiftId: res.gift.id },
    reply: { text, say, tone: "ok", giftIds: [res.gift.id], familyId: f.id },
    intents: [],
  };
}

function askWhich(state: DeskState, purpose: "add" | "lookup", draft: AddDraft, candidates: Family[]): Turn {
  const opts = candidates.map((f) => labelEn(f));
  const optsHi = candidates.map((f) => labelHi(f));
  const n = candidates.length;
  return {
    state: { ...state, pending: { kind: "choose", purpose, draft, candidates: candidates.map((f) => f.id) } },
    reply: {
      text: `${n} families match. ${opts.join(", or ")}. Which one?`,
      say: `${n === 2 ? "दो" : n} परिवार मिले। ${optsHi.join(", या ")}। कौन से?`,
      tone: "ask",
    },
    intents: [],
  };
}

function tryAdd(state: DeskState, draft: AddDraft): Turn {
  if (giverIsEmpty(draft.giver)) {
    const d = describeGift({ amount: draft.amount ?? 0, mode: draft.mode, item: draft.item });
    return {
      state: { ...state, pending: { kind: "giver", draft } },
      reply: { text: `${d.en}. Who gave it?`, say: `${d.hi}, किसने दिए?`, tone: "ask" },
      intents: [],
    };
  }
  if (draft.amount === undefined && !draft.item) {
    return {
      state: { ...state, pending: { kind: "amount", draft } },
      reply: {
        text: `${labelEn(draft.giver)}. How much?`,
        say: `${labelHi(draft.giver)} ने कितने दिए?`,
        tone: "ask",
      },
      intents: [],
    };
  }
  const r = resolveFamily(state.ledger.families, draft.giver);
  if (r.kind === "ambiguous") return askWhich(state, "add", draft, r.candidates);
  if (r.kind === "found") return commit(state, draft, r.family, false);
  return commit(state, draft, makeFamily(draft.giver, draft.side), true);
}

function lookupReply(state: DeskState, family: Family): Turn {
  const l = state.ledger;
  const hist = historyOf(l, family.id);
  if (!hist.length) {
    return {
      state: { ...state, pending: undefined },
      reply: { text: `${labelEn(family)}: no entries yet.`, say: `${labelHi(family)} की कोई एंट्री नहीं है।`, tone: "info" },
      intents: [],
    };
  }
  const past = hist.filter((g) => !eventOf(l, g.eventId)?.current);
  const latest = past[0] ?? hist[0];
  const ev = eventOf(l, latest.eventId);
  const d = describeGift(latest);
  const say = ev?.current
    ? `${labelHi(family)} ने आज ${d.hi} दिए हैं।`
    : `${labelHi(family)} ने ${ev?.titleHi} में ${d.hi} दिए थे।`;
  const text = ev?.current ? `${labelEn(family)} gave ${d.en} today.` : `${labelEn(family)} gave ${d.en} at ${ev?.title}.`;
  return {
    state: { ...state, pending: undefined },
    reply: { text, say, tone: "info", familyId: family.id },
    intents: [],
  };
}

function tryLookup(state: DeskState, draft: AddDraft): Turn {
  const r = resolveFamily(state.ledger.families, draft.giver);
  if (r.kind === "ambiguous") return askWhich(state, "lookup", draft, r.candidates);
  if (r.kind === "found") return lookupReply(state, r.family);
  return {
    state: { ...state, pending: undefined },
    reply: {
      text: `${labelEn(draft.giver)} is not in the register.`,
      say: `${labelHi(draft.giver)} रजिस्टर में नहीं मिले।`,
      tone: "warn",
    },
    intents: [],
  };
}

// --- Searching the register by voice ------------------------------------------

/** "Sharma ji, Kanpur wale" / "Kanpur wale" / "Bade mama ji": a giver as said, for English replies. */
function giverEn(g: GiverRef): string {
  const rel = g.relation ? g.relation.split(" ").map(titleCase).join(" ") : "";
  const who = g.name && rel ? `${g.name} ${rel.toLowerCase()}` : g.name ? `${g.name} ji` : rel ? `${rel} ji` : "";
  const where = g.place ? `${g.place} wale` : g.group ? `${g.group} wale` : "";
  return [who, where].filter(Boolean).join(", ");
}

function giverHi(g: GiverRef): string {
  const rel = g.relation ? relationHindi(g.relation) : "";
  const who = g.name && rel ? `${g.name} ${rel}` : g.name ? `${g.name} जी` : rel ? `${rel} जी` : "";
  const where = g.place ? `${g.place} वाले` : g.group ? `${g.group} वाले` : "";
  return [who, where].filter(Boolean).join(" ");
}

/** What was searched for, in words: "Kanpur wale, over ₹5,000, UPI". */
function searchLabel(q: SearchQuery, giver: GiverRef | undefined, eventTitle?: { en: string; hi: string }) {
  const en: string[] = [];
  const hi: string[] = [];
  if (giver && !giverIsEmpty(giver)) {
    en.push(giverEn(giver));
    hi.push(giverHi(giver));
  }
  if (q.amount !== undefined) {
    en.push(formatRupees(q.amount));
    hi.push(toHindiWords(q.amount));
  }
  if (q.min !== undefined) {
    en.push(`over ${formatRupees(q.min)}`);
    hi.push(`${toHindiWords(q.min)} से ज़्यादा`);
  }
  if (q.max !== undefined) {
    en.push(`under ${formatRupees(q.max)}`);
    hi.push(`${toHindiWords(q.max)} से कम`);
  }
  if (q.mode) {
    en.push(q.mode === "upi" ? "UPI" : q.mode === "item" ? "items" : "cash");
    hi.push(q.mode === "upi" ? "यूपीआई" : q.mode === "item" ? "सामान" : "कैश");
  }
  if (q.item) {
    en.push(q.item);
    hi.push(q.item);
  }
  if (eventTitle) {
    en.push(`at ${eventTitle.en}`);
    hi.push(`${eventTitle.hi} में`);
  }
  return { en: en.join(", "), hi: hi.join(", ") };
}

const SEARCH_HELP: Reply = {
  text: 'Say what to look for: "Kanpur wale kaun aaye?", "5000 se zyada kisne diya?" or "UPI wale dikhao".',
  say: "बताइए किसे ढूंढना है। जैसे, कानपुर वाले कौन आए, या पाँच हज़ार से ज़्यादा किसने दिया।",
  tone: "info",
};

function searchReply(state: DeskState, q: SearchQuery): Turn {
  const l = state.ledger;
  const s: DeskState = { ...state, pending: undefined };
  const empty = !q.giver && q.amount === undefined && q.min === undefined && q.max === undefined && !q.mode && !q.item && !q.wedding && !q.today;
  if (empty) return { state: s, reply: SEARCH_HELP, intents: [] };

  const r = searchLedger(l, q);
  if (r.noWedding) {
    return {
      state: s,
      reply: {
        text: `No wedding called "${q.wedding}" in the register.`,
        say: `${q.wedding} की शादी रजिस्टर में नहीं मिली।`,
        tone: "warn",
        found: [],
      },
      intents: [],
    };
  }
  const label = searchLabel(q, r.giver, r.event ? { en: r.event.title, hi: r.event.titleHi } : undefined);
  const found = r.gifts.map((g) => g.id);
  if (!r.gifts.length) {
    return {
      state: s,
      reply: { text: `No entries for ${label.en}.`, say: `${label.hi}: कोई एंट्री नहीं मिली।`, tone: "info", found },
      intents: [],
    };
  }

  // One entry: read it out in full.
  if (r.gifts.length === 1) {
    const g = r.gifts[0];
    const f = familyOf(l, g.familyId);
    const ev = eventOf(l, g.eventId);
    const d = describeGift(g);
    const who = f ? labelEn(f) : "";
    const whoHi = f ? labelHi(f) : "";
    return {
      state: s,
      reply: {
        text: ev?.current ? `${who} gave ${d.en} today.` : `${who} gave ${d.en} at ${ev?.title}.`,
        say: ev?.current ? `${whoHi} ने आज ${d.hi} दिए हैं।` : `${whoHi} ने ${ev?.titleHi} में ${d.hi} दिए थे।`,
        tone: "info",
        found,
      },
      intents: [],
    };
  }

  const t = sumGifts(r.gifts);
  const famIds = [...new Set(r.gifts.map((g) => g.familyId))];
  const fams = famIds.map((id) => familyOf(l, id)).filter(Boolean) as Family[];
  const n = r.gifts.length;
  const fn = fams.length;
  let text = `${label.en}: ${n} entries from ${fn} ${fn === 1 ? "family" : "families"}`;
  let say = `${label.hi}: ${fn} परिवार, ${n} एंट्री`;
  if (t.total) {
    text += `, ${formatRupees(t.total)} in all.`;
    say += `, कुल ${rupeesHi(t.total)}।`;
  } else {
    text += ".";
    say += "।";
  }
  // A few families: name them, so the answer is complete by ear.
  if (fn <= 3) {
    text += ` ${fams.map((f) => labelEn(f)).join("; ")}.`;
    say += ` ${fams.map((f) => labelHi(f)).join(", ")}।`;
  }
  return { state: s, reply: { text: cap1(text), say, tone: "info", found }, intents: [] };
}

const cap1 = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function lastGift(state: DeskState): Gift | undefined {
  const l = state.ledger;
  return l.gifts.find((g) => g.id === state.lastGiftId) ?? giftsToday(l)[0];
}

function correct(state: DeskState, intent: Extract<Intent, { kind: "correct" }>): Turn {
  const gift = lastGift(state);
  if (!gift) {
    return {
      state,
      reply: { text: "There is no entry to change.", say: "बदलने के लिए कोई एंट्री नहीं है।", tone: "warn" },
      intents: [],
    };
  }
  let ledger = state.ledger;
  let familyId = gift.familyId;

  if (intent.giver && !giverIsEmpty(intent.giver)) {
    const old = familyOf(ledger, gift.familyId)!;
    const merged: GiverRef = {
      name: intent.giver.name ?? old.name,
      relation: intent.giver.relation ?? old.relation,
      place: intent.giver.place ?? old.place,
      group: intent.giver.group ?? old.group,
    };
    // A new name means a different person: don't carry the old place across.
    if (intent.giver.name && !intent.giver.place) merged.place = undefined;
    const moved = regiftTo(ledger, gift.id, merged);
    ledger = moved.ledger;
    familyId = moved.familyId;
  }
  if (intent.amount !== undefined) ledger = updateGift(ledger, gift.id, { amount: intent.amount, mode: gift.mode === "item" ? "cash" : gift.mode });

  const g = ledger.gifts.find((x) => x.id === gift.id)!;
  const f = familyOf(ledger, familyId)!;
  const d = describeGift(g);
  return {
    state: { ...state, ledger, pending: undefined, lastGiftId: g.id },
    reply: {
      text: `Fixed: ${labelEn(f)}, ${d.en}.`,
      say: `ठीक कर दिया। ${labelHi(f)}, ${d.hi}।`,
      tone: "ok",
      giftIds: [g.id],
      familyId: f.id,
    },
    intents: [],
  };
}

function undo(state: DeskState): Turn {
  const gift = lastGift(state);
  if (!gift || eventOf(state.ledger, gift.eventId)?.current !== true) {
    return { state, reply: { text: "There is no entry to remove.", say: "हटाने के लिए कोई एंट्री नहीं है।", tone: "warn" }, intents: [] };
  }
  const f = familyOf(state.ledger, gift.familyId);
  const ledger = removeGift(state.ledger, gift.id);
  const d = describeGift(gift);
  return {
    state: { ...state, ledger, pending: undefined, lastGiftId: undefined },
    reply: {
      text: `Removed: ${f ? labelEn(f) : ""}, ${d.en}.`,
      say: `हटा दिया। ${f ? labelHi(f) : ""}, ${d.hi}।`,
      tone: "ok",
    },
    intents: [],
  };
}

function totalReply(state: DeskState): Reply {
  const t = totals(state.ledger);
  return {
    text: `${t.entries} ${t.entries === 1 ? "entry" : "entries"} today. Cash ${formatRupees(t.cash)}, UPI ${formatRupees(t.upi)}. Total ${formatRupees(t.total)}.`,
    say: `आज ${t.entries} एंट्री। कैश ${rupeesHi(t.cash)}${t.upi ? `, यूपीआई ${rupeesHi(t.upi)}` : ""}। कुल ${rupeesHi(t.total)}।`,
    tone: "info",
  };
}

function countReply(state: DeskState, counted: number): Turn {
  const t = totals(state.ledger);
  const diff = counted - t.cash;
  const ledger = { ...state.ledger, countedCash: counted };
  let text: string;
  let say: string;
  let tone: Reply["tone"] = "ok";
  if (diff === 0) {
    text = `The cash matches: ${formatRupees(counted)}.`;
    say = `हिसाब बराबर है। ${rupeesHi(counted)}।`;
  } else {
    tone = "warn";
    text = `Register cash ${formatRupees(t.cash)}, counted ${formatRupees(counted)}. ${formatRupees(Math.abs(diff))} ${diff < 0 ? "short" : "extra"}.`;
    say = `रजिस्टर में ${rupeesHi(t.cash)}, गिने हुए ${rupeesHi(counted)}। ${rupeesHi(Math.abs(diff))} ${diff < 0 ? "कम" : "ज़्यादा"} हैं।`;
  }
  return { state: { ...state, ledger, pending: undefined }, reply: { text, say, tone }, intents: [] };
}

const HELP: Reply = {
  text: 'Say "Sharma ji Kanpur wale 1100", or ask "Sharma ji ne kya diya tha?"',
  say: "बोलिए, शर्मा जी कानपुर वाले ग्यारह सौ। या पूछिए, शर्मा जी ने क्या दिया था।",
  tone: "info",
};

function chooseFrom(state: DeskState, p: Extract<Pending, { kind: "choose" }>, family: Family | null): Turn {
  const draft = p.draft;
  if (p.purpose === "lookup") return family ? lookupReply(state, family) : tryLookup({ ...state, pending: undefined }, draft);
  if (family) return commit(state, draft, family, false);
  return commit(state, draft, makeFamily(draft.giver, draft.side), true);
}

/** Answer to a pending question, if this utterance is one. */
function continuePending(state: DeskState, intents: Intent[], heard: string): Turn | null {
  if (!state.pending) return null;
  let p: Pending = state.pending;
  const first = intents[0];

  if (first.kind === "no" || first.kind === "undo") {
    return {
      state: { ...state, pending: undefined },
      reply: { text: "Okay, left it.", say: "ठीक है, छोड़ दिया।", tone: "info" },
      intents,
    };
  }

  if (p.kind === "amount") {
    const amount = first.kind === "add" ? first.amount : first.kind === "correct" ? first.amount : undefined;
    const item = first.kind === "add" ? first.item : undefined;
    const sameGiver = first.kind !== "add" || giverIsEmpty(first.giver);
    if ((amount !== undefined || item) && sameGiver) {
      const mode = first.kind === "add" && (first.mode === "upi" || (first.mode === "item" && !amount)) ? first.mode : p.draft.mode;
      return tryAdd({ ...state, pending: undefined }, { ...p.draft, amount, item: item ?? p.draft.item, mode, heard: `${p.draft.heard} · ${heard}` });
    }
    return null;
  }

  if (p.kind === "giver") {
    if (first.kind === "add" && !giverIsEmpty(first.giver) && first.amount === undefined) {
      return tryAdd({ ...state, pending: undefined }, { ...p.draft, giver: first.giver, side: first.side, heard: `${p.draft.heard} · ${heard}` });
    }
    if (first.kind === "lookup" || first.kind === "correct") return null;
    return null;
  }

  // choose
  p = { ...p, draft: { ...p.draft, heard: `${p.draft.heard} · ${heard}` } };
  const candidates = p.candidates.map((id) => familyOf(state.ledger, id)).filter(Boolean) as Family[];
  if (first.kind === "choose") {
    if (first.index === -1) return chooseFrom({ ...state, pending: undefined }, p, null);
    const f = candidates[first.index];
    if (f) return chooseFrom({ ...state, pending: undefined }, p, f);
  }
  const g = first.kind === "add" || first.kind === "lookup" ? first.giver : first.kind === "correct" ? first.giver : undefined;
  const extraAmount = first.kind === "add" ? first.amount : undefined;
  if (g && !giverIsEmpty(g)) {
    const merged: GiverRef = { ...p.draft.giver, ...Object.fromEntries(Object.entries(g).filter(([, v]) => v)) };
    const fits = matchFamilies(candidates, merged);
    const draft = { ...p.draft, giver: merged, amount: extraAmount ?? p.draft.amount };
    if (fits.length === 1) return chooseFrom({ ...state, pending: undefined }, { ...p, draft }, fits[0].family);
    if (fits.length === 0 && (g.place || g.group || g.relation)) return chooseFrom({ ...state, pending: undefined }, { ...p, draft }, null);
    return askWhich(state, p.purpose, draft, fits.length ? fits.map((x) => x.family) : candidates);
  }
  return null;
}

/** Handle one utterance at the desk. */
export function handle(state: DeskState, utterance: string): Turn {
  const heard = utterance.trim();
  const intents = parseAll(heard);

  const cont = continuePending(state, intents, heard);
  if (cont) return { ...cont, intents };

  // A fresh sentence replaces any unanswered question.
  let s: DeskState = { ...state, pending: undefined };
  const first = intents[0];

  switch (first.kind) {
    case "add": {
      // Several entries in one breath: commit each; stop at the first question.
      const ids: string[] = [];
      const texts: string[] = [];
      const says: string[] = [];
      let lastReply: Reply | undefined;
      for (const it of intents) {
        if (it.kind !== "add") continue;
        const turn = tryAdd(s, { giver: it.giver, amount: it.amount, mode: it.mode, item: it.item, side: it.side, heard });
        s = turn.state;
        lastReply = turn.reply;
        texts.push(turn.reply.text);
        says.push(turn.reply.say);
        if (turn.reply.giftIds) ids.push(...turn.reply.giftIds);
        if (turn.reply.tone === "ask") {
          return { state: s, reply: { ...turn.reply, text: texts.join(" "), say: says.join(" "), giftIds: ids }, intents };
        }
      }
      if (intents.length > 1) {
        return {
          state: s,
          reply: { text: `${ids.length} entries written.`, say: `${ids.length} एंट्री लिख लीं।`, tone: "ok", giftIds: ids },
          intents,
        };
      }
      return { state: s, reply: lastReply!, intents };
    }
    case "lookup":
      return { ...tryLookup(s, { giver: first.giver, mode: "cash", heard }), intents };
    case "search":
      return { ...searchReply(s, first.query), intents };
    case "correct":
      return { ...correct(s, first), intents };
    case "undo":
      return { ...undo(s), intents };
    case "total":
      return { state: s, reply: totalReply(s), intents };
    case "count":
      return { ...countReply(s, first.amount), intents };
    case "help":
      return { state: s, reply: HELP, intents };
    case "yes":
      return { state: s, reply: { text: "Okay.", say: "ठीक है।", tone: "info" }, intents };
    case "no":
      return {
        state: s,
        reply: { text: "What should change?", say: "क्या बदलना है?", tone: "ask" },
        intents,
      };
    default:
      return {
        state: s,
        reply: {
          text: 'Didn’t catch that. Try "Sharma ji Kanpur wale 1100".',
          say: "समझ नहीं आया। ऐसे बोलिए, शर्मा जी कानपुर वाले ग्यारह सौ।",
          tone: "warn",
        },
        intents,
      };
  }
}

/**
 * The register's search box: whatever is said or typed there is a search,
 * so "Sharma", "2100" or "UPI" alone find entries instead of writing one.
 */
export function searchFor(state: DeskState, utterance: string): Turn {
  const heard = utterance.trim();
  let intent = parseAll(`${heard} dikhao`)[0];
  if (intent.kind !== "search") {
    const plain = parseAll(heard)[0];
    const query: SearchQuery = {};
    if ((plain.kind === "add" || plain.kind === "lookup" || plain.kind === "correct") && plain.giver && !giverIsEmpty(plain.giver)) query.giver = plain.giver;
    if ((plain.kind === "add" || plain.kind === "correct") && plain.amount !== undefined) query.amount = plain.amount;
    if (plain.kind === "add" && plain.item) query.item = plain.item;
    intent = { kind: "search", query };
  }
  const query = intent.kind === "search" ? intent.query : {};
  return { ...searchReply({ ...state, pending: undefined }, query), intents: [intent] };
}

// --- Editing by hand -----------------------------------------------------------

export type EntryEdit = { name: string; place: string; amount: number; mode: Mode; item?: string };

/** Read the edit form's name and place the same way a spoken sentence is read. */
function giverFromForm(name: string, place: string): GiverRef {
  const n = name.trim().replace(/\s+(ji|जी)$/i, "");
  const p = place.trim().replace(/\s+(wale|वाले)$/i, "");
  if (!n && !p) return {};
  const first = parseAll(`${n}${n ? " ji" : ""}${p ? ` ${p} wale` : ""} 1`)[0];
  const g = first?.kind === "add" ? first.giver : undefined;
  return g && !giverIsEmpty(g) ? g : { name: n || undefined, place: p || undefined };
}

/** Change any entry in the register: who gave it, how much, and how. */
export function editEntry(state: DeskState, id: string, e: EntryEdit): Turn {
  const gift = state.ledger.gifts.find((g) => g.id === id);
  if (!gift) return { state, reply: { text: "That entry is no longer there.", say: "यह एंट्री नहीं मिली।", tone: "warn" }, intents: [] };
  let ledger = state.ledger;
  let familyId = gift.familyId;
  const old = familyOf(ledger, gift.familyId);
  const giver = giverFromForm(e.name, e.place);
  if (old && !giverIsEmpty(giver)) {
    // Still the same family (a spelling fix, or a place added): keep it. Otherwise move the entry.
    if (matchFamilies([old], giver).length) ledger = upsertFamily(ledger, enrichFamily(old, giver));
    else {
      const moved = regiftTo(ledger, id, giver);
      ledger = moved.ledger;
      familyId = moved.familyId;
    }
  }
  const item = e.item?.trim() || undefined;
  ledger = updateGift(ledger, id, { amount: Math.max(0, Math.round(e.amount || 0)), mode: e.mode, item });
  const g = ledger.gifts.find((x) => x.id === id)!;
  const f = familyOf(ledger, familyId)!;
  const d = describeGift(g);
  return {
    state: { ...state, ledger, pending: undefined },
    reply: { text: `Changed: ${labelEn(f)}, ${d.en}.`, say: `बदल दिया। ${labelHi(f)}, ${d.hi}।`, tone: "ok", giftIds: [id], familyId: f.id },
    intents: [],
  };
}

/** Remove any entry from the register. */
export function deleteEntry(state: DeskState, id: string): Turn {
  const gift = state.ledger.gifts.find((g) => g.id === id);
  if (!gift) return { state, reply: { text: "That entry is no longer there.", say: "यह एंट्री नहीं मिली।", tone: "warn" }, intents: [] };
  const f = familyOf(state.ledger, gift.familyId);
  const d = describeGift(gift);
  return {
    state: {
      ...state,
      ledger: removeGift(state.ledger, id),
      pending: undefined,
      lastGiftId: state.lastGiftId === id ? undefined : state.lastGiftId,
    },
    reply: { text: `Removed: ${f ? labelEn(f) : ""}, ${d.en}.`, say: `हटा दिया। ${f ? labelHi(f) : ""}, ${d.hi}।`, tone: "ok" },
    intents: [],
  };
}
