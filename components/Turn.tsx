"use client";

// The turn: what was heard, each phrase tagged with the slip field it filled,
// then the answer: a filled slip, a question with choices, or a short card.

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
  Smartphone,
  Undo2,
  Volume2,
  Wallet,
} from "lucide-react";
import type { Pending } from "@/lib/desk";
import { eventOf, familyOf, historyOf, totals } from "@/lib/ledger";
import { formatRupees } from "@/lib/numbers";
import type { Family, Gift as GiftT, Intent, Ledger } from "@/lib/types";
import type { DeskController, LogLine } from "./useDeskController";
import {
  cap,
  familyFor,
  giftsByIds,
  hasHindi,
  heardWithRoles,
  lastTimeGift,
  modeLabel,
  monthYear,
  questionOf,
  sentencesOf,
  timeOf,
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

const TAG: Record<FieldRole, string> = { naam: "Naam", jagah: "Jagah", rakam: "Rakam", tareeka: "Tareeka" };
const ORDINALS = ["pehle wale", "doosre wale", "teesre wale", "chauthe wale"];

/** After tapping an answer, keep keyboard focus in the turn rather than losing it to the page. */
function answer(c: DeskController, say: string) {
  c.run(say, "demo");
  requestAnimationFrame(() => document.getElementById("turn")?.focus({ preventScroll: true }));
}

const reducedMotion = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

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
  return new Set(groupedWords(line).flatMap((g) => (g.role ? [g.role] : [])));
}

/** The field a waiting question needs, shown as an empty box in the sentence. */
function missingField(p: Pending | undefined): FieldRole | null {
  if (!p) return null;
  return p.kind === "choose" ? "jagah" : p.kind === "amount" ? "rakam" : "naam";
}

const EXAMPLE: HeardToken[] = [
  { text: "शर्मा जी", role: "naam" },
  { text: "कानपुर वाले", role: "jagah" },
  { text: "ग्यारह सौ एक", role: "rakam" },
];

type Tok = HeardToken & { gap?: boolean };

function Tokens({ toks, animate }: { toks: Tok[]; animate?: boolean }) {
  return (
    <>
      {toks.map((t, i) =>
        t.gap && t.role ? (
          <span key={i} className={cx(s.tok, s.gap)}>
            <span className={s.w} aria-hidden="true" />
            <span className={s.t} lang="en">
              {TAG[t.role]}?
            </span>
          </span>
        ) : (
          <span key={i} className={cx(s.tok, !t.role && s.plain)} style={animate ? { ["--i" as string]: i } : undefined}>
            <span className={s.w}>{t.text}</span>
            {t.role && (
              <span className={s.t} lang="en">
                {TAG[t.role]}
              </span>
            )}
          </span>
        ),
      )}
    </>
  );
}

