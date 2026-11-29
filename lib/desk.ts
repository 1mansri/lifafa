// The conversation at the gift desk.
//
// Each spoken sentence is parsed, applied to the register, and answered with
// one short line that is both shown and spoken back in Hindi, so the person
// at the desk can keep their eyes on the envelopes. When something is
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
  removeGift,
  resolveFamily,
  totals,
  updateGift,
  upsertFamily,
} from "./ledger";
import { formatRupees, toHindiWords } from "./numbers";
import { giverIsEmpty, parseAll } from "./parse";
import type { Family, Gift, GiverRef, Intent, Ledger, Mode, Side } from "./types";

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
  /** Shown on screen. */
  text: string;
  /** Spoken aloud, in Hindi. */
  say: string;
  tone: "ok" | "ask" | "info" | "warn";
  /** Entries to highlight in the register. */
  giftIds?: string[];
  /** A family whose history should be shown. */
  familyId?: string;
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
  return historyOf(l, familyId).find((g) => g.id !== excludeId && !eventOf(l, g.eventId)?.current);
}

function commit(state: DeskState, draft: AddDraft, family: Family, isNew: boolean): Turn {
  let ledger = upsertFamily(state.ledger, isNew ? family : enrichFamily(family, draft.giver));
  const res = addGift(ledger, family.id, draft.amount ?? 0, draft.mode, draft.item, draft.heard, state.by);
  ledger = res.ledger;
  const f = familyOf(ledger, family.id)!;
  const d = describeGift(res.gift);
  let text = `Likh liya: ${labelEn(f)} — ${d.en}.`;
  let say = `लिख लिया। ${labelHi(f)}, ${d.hi}।`;

  const prev = lastTime(ledger, f.id, res.gift.id);
  if (prev) {
    const ev = eventOf(ledger, prev.eventId);
    const p = describeGift(prev);
    text += ` Pichhli baar (${ev?.title}) ${p.en}.`;
    say += ` पिछली बार ${p.hi}।`;
  } else if (isNew) {
    text += " Naya parivar.";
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
      text: `${n} parivar mile: ${opts.join(" ya ")}. Kaun se? (ya "naye wale")`,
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
      reply: { text: `${d.en} — kisne diye?`, say: `${d.hi}, किसने दिए?`, tone: "ask" },
      intents: [],
    };
  }
  if (draft.amount === undefined && !draft.item) {
    return {
      state: { ...state, pending: { kind: "amount", draft } },
      reply: {
        text: `${labelEn(draft.giver)} — kitne diye?`,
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
      reply: { text: `${labelEn(family)}: abhi koi entry nahi.`, say: `${labelHi(family)} की कोई एंट्री नहीं है।`, tone: "info" },
      intents: [],
    };
  }
  const lines = hist.map((g) => {
    const ev = eventOf(l, g.eventId);
    return `${ev?.current ? "Aaj" : ev?.title}: ${describeGift(g).en}`;
  });
  const past = hist.filter((g) => !eventOf(l, g.eventId)?.current);
  const latest = past[0] ?? hist[0];
  const ev = eventOf(l, latest.eventId);
  const d = describeGift(latest);
  const say = ev?.current
    ? `${labelHi(family)} ने आज ${d.hi} दिए हैं।`
    : `${labelHi(family)} ने ${ev?.titleHi} में ${d.hi} दिए थे।`;
  return {
    state: { ...state, pending: undefined },
    reply: { text: `${labelEn(family)} — ${lines.join(" · ")}`, say, tone: "info", familyId: family.id },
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
      text: `${labelEn(draft.giver)}: register mein nahi mile.`,
      say: `${labelHi(draft.giver)} रजिस्टर में नहीं मिले।`,
      tone: "warn",
    },
    intents: [],
  };
}

function lastGift(state: DeskState): Gift | undefined {
  const l = state.ledger;
  return l.gifts.find((g) => g.id === state.lastGiftId) ?? giftsToday(l)[0];
}

