"use client";

// The turn: what was heard, each phrase tagged with the slip field it filled,
// then the answer: a filled slip, a question with choices, or a short card.
// Every word on screen comes from i18n.ts, in the desk's language.

import { useEffect, useRef, type ReactNode } from "react";
import {
  Banknote,
  Calculator,
  Check,
  ChevronDown,
  CircleAlert,
  Ear,
  Gift,
  History,
  Info,
  MessageCircleQuestion,
  Mic as MicIcon,
  Pencil,
  Plus,
  Search,
  Smartphone,
  Undo2,
  Volume2,
  Wallet,
} from "lucide-react";
import type { Pending } from "@/lib/desk";
import { eventOf, familyOf, findWedding, historyOf, sumGifts, totals } from "@/lib/ledger";
import { formatRupees } from "@/lib/numbers";
import type { Family, Gift as GiftT, GiverRef, Intent, Ledger, SearchQuery } from "@/lib/types";
import { modeText, SEARCH_EXAMPLES, useT, useUi, type Strings, type UiLang } from "./i18n";
import type { DeskController, LogLine } from "./useDeskController";
import {
  cap,
  familyFor,
  firstSentence,
  giftsByIds,
  hasHindi,
  heardWithRoles,
  lastTimeGift,
  monthYear,
  questionOf,
  timeOf,
  verdictEn,
  verdictOf,
  whereField,
  whoLabel,
  type HeardToken,
  type Role,
} from "./view";
import s from "./desk.module.css";

export const cx = (...c: (string | false | undefined | null)[]) => c.filter(Boolean).join(" ");

type Tone = "ok" | "ask" | "info" | "warn";
type FieldRole = Exclude<Role, null>;
type OnEdit = (giftId: string) => void;

const ORDINALS = ["pehle wale", "doosre wale", "teesre wale", "chauthe wale"];

/** After tapping an answer, keep keyboard focus in the turn rather than losing it to the page. */
function answer(c: DeskController, say: string) {
  c.run(say, "demo");
  requestAnimationFrame(() => document.getElementById("turn")?.focus({ preventScroll: true }));
}

const reducedMotion = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

function tagOf(t: Strings, role: FieldRole): string {
  return role === "naam" ? t.naam : role === "jagah" ? t.jagah : role === "rakam" ? t.rakam : t.tareeka;
}

function whereLabel(t: Strings, f: Family | GiverRef | undefined): string {
  return whereField(f).label === "Group" ? t.group : t.jagah;
}

export function ModeIcon({ mode, size = 16 }: { mode: GiftT["mode"]; size?: number }) {
  if (mode === "upi") return <Smartphone size={size} aria-hidden="true" />;
  if (mode === "item") return <Gift size={size} aria-hidden="true" />;
  return <Banknote size={size} aria-hidden="true" />;
}

function placeOf(f: Family | undefined): string {
  if (!f) return "";
  return `${f.place ?? f.group ?? whoLabel(f)} wale`;
}

// ---------------------------------------------------------------- heard line

/** Every intent in the sentence contributes its tags; neighbouring words of one field share one tag. */
function groupedWords(line: LogLine): HeardToken[] {
  const words =
    line.intents.reduce<HeardToken[] | null>((acc, it) => {
      const w = heardWithRoles(line.heard, it);
      return acc ? acc.map((t, i) => (t.role ? t : w[i])) : w;
    }, null) ?? heardWithRoles(line.heard, undefined);
  const groups: HeardToken[] = [];
  for (const w of words) {
    const last = groups[groups.length - 1];
    if (last && last.role === w.role) last.text += " " + w.text;
    else groups.push({ ...w });
  }
  return groups;
}

function heardRoles(line: LogLine): Set<FieldRole> {
  if (line.source === "edit") return new Set();
  return new Set(groupedWords(line).flatMap((g) => (g.role ? [g.role] : [])));
}

/** The field a waiting question needs, shown as an empty box in the sentence. */
function missingField(p: Pending | undefined): FieldRole | null {
  if (!p) return null;
  return p.kind === "choose" ? "jagah" : p.kind === "amount" ? "rakam" : "naam";
}