export function HeardLine({ c }: { c: DeskController }) {
  const line = c.latest;

  if (c.mic === "listening" || c.mic === "processing") {
    const text = c.mic === "processing" ? "" : c.interim;
    return (
      <div className={s.heardBlock}>
        <p className={cx(s.heardLabel, s.ix, s.live)}>
          <Ear size={14} aria-hidden="true" />
          <span>{c.mic === "processing" ? "Likh raha hoon" : "Sun raha hoon"}</span>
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
          <span>Aise boliye</span>
        </p>
        <p className={cx(s.heard, s.example)} lang="hi">
          <Tokens toks={EXAMPLE} />
        </p>
      </div>
    );
  }

  const toks: Tok[] = groupedWords(line);
  const asking = line.reply.tone === "ask" ? missingField(c.pending) : null;
  if (asking && !toks.some((t) => t.role === asking)) {
    const gap: Tok = { text: "", role: asking, gap: true };
    if (asking === "naam") toks.unshift(gap);
    else if (asking === "rakam") toks.push(gap);
    else {
      let at = -1;
      toks.forEach((t, i) => {
        if (t.role === "naam") at = i;
      });
      toks.splice(at + 1, 0, gap);
    }
  }
  const animate = line.source !== "typed";
  return (
    <div className={s.heardBlock}>
      <p className={cx(s.heardLabel, s.ix)}>
        <Ear size={14} aria-hidden="true" />
        <span>Suna</span>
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

function Reply({ c, line, text }: { c: DeskController; line: LogLine; text: string }) {
  return (
    <div className={s.reply}>
      <button className={s.replyBtn} onClick={() => c.replay(line.reply)} aria-label="Phir se suniye" title="Phir se suniye">
        <Volume2 size={18} aria-hidden="true" />
      </button>
      <p lang="hi">{text}</p>
    </div>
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
  return (
    <dl className={cx(s.fields, draft && s.draft, two && s.fieldsTwo)}>
      <Cell label="Naam" f={naam} />
      <Cell label={jagah.label ?? "Jagah"} f={jagah} />
      {!two && <Cell label="Tareeka" f={tareeka} />}
      {!two && (
        <div className={s.amt}>
          <dt className={cx(rakam.tagged && s.tagged, rakam.missing && s.need)}>Rakam</dt>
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

function giftFields(l: Ledger, g: GiftT, tagged: Set<FieldRole>) {
  const f = familyOf(l, g.familyId);
  const where = whereField(f);
  return {
    naam: { value: whoLabel(f), tagged: tagged.has("naam") } as F,
    jagah: { value: where.value, label: where.label, tagged: tagged.has("jagah") } as F,
    tareeka: { value: modeLabel(g.mode), tagged: tagged.has("tareeka") } as F,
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

function SlipTime({ at }: { at?: number }) {
  return at ? <span className={cx(s.slipTime, "num")}>{timeOf(at)}</span> : null;
}

function Timeline({ l, family }: { l: Ledger; family: Family }) {
  const hist = historyOf(l, family.id);
  if (!hist.length) return <p className={s.muted}>Abhi koi entry nahi</p>;
  return (
    <ol className={s.timeline}>
      {hist.map((g) => {
        const ev = eventOf(l, g.eventId);
        return (
          <li key={g.id} className={ev?.current ? s.tlNow : undefined}>
            <span className={s.tlDot} aria-hidden="true" />
            <span className={s.tlEvent}>{ev?.title}</span>
            <span className={s.tlWhen}>{ev?.current ? "Aaj" : ev ? monthYear(ev.date) : ""}</span>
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
        <span className={s.hK}>Pichhli baar</span>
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
              <small>{whereField(f).value || modeLabel(g.mode)}</small>
            </span>
            <span className={cx(s.cmpAmt, "num")}>{g.amount ? formatRupees(g.amount) : cap(g.item)}</span>
          </li>
        );
      })}
    </ul>
  );
}

const GHOST = (
  <Slip ghost head={<Chip tone="info">Udaharan</Chip>}>
    <Fields naam={{ value: "शर्मा जी" }} jagah={{ value: "कानपुर" }} tareeka={{ value: "Cash" }} rakam={{ value: 1101 }} />
  </Slip>
);

// ---------------------------------------------------------------- the question

function AskCard({ c, line, pending }: { c: DeskController; line: LogLine; pending: Pending }) {
  const l = c.ledger;
  const d = pending.draft;
  const choose = pending.kind === "choose";
  const lookup = choose && pending.purpose === "lookup";
  const cands = choose ? (pending.candidates.map((id) => familyOf(l, id)).filter(Boolean) as Family[]) : [];
  const where = whereField(d.giver);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "nearest", behavior: reducedMotion() ? "auto" : "smooth" });
  }, []);

  const q = choose ? questionOf(line.reply.say) : line.reply.say;
  const sub = choose ? `${cands.map(placeOf).join(" ya ")}?` : line.reply.text;
  const hint = choose ? placeOf(cands[0]) : pending.kind === "amount" ? "2100" : "Sharma ji";
  const animate = line.source !== "typed";

  return (
    <div className={s.ask} ref={ref}>
      <div className={s.askQ}>
        <span className={cx(s.round, s.roundMari)}>
          <MessageCircleQuestion size={20} aria-hidden="true" />
        </span>
        <div>
          <p className={s.q} lang="hi">
            {q}
          </p>
          <p className={s.qSub}>{sub}</p>
        </div>
      </div>
      <div className={s.askBody}>
        <Fields
          draft
          two={lookup}
          naam={{ value: whoLabel(d.giver), missing: pending.kind === "giver" }}
          jagah={{ label: where.label, value: where.value, missing: choose }}
          tareeka={{ value: modeLabel(d.mode) }}
          rakam={{ value: d.amount, item: d.item, missing: pending.kind === "amount" }}
        />
        {choose && (
          <div className={s.choices} role="group" aria-label={`Kaun se ${whoLabel(cands[0])}?`} data-animate={animate || undefined}>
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
                    <span className={s.cWhen}>{ev ? `${ev.title}, ${monthYear(ev.date)}` : "Pehli baar"}</span>
                    {prev && <span className={s.cK}>Pichhli baar</span>}
                  </span>
                </button>
              );
            })}
          </div>
        )}
        {pending.kind === "amount" && (
          <div className={cx(s.choices, s.quick)} role="group" aria-label="Rakam chuniye" data-animate={animate || undefined}>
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
                <span>Naya parivar</span>
              </button>
            )}
            <button className={s.btnText} onClick={() => answer(c, "nahi")}>
              Chhod do
            </button>
          </div>
          <p className={s.hint}>
            <MicIcon size={16} aria-hidden="true" />
            <span>
              Bas boliye: <b>{hint}</b>
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- the turn

export function TurnBody({ c }: { c: DeskController }) {
  const l = c.ledger;
  const line = c.latest;
  if (!line) return GHOST;

  const intent: Intent = line.intents[0] ?? { kind: "unknown" };
  const tone = line.reply.tone;
  const pending = c.pending;
  const tagged = heardRoles(line);
  const first = sentencesOf(line.reply.say)[0] ?? line.reply.say;

  // A question is waiting: the draft with its blank field, and the choices.
  if (tone === "ask" && pending) {
    const written = giftsByIds(l, line.reply.giftIds);
    return (
      <>
        {written.length > 0 && (
          <Slip head={<Chip tone="ok" icon={<Check size={16} aria-hidden="true" />}>Likh liya</Chip>}>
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
      <Slip
        head={<Chip tone="ok" icon={<Check size={16} aria-hidden="true" />}>{`${gifts.length} entries likh li`}</Chip>}
        foot={<Reply c={c} line={line} text={first} />}
      >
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
                Likh liya
              </Chip>
              {isNew && <Chip tone="rani">Naya parivar</Chip>}
            </span>
            <SlipTime at={g.at} />
          </>
        }
        foot={
          <>
            <LastTime l={l} familyId={g.familyId} />
            <Reply c={c} line={line} text={verdictOf(line.reply.say)} />
          </>
        }
      >
        <Fields {...giftFields(l, g, tagged)} />
      </Slip>
    );
  }

  if (tone === "ok" && gifts.length === 1) {
    const g = gifts[0];
    const old = line.before.gifts.find((x) => x.id === g.id);
    const f = giftFields(l, g, tagged);
    if (old) {
      const of = familyOf(line.before, old.familyId);
      const nf = familyOf(l, g.familyId);
      if (old.amount && old.amount !== g.amount) f.rakam.struck = old.amount;
      if (whoLabel(of) !== whoLabel(nf)) f.naam.struck = whoLabel(of);
      const ow = whereField(of).value;
      if (ow && ow !== whereField(nf).value) f.jagah.struck = ow;
      if (old.mode !== g.mode) f.tareeka.struck = modeLabel(old.mode);
    }
    return (
      <Slip
        head={
          <>
            <Chip tone="ok" icon={<Pencil size={16} aria-hidden="true" />}>
              Sudhaar ho gaya
            </Chip>
            <SlipTime at={g.at} />
          </>
        }
        foot={<Reply c={c} line={line} text={first} />}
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
              Hata diya
            </Chip>
          }
          foot={<Reply c={c} line={line} text={first} />}
        >
          <Fields {...giftFields(line.before, removed, new Set())} />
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
              Pichhla hisaab
            </Chip>
          }
          foot={<Reply c={c} line={line} text={line.reply.say} />}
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

  const t = totals(l);

  if (intent.kind === "total") {
    return (
      <Slip
        head={
          <>
            <Chip tone="info" icon={<Wallet size={16} aria-hidden="true" />}>
              Aaj ka kul
            </Chip>
            <span className={s.slipTime}>{t.entries} lifafe</span>
          </>
        }
        foot={<Reply c={c} line={line} text={line.reply.say} />}
      >
        <p className={cx(s.bigFigure, "num")}>{formatRupees(t.total)}</p>
        <dl className={s.miniGrid}>
          <div>
            <dt>Cash</dt>
            <dd className="num">{formatRupees(t.cash)}</dd>
          </div>
          <div>
            <dt>UPI</dt>
            <dd className="num">{formatRupees(t.upi)}</dd>
          </div>
          <div>
            <dt>Saamaan</dt>
            <dd className="num">{t.items}</dd>
          </div>
        </dl>
      </Slip>
    );
  }

  if (intent.kind === "count" && l.countedCash !== undefined) {
    const diff = l.countedCash - t.cash;
    return (
      <Slip
        head={
          <Chip tone={diff === 0 ? "ok" : "warn"} icon={<Calculator size={16} aria-hidden="true" />}>
            Raat ka hisaab
          </Chip>
        }
        foot={<Reply c={c} line={line} text={line.reply.say} />}
      >
        <dl className={s.miniGrid}>
          <div>
            <dt>Register cash</dt>
            <dd className="num">{formatRupees(t.cash)}</dd>
          </div>
          <div>
            <dt>Gina</dt>
            <dd className="num">{formatRupees(l.countedCash)}</dd>
          </div>
          <div className={diff === 0 ? s.okText : s.warnText}>
            <dt>Nateeja</dt>
            <dd className="num">{diff === 0 ? "Barabar" : `${formatRupees(Math.abs(diff))} ${diff > 0 ? "zyada" : "kam"}`}</dd>
          </div>
        </dl>
      </Slip>
    );
  }

  const STATUS: Partial<Record<Intent["kind"], string>> = { yes: "Theek hai", help: "Aise boliye" };
  let status = STATUS[intent.kind];
  const st: Tone = tone === "warn" ? "warn" : tone === "ask" ? "ask" : "info";
  const wasLookup = line.pendingBefore?.kind === "choose" && line.pendingBefore.purpose === "lookup";
  if (line.pendingBefore && (intent.kind === "undo" || intent.kind === "no")) status = "Chhod diya";
  if (!status && wasLookup && tone === "warn") status = "Register mein nahi mile";
  if (!status) {
    if (intent.kind === "lookup") status = tone === "warn" ? "Register mein nahi mile" : "Abhi koi entry nahi";
    else if (intent.kind === "undo") status = "Hatane ke liye entry nahi";
    else if (intent.kind === "correct") status = "Badalne ke liye entry nahi";
    else if (intent.kind === "no") status = pending ? "Chhod diya" : tone === "ask" ? "Kya badalna hai?" : "Chhod diya";
    else if (intent.kind === "unknown") status = "Samajh nahi aaya";
    else status = tone === "warn" ? "Dhyan dijiye" : "Theek hai";
  }
  const icon =
    st === "warn" ? <CircleAlert size={16} aria-hidden="true" /> : st === "ask" ? <MessageCircleQuestion size={16} aria-hidden="true" /> : <Info size={16} aria-hidden="true" />;

  return (
    <>
      <Slip head={<Chip tone={st} icon={icon}>{status}</Chip>} foot={<Reply c={c} line={line} text={line.reply.say} />}>
        {intent.kind === "no" && tone === "ask" && (
          <div className={s.askActions}>
            <button className={s.btnLine} onClick={() => answer(c, "pichli entry hatao")}>
              <Undo2 size={16} aria-hidden="true" />
              <span>Pichhli entry hatao</span>
            </button>
          </div>
        )}
      </Slip>
      {intent.kind === "unknown" && GHOST}
    </>
  );
}