function correct(state: DeskState, intent: Extract<Intent, { kind: "correct" }>): Turn {
  const gift = lastGift(state);
  if (!gift) {
    return {
      state,
      reply: { text: "Badalne ke liye koi entry nahi hai.", say: "बदलने के लिए कोई एंट्री नहीं है।", tone: "warn" },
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
    const others = ledger.families.filter((f) => f.id !== old.id);
    const found = matchFamilies(others, merged)[0]?.family;
    const onlyThisGift = ledger.gifts.filter((g) => g.familyId === old.id).length === 1;
    if (found) {
      familyId = found.id;
      ledger = updateGift(ledger, gift.id, { familyId });
      if (onlyThisGift) ledger = { ...ledger, families: ledger.families.filter((f) => f.id !== old.id) };
    } else if (onlyThisGift) {
      const replaced = { ...makeFamily(merged, old.side), id: old.id };
      ledger = upsertFamily(ledger, replaced);
    } else {
      const fresh = makeFamily(merged, old.side);
      ledger = upsertFamily(ledger, fresh);
      familyId = fresh.id;
      ledger = updateGift(ledger, gift.id, { familyId });
    }
  }
  if (intent.amount !== undefined) ledger = updateGift(ledger, gift.id, { amount: intent.amount, mode: gift.mode === "item" ? "cash" : gift.mode });

  const g = ledger.gifts.find((x) => x.id === gift.id)!;
  const f = familyOf(ledger, familyId)!;
  const d = describeGift(g);
  return {
    state: { ...state, ledger, pending: undefined, lastGiftId: g.id },
    reply: {
      text: `Theek kiya: ${labelEn(f)} — ${d.en}.`,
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
    return { state, reply: { text: "Hatane ke liye koi entry nahi.", say: "हटाने के लिए कोई एंट्री नहीं है।", tone: "warn" }, intents: [] };
  }
  const f = familyOf(state.ledger, gift.familyId);
  const ledger = removeGift(state.ledger, gift.id);
  const d = describeGift(gift);
  return {
    state: { ...state, ledger, pending: undefined, lastGiftId: undefined },
    reply: {
      text: `Hata diya: ${f ? labelEn(f) : ""} — ${d.en}.`,
      say: `हटा दिया। ${f ? labelHi(f) : ""}, ${d.hi}।`,
      tone: "ok",
    },
    intents: [],
  };
}

function totalReply(state: DeskState): Reply {
  const t = totals(state.ledger);
  return {
    text: `Aaj ${t.entries} entries · cash ${formatRupees(t.cash)} · UPI ${formatRupees(t.upi)}${t.items ? ` · ${t.items} saamaan` : ""} · kul ${formatRupees(t.total)}.`,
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
    text = `Hisaab barabar: register mein cash ${formatRupees(t.cash)}, gina hua ${formatRupees(counted)}.`;
    say = `हिसाब बराबर है। ${rupeesHi(counted)}।`;
  } else {
    tone = "warn";
    const word = diff < 0 ? "kam" : "zyada";
    text = `Register mein cash ${formatRupees(t.cash)}, gina hua ${formatRupees(counted)}: ${formatRupees(Math.abs(diff))} ${word}.`;
    say = `रजिस्टर में ${rupeesHi(t.cash)}, गिने हुए ${rupeesHi(counted)}। ${rupeesHi(Math.abs(diff))} ${diff < 0 ? "कम" : "ज़्यादा"} हैं।`;
  }
  return { state: { ...state, ledger, pending: undefined }, reply: { text, say, tone }, intents: [] };
}

const HELP: Reply = {
  text:
    'Boliye: "Sharma ji Kanpur wale gyarah sau" · "Verma ji 2100 online" · "Sharma ji ne kya diya tha?" · "nahi, 2100" · "pichhli entry hatao" · "kul kitna hua" · "cash gina 45000"',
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
      reply: { text: "Theek hai, chhod diya.", say: "ठीक है, छोड़ दिया।", tone: "info" },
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
          reply: { text: `${ids.length} entries: ${texts.join(" ")}`, say: `${ids.length} एंट्री लिख लीं।`, tone: "ok", giftIds: ids },
          intents,
        };
      }
      return { state: s, reply: lastReply!, intents };
    }
    case "lookup":
      return { ...tryLookup(s, { giver: first.giver, mode: "cash", heard }), intents };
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
      return { state: s, reply: { text: "Theek hai.", say: "ठीक है।", tone: "info" }, intents };
    case "no":
      return {
        state: s,
        reply: { text: 'Kya badalna hai? Boliye "nahi, 2100" ya "pichhli entry hatao".', say: "क्या बदलना है?", tone: "ask" },
        intents,
      };
    default:
      return {
        state: s,
        reply: {
          text: 'Samajh nahi aaya. Aise boliye: "Sharma ji Kanpur wale gyarah sau".',
          say: "समझ नहीं आया। ऐसे बोलिए, शर्मा जी कानपुर वाले ग्यारह सौ।",
          tone: "warn",
        },
        intents,
      };
  }
}