const EXAMPLE: Record<"hi" | "en", HeardToken[]> = {
  hi: [
    { text: "शर्मा जी", role: "naam" },
    { text: "कानपुर वाले", role: "jagah" },
    { text: "ग्यारह सौ एक", role: "rakam" },
  ],
  en: [
    { text: "Sharma ji", role: "naam" },
    { text: "Kanpur wale", role: "jagah" },
    { text: "gyarah sau ek", role: "rakam" },
  ],
};

type Tok = HeardToken & { gap?: boolean };

function Tokens({ toks, animate }: { toks: Tok[]; animate?: boolean }) {
  const t = useT();
  return (
    <>
      {toks.map((tok, i) =>
        tok.gap && tok.role ? (
          <span key={i} className={cx(s.tok, s.gap)}>
            <span className={s.w} aria-hidden="true" />
            <span className={s.t} lang="en">
              {tagOf(t, tok.role)}?
            </span>
          </span>
        ) : (
          <span key={i} className={cx(s.tok, !tok.role && s.plain)} style={animate ? { ["--i" as string]: i } : undefined}>
            <span className={s.w}>{tok.text}</span>
            {tok.role && (
              <span className={s.t} lang="en">
                {tagOf(t, tok.role)}
              </span>
            )}
          </span>
        ),
      )}
    </>
  );
}

export function HeardLine({ c }: { c: DeskController }) {
  const t = useT();
  const ui = useUi();
  const line = c.latest;

  if (c.mic === "listening" || c.mic === "processing") {
    const text = c.mic === "processing" ? "" : c.interim;
    return (
      <div className={s.heardBlock}>
        <p className={cx(s.heardLabel, s.ix, s.live)}>
          <Ear size={14} aria-hidden="true" />
          <span>{c.mic === "processing" ? t.micProcessing : t.micListening}</span>
        </p>
        <p className={cx(s.heard, s.interim)} lang={hasHindi(text) ? "hi" : undefined}>
          <span className={s.w}>{text || "…"}</span>
          <span className={s.caret} aria-hidden="true" />
        </p>
      </div>
    );
  }

  if (!line) {
    return (
      <div className={s.heardBlock}>
        <p className={cx(s.heardLabel, s.ix)}>
          <Ear size={14} aria-hidden="true" />
          <span>{t.sayLike}</span>
        </p>
        <p className={cx(s.heard, s.example)} lang={ui === "hi" ? "hi" : undefined}>
          <Tokens toks={EXAMPLE[ui]} />
        </p>
      </div>
    );
  }

  if (line.source === "edit") {
    return (
      <div className={s.heardBlock}>
        <p className={cx(s.heardLabel, s.ix)}>
          <Pencil size={14} aria-hidden="true" />
          <span>{t.byHand}</span>
        </p>
        <p className={cx(s.heard, s.heardLong)} lang={hasHindi(line.heard) ? "hi" : undefined}>
          <span className={cx(s.tok, s.plain)}>
            <span className={s.w}>{line.heard}</span>
          </span>
        </p>
      </div>
    );
  }

  const toks: Tok[] = groupedWords(line);
  const asking = line.reply.tone === "ask" ? missingField(c.pending) : null;
  if (asking && !toks.some((x) => x.role === asking)) {
    const gap: Tok = { text: "", role: asking, gap: true };
    if (asking === "naam") toks.unshift(gap);
    else if (asking === "rakam") toks.push(gap);
    else {
      let at = -1;
      toks.forEach((x, i) => {
        if (x.role === "naam") at = i;
      });
      toks.splice(at + 1, 0, gap);
    }
  }
  const animate = line.source !== "typed";
  return (
    <div className={s.heardBlock}>
      <p className={cx(s.heardLabel, s.ix)}>
        <Ear size={14} aria-hidden="true" />
        <span>{t.heard}</span>
      </p>
      <p
        key={line.id}
        className={cx(s.heard, line.heard.length > 34 && s.heardLong)}
        lang={hasHindi(line.heard) ? "hi" : undefined}
        data-animate={animate || undefined}
      >
        <Tokens toks={toks} animate={animate} />
      </p>
    </div>
  );
}

// ---------------------------------------------------------------- pieces

function Chip({ tone, icon, children }: { tone: Tone | "rani"; icon?: ReactNode; children: ReactNode }) {
  return (
    <span className={cx(s.chip, s[`chip_${tone}`])}>
      {icon}
      <span>{children}</span>
    </span>
  );
}

