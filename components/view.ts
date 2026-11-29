// Small read-only helpers the view uses to turn register data into labels.

import { conceptOf } from "@/lib/lexicon";
import { familyOf, previousGift } from "@/lib/ledger";
import { findNumbers } from "@/lib/numbers";
import { hasDevanagari, keysMatch, soundKey, tokenize, titleCase } from "@/lib/text";
import type { Family, Gift, GiverRef, Intent, Ledger } from "@/lib/types";

export const hasHindi = (s?: string) => Boolean(s && hasDevanagari(s));

/** "Sharma ji", "Bade mama ji", "Sunita bua" */
export function whoLabel(f: Family | GiverRef | undefined): string {
  if (!f) return "";
  const rel = f.relation ? f.relation.split(" ").map(titleCase).join(" ") : "";
  if (f.name && rel) return `${f.name} ${rel.toLowerCase()}`;
  if (f.name) return `${f.name} ${hasDevanagari(f.name) ? "जी" : "ji"}`;
  if (rel) return `${rel} ji`;
  if (f.group) return `${f.group} wale`;
  return f.place ? `${f.place} wale` : "";
}

/** The place-like field and what to call it. */
export function whereField(f: Family | GiverRef | undefined): { label: string; value: string } {
  if (!f) return { label: "Jagah", value: "" };
  if (f.place) return { label: "Jagah", value: f.place };
  if (f.group) return { label: "Group", value: f.group };
  return { label: "Jagah", value: "" };
}

/** "saree" → "Saree": only the first letter, so "chandi ka sikka" stays a phrase. */
export function cap(s?: string): string {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : "";
}

export function modeLabel(mode: Gift["mode"]): string {
  return mode === "upi" ? "UPI" : mode === "item" ? "Saamaan" : "Cash";
}

/** The most recent gift from an earlier wedding, if any. */
export function lastTimeGift(l: Ledger, familyId: string): Gift | undefined {
  return previousGift(l, familyId);
}

export function monthYear(date: string): string {
  const d = new Date(date + "T12:00:00");
  return d.toLocaleDateString("en-IN", { month: "short", year: "numeric" });
}

export function dayMonth(date: string): string {
  const d = new Date(date + "T12:00:00");
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export function timeOf(at: number): string {
  return new Date(at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
}

export function giftsByIds(l: Ledger, ids: string[] | undefined): Gift[] {
  if (!ids) return [];
  return ids.map((id) => l.gifts.find((g) => g.id === id)).filter(Boolean) as Gift[];
}

export function familyFor(l: Ledger, g: Gift | undefined): Family | undefined {
  return g ? familyOf(l, g.familyId) : undefined;
}

/** A Hindi reply split into its sentences ("लिख लिया।", "पिछली बार इक्कीस सौ।"). */
export function sentencesOf(say: string): string[] {
  return say.split(/(?<=[।?])\s*/).filter(Boolean);
}

/**
 * The reply without the sentence that repeats what the slip already shows:
 * "लिख लिया। शर्मा जी कानपुर वाले, ग्यारह सौ एक। पिछली बार इक्कीस सौ।" → "लिख लिया। पिछली बार इक्कीस सौ।"
 */
export function verdictOf(say: string): string {
  const parts = sentencesOf(say);
  if (parts.length <= 1) return say;
  return [parts[0], ...parts.slice(1).filter((p) => p.startsWith("पिछली बार"))].join(" ");
}

/** An English reply split into sentences. */
function sentencesEn(text: string): string[] {
  return text.split(/(?<=[.?!])\s+/).filter(Boolean);
}

/** The first sentence of a reply, in either language. */
export function firstSentence(text: string, lang: "hi" | "en"): string {
  return (lang === "hi" ? sentencesOf(text) : sentencesEn(text))[0] ?? text;
}

/**
 * English verdict, the counterpart of verdictOf:
 * "Written: Sharma ji, Kanpur wale, ₹1,101 cash. Last time, at Rohit ki shaadi: ₹2,100 cash."
 * → "Written. Last time, at Rohit ki shaadi: ₹2,100 cash."
 */
export function verdictEn(text: string): string {
  const parts = sentencesEn(text);
  if (!parts.length) return text;
  const head = parts[0].includes(":") ? `${parts[0].split(":")[0]}.` : parts[0];
  return [head, ...parts.slice(1).filter((p) => p.startsWith("Last time"))].join(" ");
}

/** A question without the list of options the buttons already show: "दो परिवार मिले। कौन से?" */
export function questionOf(say: string): string {
  const parts = sentencesOf(say);
  return parts.length > 2 ? `${parts[0]} ${parts[parts.length - 1]}` : say;
}

export type Role = "naam" | "jagah" | "rakam" | "tareeka" | null;
export type HeardToken = { text: string; role: Role };

/**
 * Split what was heard into words, each tagged with the slip field it
 * filled, so the screen can show how the sentence was understood.
 */
export function heardWithRoles(heard: string, intent: Intent | undefined): HeardToken[] {
  const tokens = tokenize(heard);
  const roles: Role[] = tokens.map(() => null);
  if (!intent || !("giver" in intent || "amount" in intent || intent.kind === "search")) return tokens.map((t) => ({ text: t.raw, role: null }));

  const q = intent.kind === "search" ? intent.query : undefined;
  const giver = "giver" in intent ? intent.giver : q?.giver;
  const amount =
    intent.kind === "add" || intent.kind === "correct" || intent.kind === "count" ? intent.amount : (q?.amount ?? q?.min ?? q?.max);

  if (amount !== undefined) {
    for (const span of findNumbers(tokens)) {
      if (span.value === amount) for (let k = span.start; k < span.end; k++) roles[k] = "rakam";
    }
  }
  const mark = (value: string | undefined, role: Role) => {
    if (!value) return;
    const keys = value.split(/\s+/).map(soundKey);
    tokens.forEach((t, i) => {
      if (roles[i]) return;
      const k = soundKey(t.raw);
      if (k && keys.some((x) => keysMatch(x, k))) roles[i] = role;
    });
  };
  mark(giver?.name, "naam");
  mark(giver?.place ?? giver?.group, "jagah");
  if (giver?.relation) {
    tokens.forEach((t, i) => {
      const c = conceptOf(t);
      if (!roles[i] && c && (c.startsWith("rel:") || c.startsWith("qual:"))) roles[i] = "naam";
    });
  }
  tokens.forEach((t, i) => {
    if (roles[i]) return;
    const c = conceptOf(t);
    // "ji" belongs to the name before it; payment words fill Tareeka; gift items fill Rakam.
    if (c === "ji" && roles[i - 1] === "naam") roles[i] = "naam";
    else if (c === "wale" && roles[i - 1] === "jagah") roles[i] = "jagah";
    else if (c === "upi" || c === "cash") roles[i] = "tareeka";
    else if (c === "item" || c === "material" || c === "itemtail") roles[i] = "rakam";
  });
  return tokens.map((t, i) => ({ text: t.raw, role: roles[i] }));
}
