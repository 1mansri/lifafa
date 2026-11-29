// Shared data shapes. Plain data only, so the whole ledger can live in
// localStorage and travel as JSON.

export type Mode = "cash" | "upi" | "item";

export type Side = "groom" | "bride";

/** Who gave the gift, as the desk heard it. */
export type GiverRef = {
  /** Surname or full name as heard, e.g. "Sharma", "Ramesh Gupta", "शर्मा". */
  name?: string;
  /** Relation, e.g. "mama", "bade mama". */
  relation?: string;
  /** Place, e.g. "Kanpur", "Gomti Nagar". */
  place?: string;
  /** Group, e.g. "office", "gaon". */
  group?: string;
};

export type Family = {
  id: string;
  /** Best display name: the name, or the relation when there is no name. */
  display: string;
  name?: string;
  relation?: string;
  place?: string;
  group?: string;
  /** Sound keys used to recognise the family again, in either script. */
  nameKey?: string;
  placeKey?: string;
  groupKey?: string;
  side?: Side;
};

export type Gift = {
  id: string;
  familyId: string;
  eventId: string;
  /** Rupees. 0 for item-only gifts. */
  amount: number;
  mode: Mode;
  item?: string;
  /** Who recorded it at the desk. */
  by?: string;
  /** Exactly what was said or typed, kept for checking later. */
  heard: string;
  at: number;
};

export type WeddingEvent = {
  id: string;
  /** e.g. "Rahul weds Priya". */
  title: string;
  /** The same in Hindi, for the speech voice. */
  titleHi: string;
  date: string;
  /** true for the wedding being run at this desk; false for past family weddings. */
  current: boolean;
};

export type Ledger = {
  version: 1;
  events: WeddingEvent[];
  families: Family[];
  gifts: Gift[];
  /** Cash counted at the end of the night, for the tally. */
  countedCash?: number;
};

// --- What the parser understood ------------------------------------------

/** "Kanpur wale kaun aaye?", "5000 se zyada kisne diya?": filters over every wedding in the register. */
export type SearchQuery = {
  giver?: GiverRef;
  /** Exactly this amount. */
  amount?: number;
  /** More than this amount. */
  min?: number;
  /** Less than this amount. */
  max?: number;
  mode?: Mode;
  /** Words naming a gift item, e.g. "saree". */
  item?: string;
  /** Words naming one wedding, e.g. "Rohit" from "Rohit ki shaadi mein". */
  wedding?: string;
  /** Only the wedding being run at the desk ("aaj"). */
  today?: boolean;
};

export type Intent =
  | { kind: "add"; giver: GiverRef; amount?: number; mode: Mode; item?: string; side?: Side }
  | { kind: "lookup"; giver: GiverRef }
  | { kind: "search"; query: SearchQuery }
  | { kind: "correct"; giver?: GiverRef; amount?: number; place?: string }
  | { kind: "undo" }
  | { kind: "total" }
  | { kind: "count"; amount: number }
  | { kind: "yes" }
  | { kind: "no" }
  | { kind: "choose"; index: number }
  | { kind: "help" }
  | { kind: "unknown" };