/** The reply in the desk's language: the short verdict, the first sentence, or all of it. */
function replyText(line: LogLine, ui: "hi" | "en", mode: "verdict" | "first" | "full"): string {
  const r = line.reply;
  if (ui === "en") return mode === "verdict" ? verdictEn(r.text) : mode === "first" ? firstSentence(r.text, "en") : r.text;
  return mode === "verdict" ? verdictOf(r.say) : mode === "first" ? firstSentence(r.say, "hi") : r.say;
}

function Reply({ c, line, mode }: { c: DeskController; line: LogLine; mode: "verdict" | "first" | "full" }) {
  const t = useT();
  const ui = useUi();
  return (
    <div className={s.reply}>
      <button className={s.replyBtn} onClick={() => c.replay(line.reply)} aria-label={t.replay} title={t.replay}>
        <Volume2 size={18} aria-hidden="true" />
      </button>
      <p lang={ui === "hi" ? "hi" : "en"}>{replyText(line, ui, mode)}</p>
    </div>
  );
}

function EditButton({ id, onEdit }: { id?: string; onEdit?: OnEdit }) {
  const t = useT();
  if (!id || !onEdit) return null;
  return (
    <button className={s.slipEdit} onClick={() => onEdit(id)}>
      <Pencil size={14} aria-hidden="true" />
      <span>{t.edit}</span>
    </button>
  );
}

type F = { value?: string; missing?: boolean; struck?: string; tagged?: boolean; label?: string };
type R = { value?: number; item?: string; missing?: boolean; struck?: number; tagged?: boolean };

function Cell({ label, f, className }: { label: string; f: F; className?: string }) {
  return (
    <div className={className}>
      <dt className={cx(f.tagged && s.tagged, f.missing && s.need)}>{label}</dt>
      {f.struck && (
        <dd className={s.struck}>
          <s>{f.struck}</s>
        </dd>
      )}
      <dd className={cx(f.missing && s.missing)} lang={hasHindi(f.value) ? "hi" : undefined}>
        {f.missing ? "?" : f.value || "—"}
      </dd>
    </div>
  );
}

function Fields({ naam, jagah, tareeka, rakam, draft, two }: { naam: F; jagah: F; tareeka: F; rakam: R; draft?: boolean; two?: boolean }) {
  const t = useT();
  return (
    <dl className={cx(s.fields, draft && s.draft, two && s.fieldsTwo)}>
      <Cell label={t.naam} f={naam} />
      <Cell label={jagah.label ?? t.jagah} f={jagah} />
      {!two && <Cell label={t.tareeka} f={tareeka} />}
      {!two && (
        <div className={s.amt}>
          <dt className={cx(rakam.tagged && s.tagged, rakam.missing && s.need)}>{t.rakam}</dt>
          {rakam.struck !== undefined && (
            <dd className={s.struck}>
              <s className="num">{formatRupees(rakam.struck)}</s>
            </dd>
          )}
          {rakam.missing ? (
            <dd className={s.missing}>?</dd>
          ) : rakam.value ? (
            <dd className="num">
              {formatRupees(rakam.value)}
              {rakam.item && <span className={s.plusItem}>+ {cap(rakam.item)}</span>}
            </dd>
          ) : (
            <dd className={s.itemVal}>{cap(rakam.item) || "—"}</dd>
          )}
        </div>
      )}
    </dl>
  );
}

function giftFields(t: Strings, l: Ledger, g: GiftT, tagged: Set<FieldRole>) {
  const f = familyOf(l, g.familyId);
  return {
    naam: { value: whoLabel(f), tagged: tagged.has("naam") } as F,
    jagah: { value: whereField(f).value, label: whereLabel(t, f), tagged: tagged.has("jagah") } as F,
    tareeka: { value: modeText(t, g.mode), tagged: tagged.has("tareeka") } as F,
    rakam: { value: g.amount || undefined, item: g.item, tagged: tagged.has("rakam") } as R,
  };
}

function Slip({ head, children, foot, ghost, undone }: { head?: ReactNode; children?: ReactNode; foot?: ReactNode; ghost?: boolean; undone?: boolean }) {
  return (
    <div className={cx(s.slip, ghost && s.ghost, undone && s.undone)}>
      {head && <div className={s.slipHead}>{head}</div>}
      {children}
      {foot && <div className={s.slipFoot}>{foot}</div>}
    </div>
  );
}

function SlipMeta({ at, id, onEdit }: { at?: number; id?: string; onEdit?: OnEdit }) {
  return (
    <span className={s.slipMeta}>
      {at ? <span className={cx(s.slipTime, "num")}>{timeOf(at)}</span> : null}
      <EditButton id={id} onEdit={onEdit} />
    </span>
  );
}

function Timeline({ l, family }: { l: Ledger; family: Family }) {
  const t = useT();
  const hist = historyOf(l, family.id);
  if (!hist.length) return <p className={s.muted}>{t.noEntries}</p>;
  return (
    <ol className={s.timeline}>
      {hist.map((g) => {
        const ev = eventOf(l, g.eventId);
        return (
          <li key={g.id} className={ev?.current ? s.tlNow : undefined}>
            <span className={s.tlDot} aria-hidden="true" />
            <span className={s.tlEvent}>{ev?.title}</span>
            <span className={s.tlWhen}>{ev?.current ? t.today : ev ? monthYear(ev.date) : ""}</span>
            <span className={cx(s.tlAmt, "num")}>
              {g.amount ? formatRupees(g.amount) : cap(g.item)}
              {g.amount && g.item ? <span className={s.plusItem}>+ {cap(g.item)}</span> : null}
              {g.mode === "upi" && <span className={s.tlTag}>UPI</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function LastTime({ l, familyId }: { l: Ledger; familyId: string }) {
  const t = useT();
  const prev = lastTimeGift(l, familyId);
  if (!prev) return null;
  const ev = eventOf(l, prev.eventId);
  const fam = familyOf(l, familyId);
  const body = (
    <>
      <span className={s.round}>
        <History size={18} aria-hidden="true" />
      </span>
      <span className={s.histText}>
        <span className={s.hK}>{t.lastTime}</span>
        <span className={s.hV}>
          <b className="num">{prev.amount ? formatRupees(prev.amount) : cap(prev.item)}</b>
          <span>
            {ev?.title}, {ev ? monthYear(ev.date) : ""}
          </span>
        </span>
      </span>
    </>
  );
  // With more than one earlier wedding, the row opens the family's full khata.
  if (fam && historyOf(l, familyId).length >= 3) {
    return (
      <details className={s.history}>
        <summary className={s.histRow}>
          {body}
          <ChevronDown size={18} className={s.histChevron} aria-hidden="true" />
        </summary>
        <Timeline l={l} family={fam} />
      </details>
    );
  }
  return <div className={cx(s.history, s.histRow)}>{body}</div>;
}

function CompactGifts({ l, gifts }: { l: Ledger; gifts: GiftT[] }) {
  const t = useT();
  return (
    <ul className={s.compact}>
      {gifts.map((g) => {
        const f = familyFor(l, g);
        return (
          <li key={g.id}>
            <span className={s.tile}>
              <ModeIcon mode={g.mode} />
            </span>
            <span className={s.cmpWho}>
              <b>{whoLabel(f)}</b>
              <small>{whereField(f).value || modeText(t, g.mode)}</small>
            </span>
            <span className={cx(s.cmpAmt, "num")}>{g.amount ? formatRupees(g.amount) : cap(g.item)}</span>
          </li>
        );
      })}
    </ul>
  );
}

function Ghost() {
  const t = useT();
  const ui = useUi();
  return (
    <Slip ghost head={<Chip tone="info">{t.example}</Chip>}>
      <Fields
        naam={{ value: ui === "hi" ? "शर्मा जी" : "Sharma ji" }}
        jagah={{ value: ui === "hi" ? "कानपुर" : "Kanpur" }}
        tareeka={{ value: t.modeCash }}
        rakam={{ value: 1101 }}
      />
    </Slip>
  );
}

// ---------------------------------------------------------------- search

/** The filters of a search as short chips: "Kanpur wale", "₹5,000 se zyada", "UPI", "Rohit ki shaadi". */
export function searchChips(t: Strings, ui: UiLang, l: Ledger, q: SearchQuery): { text: string; scope?: boolean }[] {
  const out: { text: string; scope?: boolean }[] = [];
  const g = q.giver;
  if (g?.name || g?.relation) out.push({ text: whoLabel({ name: g.name, relation: g.relation }) });
  const where = g?.place ?? g?.group;
  if (where) out.push({ text: `${where} ${hasHindi(where) ? "वाले" : "wale"}` });
  if (q.amount !== undefined) out.push({ text: formatRupees(q.amount) });
  const cmp = (word: string, n: number) => (ui === "en" ? `${word} ${formatRupees(n)}` : `${formatRupees(n)} ${word}`);
  if (q.min !== undefined) out.push({ text: cmp(t.over, q.min) });
  if (q.max !== undefined) out.push({ text: cmp(t.under, q.max) });
  if (q.mode) out.push({ text: modeText(t, q.mode) });
  if (q.item) out.push({ text: cap(q.item) });
  if (q.wedding) out.push({ text: findWedding(l, q.wedding)?.title ?? `${q.wedding}?`, scope: true });
  else if (q.today) out.push({ text: t.today, scope: true });
  else out.push({ text: t.allWeddings, scope: true });
  return out;
}

export function FilterChips({ chips }: { chips: { text: string; scope?: boolean }[] }) {
  return (
    <p className={s.fChips}>
      {chips.map((ch, i) => (
        <span key={i} className={cx(s.fChip, ch.scope && s.fScope)} lang={hasHindi(ch.text) ? "hi" : undefined}>
          {ch.text}
        </span>
      ))}
    </p>
  );
}

/** Found entries with the wedding each was given at. */
export function FoundList({ l, gifts, limit }: { l: Ledger; gifts: GiftT[]; limit?: number }) {
  const t = useT();
  return (
    <ul className={s.compact}>
      {gifts.slice(0, limit ?? gifts.length).map((g) => {
        const f = familyFor(l, g);
        const ev = eventOf(l, g.eventId);
        const where = whereField(f).value;
        return (
          <li key={g.id}>
            <span className={s.tile} title={modeText(t, g.mode)}>
              <ModeIcon mode={g.mode} />
            </span>
            <span className={s.cmpWho}>
              <b lang={hasHindi(whoLabel(f)) ? "hi" : undefined}>
                {whoLabel(f)}
                {where && <span className={s.cmpWhere}>, {where}</span>}
              </b>
              <small>
                {ev?.current ? `${t.today}, ${ev.title}` : ev ? `${ev.title}, ${monthYear(ev.date)}` : ""}
              </small>
            </span>
            <span className={cx(s.cmpAmt, "num")}>
              {g.amount ? formatRupees(g.amount) : cap(g.item)}
              {g.amount && g.item ? <small className={s.plusItem}>+ {cap(g.item)}</small> : null}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function SearchExamples({ c, label }: { c: DeskController; label?: boolean }) {
  const t = useT();
  return (
    <div className={s.examples}>
      {label && <span className={s.exK}>{t.askLike}</span>}
      {SEARCH_EXAMPLES.map((ex) => (
        <button
          key={ex}
          type="button"
          className={s.exChip}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => c.runSearch(ex, "demo")}
        >
          <Search size={14} aria-hidden="true" />
          <span>{ex}</span>
        </button>
      ))}
    </div>
  );
}

function SearchSlip({ c, line, onSeeList }: { c: DeskController; line: LogLine; onSeeList?: () => void }) {
  const t = useT();
  const ui = useUi();
  const l = c.ledger;
  const intent = line.intents[0];
  const q: SearchQuery = intent?.kind === "search" ? intent.query : {};
  const found = giftsByIds(l, line.reply.found);
  const sum = sumGifts(found);
  const fams = new Set(found.map((g) => g.familyId)).size;
  const empty = Object.keys(q).length === 0;
  return (
    <Slip
      head={
        <>
          <Chip tone={found.length || empty ? "info" : "warn"} icon={<Search size={16} aria-hidden="true" />}>
            {t.search}
          </Chip>
          {!empty && <span className={s.slipTime}>{found.length ? t.found(found.length, fams) : t.noneFound}</span>}
        </>
      }
      foot={<Reply c={c} line={line} mode="full" />}
    >
      {!empty && <FilterChips chips={searchChips(t, ui, l, q)} />}
      {found.length > 0 && sum.total > 0 && <p className={cx(s.bigFigure, s.foundTotal, "num")}>{formatRupees(sum.total)}</p>}
      {found.length > 0 && <FoundList l={l} gifts={found} limit={3} />}
      {found.length > 0 && onSeeList && (
        <button className={cx(s.btnLine, s.seeList)} onClick={onSeeList}>
          <span>
            {t.seeList}
            {found.length > 3 ? ` (+${found.length - 3})` : ""}
          </span>
          <ChevronDown size={16} aria-hidden="true" />
        </button>
      )}
      {(empty || !found.length) && <SearchExamples c={c} label />}
    </Slip>
  );
}

// ---------------------------------------------------------------- the question

function AskCard({ c, line, pending }: { c: DeskController; line: LogLine; pending: Pending }) {
  const t = useT();
  const ui = useUi();
  const l = c.ledger;
  const d = pending.draft;
  const choose = pending.kind === "choose";
  const lookup = choose && pending.purpose === "lookup";
  const cands = choose ? (pending.candidates.map((id) => familyOf(l, id)).filter(Boolean) as Family[]) : [];
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "nearest", behavior: reducedMotion() ? "auto" : "smooth" });
  }, []);

  const q = choose ? (ui === "hi" ? questionOf(line.reply.say) : t.families(cands.length)) : ui === "hi" ? line.reply.say : line.reply.text;
  const sub = choose ? `${cands.map(placeOf).join(` ${t.or} `)}?` : ui === "hi" ? line.reply.text : "";
  const hint = choose ? placeOf(cands[0]) : pending.kind === "amount" ? "2100" : "Sharma ji";
  const animate = line.source !== "typed";

  return (
    <div className={s.ask} ref={ref}>
      <div className={s.askQ}>
        <span className={cx(s.round, s.roundMari)}>
          <MessageCircleQuestion size={20} aria-hidden="true" />
        </span>
        <div>
          <p className={s.q} lang={ui === "hi" ? "hi" : "en"}>
            {q}
          </p>
          {sub && <p className={s.qSub}>{sub}</p>}
        </div>
      </div>
      <div className={s.askBody}>
        <Fields
          draft
          two={lookup}
          naam={{ value: whoLabel(d.giver), missing: pending.kind === "giver" }}
          jagah={{ label: whereLabel(t, d.giver), value: whereField(d.giver).value, missing: choose }}
          tareeka={{ value: modeText(t, d.mode) }}
          rakam={{ value: d.amount, item: d.item, missing: pending.kind === "amount" }}
        />
        {choose && (
          <div className={s.choices} role="group" aria-label={`${t.whichOne} ${whoLabel(cands[0])}?`} data-animate={animate || undefined}>
            {cands.map((f, i) => {
              const prev = lastTimeGift(l, f.id);
              const ev = prev ? eventOf(l, prev.eventId) : undefined;
              return (
                <button key={f.id} className={s.choice} onClick={() => answer(c, ORDINALS[i] ?? placeOf(f))} style={{ ["--i" as string]: i }}>
                  <span className={s.cRow}>
                    <span className={s.cName}>{placeOf(f)}</span>
                    {prev && <span className={cx(s.cAmt, "num")}>{prev.amount ? formatRupees(prev.amount) : cap(prev.item)}</span>}
                  </span>
                  <span className={s.cRow}>
                    <span className={s.cWhen}>{ev ? `${ev.title}, ${monthYear(ev.date)}` : t.firstTime}</span>
                    {prev && <span className={s.cK}>{t.lastTime}</span>}
                  </span>
                </button>
              );
            })}
          </div>
        )}
        {pending.kind === "amount" && (
          <div className={cx(s.choices, s.quick)} role="group" aria-label={t.rakam} data-animate={animate || undefined}>
            {[501, 1100, 2100, 5100].map((v, i) => (
              <button key={v} className={s.choice} onClick={() => answer(c, String(v))} style={{ ["--i" as string]: i }}>
                <span className={cx(s.cAmt, "num")}>{formatRupees(v)}</span>
              </button>
            ))}
          </div>
        )}
        <div className={s.askFoot}>
          <div className={s.askActions}>
            {choose && !lookup && (
              <button className={s.btnLine} onClick={() => answer(c, "naye wale")}>
                <Plus size={16} aria-hidden="true" />
                <span>{t.newFamily}</span>
              </button>
            )}
            <button className={s.btnText} onClick={() => answer(c, "nahi")}>
              {t.skip}
            </button>
          </div>
          <p className={s.hint}>
            <MicIcon size={16} aria-hidden="true" />
            <span>
              {t.justSay} <b>{hint}</b>
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- the turn

export function TurnBody({ c, onEdit, onSeeList }: { c: DeskController; onEdit?: OnEdit; onSeeList?: () => void }) {
  const t = useT();
  const l = c.ledger;
  const line = c.latest;
  if (!line) return <Ghost />;

  const intent: Intent = line.intents[0] ?? { kind: "unknown" };
  if (intent.kind === "search") return <SearchSlip c={c} line={line} onSeeList={onSeeList} />;
  const tone = line.reply.tone;
  const pending = c.pending;
  const tagged = heardRoles(line);
  const edited = line.source === "edit";

  // A question is waiting: the draft with its blank field, and the choices.
  if (tone === "ask" && pending) {
    const written = giftsByIds(l, line.reply.giftIds);
    return (
      <>
        {written.length > 0 && (
          <Slip head={<Chip tone="ok" icon={<Check size={16} aria-hidden="true" />}>{t.written}</Chip>}>
            <CompactGifts l={l} gifts={written} />
          </Slip>
        )}
        <AskCard key={line.id} c={c} line={line} pending={pending} />
      </>
    );
  }

  const gifts = giftsByIds(l, line.reply.giftIds);
  const created = gifts.filter((g) => !line.before.gifts.some((b) => b.id === g.id));

  if (tone === "ok" && gifts.length > 1) {
    return (
      <Slip head={<Chip tone="ok" icon={<Check size={16} aria-hidden="true" />}>{t.nWritten(gifts.length)}</Chip>} foot={<Reply c={c} line={line} mode="first" />}>
        <CompactGifts l={l} gifts={gifts} />
      </Slip>
    );
  }

  if (tone === "ok" && gifts.length === 1 && created.length === 1) {
    const g = gifts[0];
    const isNew = !line.before.families.some((f) => f.id === g.familyId);
    return (
      <Slip
        head={
          <>
            <span className={s.chips}>
              <Chip tone="ok" icon={<Check size={16} aria-hidden="true" />}>
                {t.written}
              </Chip>
              {isNew && <Chip tone="rani">{t.newFamily}</Chip>}
            </span>
            <SlipMeta at={g.at} id={g.id} onEdit={onEdit} />
          </>
        }
        foot={
          <>
            <LastTime l={l} familyId={g.familyId} />
            <Reply c={c} line={line} mode="verdict" />
          </>
        }
      >
        <Fields {...giftFields(t, l, g, tagged)} />
      </Slip>
    );
  }

  if (tone === "ok" && gifts.length === 1) {
    const g = gifts[0];
    const old = line.before.gifts.find((x) => x.id === g.id);
    const f = giftFields(t, l, g, tagged);
    if (old) {
      const of = familyOf(line.before, old.familyId);
      const nf = familyOf(l, g.familyId);
      if (old.amount !== g.amount && old.amount) f.rakam.struck = old.amount;
      if (whoLabel(of) !== whoLabel(nf)) f.naam.struck = whoLabel(of);
      const ow = whereField(of).value;
      if (ow && ow !== whereField(nf).value) f.jagah.struck = ow;
      if (old.mode !== g.mode) f.tareeka.struck = modeText(t, old.mode);
    }
    return (
      <Slip
        head={
          <>
            <Chip tone="ok" icon={<Pencil size={16} aria-hidden="true" />}>
              {t.corrected}
            </Chip>
            <SlipMeta at={g.at} id={g.id} onEdit={onEdit} />
          </>
        }
        foot={edited ? undefined : <Reply c={c} line={line} mode="first" />}
      >
        <Fields {...f} />
      </Slip>
    );
  }

  if (tone === "ok" && !gifts.length && line.before.gifts.length > l.gifts.length) {
    const removed = line.before.gifts.find((g) => !l.gifts.some((x) => x.id === g.id));
    if (removed) {
      return (
        <Slip
          undone
          head={
            <Chip tone="warn" icon={<Undo2 size={16} aria-hidden="true" />}>
              {t.removed}
            </Chip>
          }
          foot={edited ? undefined : <Reply c={c} line={line} mode="first" />}
        >
          <Fields {...giftFields(t, line.before, removed, new Set())} />
        </Slip>
      );
    }
  }

  // A lookup answer carries a family without writing a gift.
  if (line.reply.familyId && gifts.length === 0) {
    const fam = familyOf(l, line.reply.familyId);
    if (fam) {
      return (
        <Slip
          head={
            <Chip tone="info" icon={<History size={16} aria-hidden="true" />}>
              {t.history}
            </Chip>
          }
          foot={<Reply c={c} line={line} mode="full" />}
        >
          <p className={s.famName}>
            {whoLabel(fam)}
            {whereField(fam).value && <span>{whereField(fam).value} wale</span>}
          </p>
          <Timeline l={l} family={fam} />
        </Slip>
      );
    }
  }

  const tt = totals(l);

  if (intent.kind === "total") {
    return (
      <Slip
        head={
          <>
            <Chip tone="info" icon={<Wallet size={16} aria-hidden="true" />}>
              {t.totalLabel}
            </Chip>
            <span className={s.slipTime}>{t.envelopes(tt.entries)}</span>
          </>
        }
        foot={<Reply c={c} line={line} mode="full" />}
      >
        <p className={cx(s.bigFigure, "num")}>{formatRupees(tt.total)}</p>
        <dl className={s.miniGrid}>
          <div>
            <dt>{t.cash}</dt>
            <dd className="num">{formatRupees(tt.cash)}</dd>
          </div>
          <div>
            <dt>{t.upi}</dt>
            <dd className="num">{formatRupees(tt.upi)}</dd>
          </div>
          <div>
            <dt>{t.items}</dt>
            <dd className="num">{tt.items}</dd>
          </div>
        </dl>
      </Slip>
    );
  }

  if (intent.kind === "count" && l.countedCash !== undefined) {
    const diff = l.countedCash - tt.cash;
    return (
      <Slip
        head={
          <Chip tone={diff === 0 ? "ok" : "warn"} icon={<Calculator size={16} aria-hidden="true" />}>
            {t.nightCount}
          </Chip>
        }
        foot={<Reply c={c} line={line} mode="full" />}
      >
        <dl className={s.miniGrid}>
          <div>
            <dt>{t.registerCash}</dt>
            <dd className="num">{formatRupees(tt.cash)}</dd>
          </div>
          <div>
            <dt>{t.counted}</dt>
            <dd className="num">{formatRupees(l.countedCash)}</dd>
          </div>
          <div className={diff === 0 ? s.okText : s.warnText}>
            <dt>{t.result}</dt>
            <dd className="num">{diff === 0 ? t.match : `${formatRupees(Math.abs(diff))} ${diff > 0 ? t.more : t.less}`}</dd>
          </div>
        </dl>
      </Slip>
    );
  }

  const STATUS: Partial<Record<Intent["kind"], string>> = { yes: t.stOk, help: t.stHelp };
  let status = STATUS[intent.kind];
  const st: Tone = tone === "warn" ? "warn" : tone === "ask" ? "ask" : "info";
  const wasLookup = line.pendingBefore?.kind === "choose" && line.pendingBefore.purpose === "lookup";
  if (line.pendingBefore && (intent.kind === "undo" || intent.kind === "no")) status = t.stDropped;
  if (!status && wasLookup && tone === "warn") status = t.stNotFound;
  if (!status) {
    if (intent.kind === "lookup") status = tone === "warn" ? t.stNotFound : t.stNoEntry;
    else if (intent.kind === "undo") status = t.stNothingToRemove;
    else if (intent.kind === "correct") status = t.stNothingToChange;
    else if (intent.kind === "no") status = pending ? t.stDropped : tone === "ask" ? t.stWhatChange : t.stDropped;
    else if (intent.kind === "unknown") status = t.stUnknown;
    else status = tone === "warn" ? t.stCareful : t.stOk;
  }
  const icon =
    st === "warn" ? <CircleAlert size={16} aria-hidden="true" /> : st === "ask" ? <MessageCircleQuestion size={16} aria-hidden="true" /> : <Info size={16} aria-hidden="true" />;

  return (
    <>
      <Slip head={<Chip tone={st} icon={icon}>{status}</Chip>} foot={<Reply c={c} line={line} mode="full" />}>
        {intent.kind === "no" && tone === "ask" && (
          <div className={s.askActions}>
            <button className={s.btnLine} onClick={() => answer(c, "pichli entry hatao")}>
              <Undo2 size={16} aria-hidden="true" />
              <span>{t.undoLast}</span>
            </button>
          </div>
        )}
      </Slip>
      {intent.kind === "unknown" && <Ghost />}
    </>
  );
}
