"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import {
  Banknote,
  Calculator,
  CalendarHeart,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Download,
  Gift,
  Keyboard,
  Mic as MicIcon,
  MicOff,
  PenLine,
  Pencil,
  Play,
  RotateCcw,
  Search,
  Smartphone,
  Square,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { currentEvent, eventOf, familyOf, giftsToday, sumGifts, totals } from "@/lib/ledger";
import { formatRupees } from "@/lib/numbers";
import { canSpeak } from "@/lib/speech/speak";
import type { Gift as GiftT, Ledger, Mode } from "@/lib/types";
import { LangContext, modeText, useT, useUi, type Strings, type UiLang } from "./i18n";
import { LifafaMark } from "./Icons";
import Story from "./Story";
import { cx, FilterChips, FoundList, HeardLine, ModeIcon, SearchExamples, searchChips, TurnBody } from "./Turn";
import { useAudioLevel } from "./useAudioLevel";
import { DEMO, useDeskController, type DeskController, type Engine, type LogLine } from "./useDeskController";
import { cap, dayMonth, giftsByIds, lastTimeGift, timeOf, whereField, whoLabel } from "./view";
import s from "./desk.module.css";

const hasHi = (t: string) => /[ऀ-ॿ]/.test(t);

// ---------------------------------------------------------------- header controls

function LangToggle({ c }: { c: DeskController }) {
  const t = useT();
  return (
    <div className={s.seg} role="group" aria-label={t.language}>
      <button aria-pressed={c.lang === "hi-IN"} onClick={() => c.setLang("hi-IN")} disabled={c.mic !== "idle"}>
        <span lang="hi">हिंदी</span>
      </button>
      <button aria-pressed={c.lang === "en-IN"} onClick={() => c.setLang("en-IN")} disabled={c.mic !== "idle"}>
        <span>English</span>
      </button>
    </div>
  );
}

function SoundToggle({ c }: { c: DeskController }) {
  const t = useT();
  return (
    <button
      className={s.iconBtn}
      onClick={() => c.setMuted(!c.muted)}
      aria-pressed={!c.muted}
      aria-label={t.sound}
      title={`${t.sound}: ${c.muted ? t.soundOff : t.soundOn}`}
    >
      {c.muted ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
    </button>
  );
}

const ENGINE_NAME: Record<Engine, string> = { sarvam: "Sarvam", browser: "Browser" };

function EngineStatus({ c }: { c: DeskController }) {
  const t = useT();
  if (c.sarvam) {
    return (
      <div className={cx(s.seg, s.segSm)} role="group" aria-label="Speech engine">
        {(["sarvam", "browser"] as const).map((e) => (
          <button key={e} aria-pressed={c.engine === e} onClick={() => c.setEngine(e)} disabled={c.mic !== "idle"}>
            <span>{ENGINE_NAME[e]}</span>
          </button>
        ))}
      </div>
    );
  }
  return (
    <p className={s.engine}>
      <span className={cx(s.ix, s.engineName)}>
        <span className={c.sarvam === null ? s.dotHollow : s.dot} aria-hidden="true" />
        <span>{c.sarvam === null ? t.engineChecking : t.engineBrowser}</span>
      </span>
      {c.sarvam === false && <span className={s.engineNote}>{t.keyNotSet}</span>}
    </p>
  );
}

// ---------------------------------------------------------------- mic

function stateOf(c: DeskController, asking: boolean, t: Strings): { text: string; err?: boolean; hint?: string } {
  if (c.insecure || c.error === "insecure") return { text: t.micInsecure, err: true, hint: t.micInsecureHint };
  if (c.error) return { text: friendlyError(c.error, t), err: true };
  if (c.noMic) return { text: t.micNone, hint: t.micNoneHint };
  if (c.mic === "listening" && c.target === "search") return { text: t.searchListening };
  if (c.mic === "listening") return { text: c.engine === "sarvam" ? t.micRecording : t.micListening };
  if (c.mic === "processing") return { text: t.micProcessing };
  if (asking) return { text: t.micAnswer };
  return { text: t.micIdle };
}

function friendlyError(e: string, t: Strings): string {
  if (/permission|refused/i.test(e)) return t.errPermission;
  if (/blocked|service/i.test(e)) return t.errBlocked;
  if (/sarvam/i.test(e)) return t.errCloud;
  if (/sunai|no-speech/i.test(e)) return t.errNoSpeech;
  if (/internet|network/i.test(e)) return t.errNetwork;
  if (/not available|no microphone/i.test(e)) return t.errNoMic;
  return e.length > 40 ? e.slice(0, 40) + "…" : e;
}

/** A ring that follows the voice level while listening. */
function useLevelRing(c: DeskController) {
  const ringRef = useRef<HTMLSpanElement>(null);
  const onFrame = useCallback((level: number) => {
    const el = ringRef.current;
    if (!el) return;
    // With reduced motion the ring only brightens with the voice; it does not grow.
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) el.style.transform = `scale(${1 + level * 0.3})`;
    el.style.opacity = String(0.35 + level * 0.65);
  }, []);
  useAudioLevel(c.mic === "listening" ? c.stream : null, onFrame);
  return ringRef;
}

function MicGlyph({ c, size }: { c: DeskController; size: number }) {
  if (c.noMic) return <MicOff size={size} strokeWidth={1.75} aria-hidden="true" />;
  if (c.mic === "listening") return <Square size={size * 0.7} fill="currentColor" strokeWidth={0} aria-hidden="true" />;
  return <MicIcon size={size} strokeWidth={1.75} aria-hidden="true" />;
}

function BigMic({ c, asking }: { c: DeskController; asking: boolean }) {
  const t = useT();
  const ringRef = useLevelRing(c);
  const listening = c.mic === "listening";
  const processing = c.mic === "processing";
  const state = stateOf(c, asking, t);
  return (
    <div className={s.micWrap}>
      <div className={cx(s.micBox, asking && s.micAsking)}>
        {listening && <span ref={ringRef} className={s.micRing} aria-hidden="true" />}
        {processing && <span className={s.micArc} aria-hidden="true" />}
        <button
          id="mic"
          className={cx(s.mic, listening && s.micOn, c.noMic && s.micOff)}
          onClick={c.toggleMic}
          aria-disabled={c.noMic || processing || undefined}
          aria-busy={processing || undefined}
          aria-label={listening ? t.micStop : t.micStart}
        >
          <MicGlyph c={c} size={44} />
        </button>
      </div>
      <p className={cx(s.micLabel, state.err && s.micErr)} role={state.err ? "alert" : undefined} title={state.err ? c.error : undefined}>
        {state.err && <CircleAlert size={16} aria-hidden="true" />}
        <span>{state.text}</span>
      </p>
      {state.hint ? (
        <p className={s.micHint}>{state.hint}</p>
      ) : (
        <p className={s.micHint}>
          {t.micOr} <kbd>Space</kbd>
        </p>
      )}
    </div>
  );
}

function DockMic({ c, asking }: { c: DeskController; asking: boolean }) {
  const t = useT();
  const ringRef = useLevelRing(c);
  const listening = c.mic === "listening";
  const processing = c.mic === "processing";
  const state = stateOf(c, asking, t);
  return (
    <button
      className={cx(s.dockMic, listening && s.micOn, asking && s.micAsking, state.err && s.dockErr)}
      onClick={c.toggleMic}
      aria-disabled={c.noMic || processing || undefined}
      aria-busy={processing || undefined}
      aria-label={listening ? t.micStop : `${t.micStart}: ${state.text}`}
    >
      <span className={s.dm}>
        {listening && <span ref={ringRef} className={s.dmRing} aria-hidden="true" />}
        {processing && <span className={s.micArc} aria-hidden="true" />}
        <MicGlyph c={c} size={24} />
      </span>
      <span className={s.dockText}>
        <span>{state.text}</span>
        {state.hint && <small>{state.hint}</small>}
      </span>
    </button>
  );
}

// ---------------------------------------------------------------- typing and demo

function TypeField({ c }: { c: DeskController }) {
  const t = useT();
  const [text, setText] = useState("");
  return (
    <form
      className={s.typeRow}
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return;
        c.run(text, "typed");
        setText("");
      }}
    >
      <label className={s.field}>
        <Keyboard size={18} aria-hidden="true" />
        <span className="sr-only">{t.typeLabel}</span>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Verma ji 2100 online"
          name="entry"
          autoComplete="off"
          enterKeyHint="send"
        />
      </label>
      <button type="submit" disabled={!text.trim()} className={cx(s.btn, s.btnInk)}>
        <PenLine size={16} aria-hidden="true" />
        <span>{t.typeButton}</span>
      </button>
    </form>
  );
}

function DemoStepper({ c }: { c: DeskController }) {
  const t = useT();
  const ui = useUi();
  const i = Math.min(c.demoIndex, DEMO.length - 1);
  const done = c.demoIndex >= DEMO.length;
  const step = DEMO[done ? DEMO.length - 1 : i];
  return (
    <div className={s.demo} role="group" aria-label={t.demo}>
      <span className={s.stepBadge}>
        <span>{t.demo}</span>
        <span className="num">
          <b>{done ? DEMO.length : i + 1}</b>/{DEMO.length}
        </span>
      </span>
      <p className={s.demoText}>
        <span className={s.demoTitle}>{ui === "en" ? step.featureEn : step.feature}</span>
        <span className={s.demoSay} lang={hasHi(step.say) ? "hi" : undefined}>
          “{step.say}”
        </span>
      </p>
      <div className={s.demoCtl}>
        <button className={s.sq} onClick={() => c.setDemoIndex(Math.max(0, i - 1))} disabled={i === 0 && !done} aria-label={t.prev}>
          <ChevronLeft size={18} aria-hidden="true" />
        </button>
        {done ? (
          <button className={cx(s.btn, s.btnInk, s.btnSm)} onClick={() => c.setDemoIndex(0)}>
            <RotateCcw size={16} aria-hidden="true" />
            <span>{t.again}</span>
          </button>
        ) : (
          <button className={cx(s.btn, s.btnInk, s.btnSm)} onClick={() => c.runDemo(i)} aria-label={`${t.play}: ${step.say}`}>
            <Play size={16} aria-hidden="true" />
            <span>{t.play}</span>
          </button>
        )}
        <button
          className={s.sq}
          onClick={() => c.setDemoIndex(Math.min(DEMO.length - 1, i + 1))}
          disabled={done || i >= DEMO.length - 1}
          aria-label={t.next}
        >
          <ChevronRight size={18} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- envelope: the night's total

function Envelope({ c, onWeddings }: { c: DeskController; onWeddings: () => void }) {
  const t = useT();
  const l = c.ledger;
  const tt = totals(l);
  const ev = currentEvent(l);
  const today = giftsToday(l);
  const items = today.filter((g) => g.item).map((g) => g.item as string);
  const given = new Set(today.map((g) => g.familyId));
  const left = l.families.filter((f) => !given.has(f.id)).length;
  const diff = l.countedCash !== undefined ? l.countedCash - tt.cash : undefined;
  return (
    <section className={s.envelope} aria-label={t.totalLabel}>
      <svg className={s.flap} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path className={s.flapFill} d="M0 0 L50 100 L100 0 Z" />
        <path className={s.flapEdge} d="M0 0 L50 100 L100 0" />
      </svg>
      <span className={s.seal} lang="hi" aria-hidden="true">
        <span>शुभ</span>
      </span>
      <div className={s.envBody}>
        <p className={s.envK}>
          <span>{t.kul}</span>
          <button className={s.envTo} onClick={onWeddings} aria-label={`${ev.title}. ${t.changeWedding}`}>
            <span>
              {ev.title}
              {c.mounted && `, ${dayMonth(ev.date)}`}
            </span>
            <ChevronDown size={14} aria-hidden="true" />
          </button>
        </p>
        <p className={cx(s.envTotal, "num")}>{formatRupees(tt.total)}</p>
        <dl className={s.envSplit}>
          <div>
            <dt className={s.ix}>
              <Banknote size={16} aria-hidden="true" />
              <span>{t.cash}</span>
            </dt>
            <dd className="num">{formatRupees(tt.cash)}</dd>
          </div>
          <div>
            <dt className={s.ix}>
              <Smartphone size={16} aria-hidden="true" />
              <span>{t.upi}</span>
            </dt>
            <dd className="num">{formatRupees(tt.upi)}</dd>
          </div>
          <div>
            <dt className={s.ix}>
              <Gift size={16} aria-hidden="true" />
              <span>{t.items}</span>
            </dt>
            <dd className="num">
              {tt.items}
              {items.length > 0 && (
                <small>
                  {cap(items[0])}
                  {items.length > 1 ? ` +${items.length - 1}` : ""}
                </small>
              )}
            </dd>
          </div>
        </dl>
      </div>
      <div className={s.envFoot}>
        {diff === undefined ? (
          <span className={s.ix}>
            <Users size={16} aria-hidden="true" />
            <span>
              {t.leftToCome}: {left}
            </span>
          </span>
        ) : (
          <>
            <span className={s.ix}>
              <Calculator size={16} aria-hidden="true" />
              <span>
                {t.cashCounted}: {formatRupees(l.countedCash ?? 0)}
              </span>
            </span>
            <span className={cx(s.envChip, diff === 0 ? s.envOk : s.envOff)}>
              {diff === 0 ? <Check size={14} aria-hidden="true" /> : <CircleAlert size={14} aria-hidden="true" />}
              <span>{diff === 0 ? t.match : `${formatRupees(Math.abs(diff))} ${diff > 0 ? t.more : t.less}`}</span>
            </span>
          </>
        )}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- editing an entry

const MODES: Mode[] = ["cash", "upi", "item"];

function EditForm({ c, g, onDone }: { c: DeskController; g: GiftT; onDone: () => void }) {
  const t = useT();
  const f = familyOf(c.ledger, g.familyId);
  const [name, setName] = useState(f?.display ?? "");
  const [place, setPlace] = useState(f?.place ?? f?.group ?? "");
  const [amount, setAmount] = useState(g.amount ? String(g.amount) : "");
  const [mode, setMode] = useState<Mode>(g.mode);
  const [item, setItem] = useState(g.item ?? "");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const amt = parseInt(amount.replace(/[^\d]/g, ""), 10) || 0;
  const valid = Boolean((name.trim() || place.trim()) && (amt > 0 || item.trim()));
  useEffect(() => {
    if (!confirmDelete) return;
    const timer = setTimeout(() => setConfirmDelete(false), 3000);
    return () => clearTimeout(timer);
  }, [confirmDelete]);

  return (
    <form
      className={s.editForm}
      aria-label={t.editTitle}
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        c.edit(g.id, { name, place, amount: amt, mode, item });
        onDone();
      }}
      onKeyDown={(e) => e.key === "Escape" && onDone()}
    >
      <p className={s.editHeard}>
        {t.heardPrefix}{" "}
        {g.heard.split(" · ").map((h, k) => (
          <q key={k} lang={hasHi(h) ? "hi" : undefined}>
            {h}
          </q>
        ))}
      </p>
      <div className={s.editGrid}>
        <label className={s.editField}>
          <span>{t.naam}</span>
          <input value={name} onChange={(e) => setName(e.target.value)} autoFocus autoComplete="off" name="name" />
        </label>
        <label className={s.editField}>
          <span>{t.jagah}</span>
          <input value={place} onChange={(e) => setPlace(e.target.value)} autoComplete="off" name="place" />
        </label>
        <label className={s.editField}>
          <span>{t.rakam}</span>
          <input
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            inputMode="numeric"
            placeholder={t.amountPlaceholder}
            autoComplete="off"
            name="amount"
          />
        </label>
        <label className={s.editField}>
          <span>{t.items}</span>
          <input value={item} onChange={(e) => setItem(e.target.value)} placeholder={t.itemPlaceholder} autoComplete="off" name="item" />
        </label>
      </div>
      <div className={s.editRow}>
        <span className={s.editK}>{t.tareeka}</span>
        <div className={cx(s.seg, s.segSm)} role="group" aria-label={t.tareeka}>
          {MODES.map((m) => (
            <button type="button" key={m} aria-pressed={mode === m} onClick={() => setMode(m)}>
              <span>{modeText(t, m)}</span>
            </button>
          ))}
        </div>
      </div>
      {!valid && <p className={s.editNote}>{t.needWhoAndAmount}</p>}
      <div className={s.editActions}>
        <button
          type="button"
          className={cx(s.btnText, s.btnDangerText)}
          onClick={() => {
            if (confirmDelete) {
              c.remove(g.id);
              onDone();
            } else setConfirmDelete(true);
          }}
        >
          <Trash2 size={16} aria-hidden="true" />
          <span>{confirmDelete ? t.delConfirm : t.del}</span>
        </button>
        <span className={s.grow} />
        <button type="button" className={s.btnGhost} onClick={onDone}>
          <span>{t.cancel}</span>
        </button>
        <button type="submit" className={cx(s.btn, s.btnInk, s.btnSm)} disabled={!valid}>
          <Check size={16} aria-hidden="true" />
          <span>{t.save}</span>
        </button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------- register

function Rows({ c, editing, setEditing }: { c: DeskController; editing: string | null; setEditing: (id: string | null) => void }) {
  const t = useT();
  const l = c.ledger;
  const fresh = new Set(c.latest?.reply.giftIds ?? []);
  return (
    <ol className={s.rows}>
      {giftsToday(l).map((g) => {
        const f = familyOf(l, g.familyId);
        const who = whoLabel(f);
        const where = whereField(f).value;
        const prev = f ? lastTimeGift(l, f.id) : undefined;
        const prevEv = prev ? eventOf(l, prev.eventId) : undefined;
        const open = editing === g.id;
        return (
          <li key={g.id} id={`row-${g.id}`} className={cx(s.rowItem, fresh.has(g.id) && s.fresh, open && s.rowOpen)}>
            <button className={s.row} aria-expanded={open} onClick={() => setEditing(open ? null : g.id)}>
              <span className={s.who}>
                <span className={s.tile} title={modeText(t, g.mode)}>
                  <ModeIcon mode={g.mode} />
                </span>
                <span className={s.whoText}>
                  <b lang={hasHi(who) ? "hi" : undefined}>{who}</b>
                  <small>
                    {[where, modeText(t, g.mode)].filter(Boolean).join(", ")}
                    <span className={s.rMetaTime}>, {timeOf(g.at)}</span>
                  </small>
                </span>
              </span>
              <span className={cx(s.rTime, "num")}>{timeOf(g.at)}</span>
              <span className={cx(s.rAmt, "num")}>
                <span className="sr-only">{t.today}: </span>
                {g.amount ? formatRupees(g.amount) : cap(g.item)}
                {g.amount && g.item ? <small> + {cap(g.item)}</small> : null}
              </span>
              <span className={cx(s.rLast, !prev && s.rNew, "num")}>
                <span className="sr-only">{t.colLast}: </span>
                {prev ? (
                  <>
                    {prev.amount ? formatRupees(prev.amount) : cap(prev.item)} ({prevEv?.date.slice(0, 4)})
                  </>
                ) : (
                  t.firstTime
                )}
              </span>
              <span className={s.rEdit} aria-hidden="true">
                <Pencil size={15} />
              </span>
              <span className="sr-only">, {t.edit}</span>
            </button>
            {open && <EditForm c={c} g={g} onDone={() => setEditing(null)} />}
          </li>
        );
      })}
    </ol>
  );
}

function FamilyList({ l, limit }: { l: Ledger; limit: number }) {
  const given = new Set(giftsToday(l).map((g) => g.familyId));
  const left = l.families.filter((f) => !given.has(f.id)).slice(0, limit);
  return (
    <ul className={s.famList}>
      {left.map((f) => {
        const prev = lastTimeGift(l, f.id);
        return (
          <li key={f.id}>
            <span className={s.famWho}>{whoLabel(f)}</span>
            <span className={s.famWhere}>{whereField(f).value}</span>
            <span className="num">{prev?.amount ? formatRupees(prev.amount) : cap(prev?.item)}</span>
          </li>
        );
      })}
    </ul>
  );
}

function Log({ c }: { c: DeskController }) {
  const t = useT();
  if (c.log.length < 2) return null;
  const tone: Record<string, string> = { ok: t.toneOk, ask: t.toneAsk, info: t.toneInfo, warn: t.toneWarn };
  return (
    <details className={s.more}>
      <summary>
        <span>
          {t.earlier} ({c.log.length - 1})
        </span>
        <ChevronDown size={16} aria-hidden="true" />
      </summary>
      <ol className={s.log}>
        {c.log.slice(1, 6).map((x, k) => {
          // The log is newest first: the next newer turn saw the register exactly as this turn left it.
          const after = c.log[k].before;
          const written = (x.reply.giftIds ?? []).map((id) => after.gifts.find((g) => g.id === id)).filter(Boolean);
          return (
            <li key={x.id}>
              {x.source === "edit" ? <span className={s.logTone}>{t.byHand}:</span> : null}
              <q lang={hasHi(x.heard) ? "hi" : undefined}>{x.heard}</q>
              {written.length ? (
                written.map((g) => (
                  <span key={g!.id} className={s.logGift}>
                    <span>{whoLabel(familyOf(after, g!.familyId))}</span>
                    <span className="num">{g!.amount ? formatRupees(g!.amount) : cap(g!.item)}</span>
                  </span>
                ))
              ) : (
                <span className={s.logTone}>{tone[x.reply.tone]}</span>
              )}
            </li>
          );
        })}
      </ol>
    </details>
  );
}

function SearchBar({ c, examples }: { c: DeskController; examples: boolean }) {
  const t = useT();
  const [text, setText] = useState("");
  const listening = c.mic === "listening" && c.target === "search";
  return (
    <form
      className={s.searchBox}
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return;
        c.runSearch(text, "search");
        setText("");
      }}
    >
      <div className={s.searchRow}>
        <label className={s.field}>
          <Search size={18} aria-hidden="true" />
          <span className="sr-only">{t.searchLabel}</span>
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t.searchPlaceholder}
            name="search"
            type="search"
            autoComplete="off"
            enterKeyHint="search"
          />
        </label>
        <button
          type="button"
          className={cx(s.searchMic, listening && s.searchMicOn)}
          onClick={c.toggleSearchMic}
          aria-label={listening ? t.micStop : t.searchSpeak}
          title={t.searchSpeak}
          aria-disabled={c.noMic || c.mic === "processing" || (c.mic === "listening" && !listening) || undefined}
        >
          {listening ? <Square size={14} fill="currentColor" strokeWidth={0} aria-hidden="true" /> : <MicIcon size={18} aria-hidden="true" />}
        </button>
      </div>
      {examples && <SearchExamples c={c} label />}
    </form>
  );
}

function SearchResults({ c, line, onClose }: { c: DeskController; line: LogLine; onClose: () => void }) {
  const t = useT();
  const ui = useUi();
  const l = c.ledger;
  const intent = line.intents[0];
  const found = giftsByIds(l, line.reply.found);
  const sum = sumGifts(found);
  const fams = new Set(found.map((g) => g.familyId)).size;
  return (
    <div className={s.results}>
      <div className={s.resHead}>
        <span className={cx(s.ix, s.resTitle)}>
          <Search size={16} aria-hidden="true" />
          <span>{t.search}</span>
        </span>
        <span className={s.regCount}>{found.length ? t.found(found.length, fams) : t.noneFound}</span>
        <button className={cx(s.btnGhost, s.resClose)} onClick={onClose}>
          <X size={16} aria-hidden="true" />
          <span>{t.searchClear}</span>
        </button>
      </div>
      {intent?.kind === "search" && <FilterChips chips={searchChips(t, ui, l, intent.query)} />}
      {found.length > 0 ? (
        <>
          <dl className={s.resSum}>
            <div>
              <dt>{t.kul}</dt>
              <dd className="num">{formatRupees(sum.total)}</dd>
            </div>
            <div>
              <dt>{t.cash}</dt>
              <dd className="num">{formatRupees(sum.cash)}</dd>
            </div>
            <div>
              <dt>{t.upi}</dt>
              <dd className="num">{formatRupees(sum.upi)}</dd>
            </div>
          </dl>
          <FoundList l={l} gifts={found} />
        </>
      ) : (
        <p className={cx(s.muted, s.resNone)}>{t.noneFound}</p>
      )}
    </div>
  );
}

function Register({
  c,
  editing,
  setEditing,
  search,
  closeSearch,
}: {
  c: DeskController;
  editing: string | null;
  setEditing: (id: string | null) => void;
  search: LogLine | null;
  closeSearch: () => void;
}) {
  const t = useT();
  const l = c.ledger;
  const today = giftsToday(l);
  const left = l.families.filter((f) => !today.some((g) => g.familyId === f.id)).length;
  const past = l.events.filter((e) => !e.current).length;
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    if (!confirm) return;
    const timer = setTimeout(() => setConfirm(false), 3000);
    return () => clearTimeout(timer);
  }, [confirm]);
  return (
    <section id="register" className={cx(s.card, s.register)} aria-labelledby="reg-h" tabIndex={-1}>
      <div className={s.regHead}>
        <h2 id="reg-h">{t.register}</h2>
        <span className={s.regCount}>{t.envelopes(today.length)}</span>
        <div className={s.regActions}>
          <button className={s.btnGhost} onClick={c.download} aria-label="CSV download">
            <Download size={16} aria-hidden="true" />
            <span>{t.csv}</span>
          </button>
          <button
            className={cx(s.btnGhost, confirm && s.btnDanger)}
            onClick={() => {
              if (confirm) {
                c.reset();
                setEditing(null);
                setConfirm(false);
              } else setConfirm(true);
            }}
          >
            <RotateCcw size={16} aria-hidden="true" />
            <span>{confirm ? t.resetConfirm : t.reset}</span>
          </button>
        </div>
      </div>
      <SearchBar c={c} examples={!search} />
      {search ? (
        <SearchResults c={c} line={search} onClose={closeSearch} />
      ) : today.length ? (
        <>
          <div className={s.regCols} aria-hidden="true">
            <span>{t.colName}</span>
            <span>{t.colTime}</span>
            <span>{t.colAmount}</span>
            <span>{t.colLast}</span>
            <span />
          </div>
          <Rows c={c} editing={editing} setEditing={setEditing} />
          {left > 0 && (
            <details className={s.more}>
              <summary>
                <span className={s.ix}>
                  <Users size={16} aria-hidden="true" />
                  <span>
                    {t.leftToCome} ({left})
                  </span>
                </span>
                <ChevronDown size={16} aria-hidden="true" />
              </summary>
              <FamilyList l={l} limit={12} />
            </details>
          )}
        </>
      ) : (
        <div className={s.empty}>
          <p className={s.emptyLead}>{t.emptyLead}</p>
          <p className={s.emptySub}>{t.remembered(l.families.length, past)}</p>
          <FamilyList l={l} limit={5} />
        </div>
      )}
      <Log c={c} />
    </section>
  );
}

// ---------------------------------------------------------------- weddings

function WeddingDialog({ c, dialogRef }: { c: DeskController; dialogRef: RefObject<HTMLDialogElement | null> }) {
  const t = useT();
  const l = c.ledger;
  const now = currentEvent(l);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const close = () => dialogRef.current?.close();
  const events = [...l.events].sort((a, b) => b.date.localeCompare(a.date));
  return (
    <dialog
      ref={dialogRef}
      className={s.dialog}
      aria-labelledby="wed-h"
      onClick={(e) => {
        // A tap on the dimmed backdrop closes it.
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className={s.dlgIn}>
        <div className={s.dlgHead}>
          <h2 id="wed-h">{t.weddings}</h2>
          <button className={s.iconBtn} onClick={close} aria-label={t.close}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <p className={s.dlgHint}>{t.weddingsHint}</p>
        <ul className={s.wedList}>
          {events.map((ev) => {
            const gifts = l.gifts.filter((g) => g.eventId === ev.id);
            const sum = sumGifts(gifts);
            const here = ev.id === now.id;
            return (
              <li key={ev.id}>
                <button
                  className={cx(s.wedRow, here && s.wedHere)}
                  aria-current={here || undefined}
                  onClick={() => {
                    c.openWedding(ev.id);
                    close();
                  }}
                >
                  <span className={s.wedText}>
                    <b>{ev.title}</b>
                    <small>
                      {dayMonth(ev.date)} {ev.date.slice(0, 4)}, {t.envelopes(gifts.length)}
                    </small>
                  </span>
                  <span className={cx(s.wedAmt, "num")}>{formatRupees(sum.total)}</span>
                  {here ? (
                    <span className={cx(s.chip, s.chip_ok, s.wedChip)}>
                      <Check size={14} aria-hidden="true" />
                      <span>{t.atDesk}</span>
                    </span>
                  ) : (
                    <ChevronRight size={18} className={s.wedGo} aria-hidden="true" />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
        <form
          className={s.wedForm}
          onSubmit={(e) => {
            e.preventDefault();
            if (!title.trim()) return;
            c.newWedding(title, date || new Date().toISOString().slice(0, 10));
            setTitle("");
            setDate("");
            close();
          }}
        >
          <p className={cx(s.ix, s.wedFormK)}>
            <CalendarHeart size={16} aria-hidden="true" />
            <span>{t.newWedding}</span>
          </p>
          <div className={s.editGrid}>
            <label className={s.editField}>
              <span>{t.weddingName}</span>
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t.weddingNamePh} autoComplete="off" name="wedding" />
            </label>
            <label className={s.editField}>
              <span>{t.weddingDate}</span>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} name="date" />
            </label>
          </div>
          <div className={s.editActions}>
            <span className={s.grow} />
            <button type="submit" className={cx(s.btn, s.btnInk, s.btnSm)} disabled={!title.trim()}>
              <Check size={16} aria-hidden="true" />
              <span>{t.startWedding}</span>
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}

// ---------------------------------------------------------------- page

export default function Desk() {
  const c = useDeskController();
  const ui: UiLang = c.lang === "en-IN" ? "en" : "hi";
  const asking = c.latest?.reply.tone === "ask" && Boolean(c.pending);
  const ev = currentEvent(c.ledger);
  const [editing, setEditing] = useState<string | null>(null);
  const weddingsRef = useRef<HTMLDialogElement>(null);
  const openWeddings = () => weddingsRef.current?.showModal();

  // The latest turn, when it was a search, turns the register into its results until closed.
  const [closedSearch, setClosedSearch] = useState<number | null>(null);
  const search = c.latest && c.latest.intents[0]?.kind === "search" && c.latest.reply.found && closedSearch !== c.latest.id ? c.latest : null;
  function seeList() {
    const el = document.getElementById("register");
    el?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    el?.focus({ preventScroll: true });
  }

  // The edit button on the slip opens that entry's row in the register.
  function openEditor(id: string) {
    setEditing(id);
    requestAnimationFrame(() =>
      document.getElementById(`row-${id}`)?.scrollIntoView({
        block: "center",
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      }),
    );
  }

  // The page's language follows the desk's, for screen readers and fonts.
  useEffect(() => {
    document.documentElement.lang = ui === "hi" ? "hi-IN" : "en-IN";
  }, [ui]);

  // Space to talk while the desk is on screen and nothing else has focus.
  // Not while reading the story (Space scrolls there), never with modifier keys.
  const toggleRef = useRef(c.toggleMic);
  const micRef = useRef(c.mic);
  useEffect(() => {
    toggleRef.current = c.toggleMic;
    micRef.current = c.mic;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.repeat || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
      const a = document.activeElement;
      if (a && a !== document.body && a.tagName !== "HTML") return;
      const desk = document.getElementById("desk")?.getBoundingClientRect();
      if (micRef.current === "idle" && (!desk || desk.bottom < window.innerHeight / 2)) return;
      e.preventDefault();
      toggleRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // The phone dock's height, so focus and anchor scrolling never land behind it.
  const dockRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = dockRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => document.documentElement.style.setProperty("--dock-h", `${el.offsetHeight}px`));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const live = c.latest ? `${c.latest.heard}. ${ui === "en" ? c.latest.reply.text : c.latest.reply.say}` : "";

  return (
    <LangContext.Provider value={ui}>
      <a className={s.skip} href="#voice">
        {ui === "en" ? "Skip to speaking" : "Bolne par jaayen"}
      </a>
      <header className={s.top}>
        <div className={cx(s.wrap, s.topIn)}>
          <h1 className={s.brand}>
            <span className={s.mark}>
              <LifafaMark />
            </span>
            <span className={s.brandText}>
              <span className={s.brandName}>Lifafa</span>
              <span className={s.brandHi} lang="hi">
                लिफ़ाफ़ा
              </span>
            </span>
            <span className="sr-only">, shagun register</span>
          </h1>
          <span className={s.sep} aria-hidden="true" />
          <button className={s.wedding} onClick={openWeddings} aria-label={`${ev.title}. ${ui === "en" ? "Change wedding" : "Shaadi badlein"}`}>
            <span className={s.wName}>{ev.title}</span>
            {c.mounted && <span className={s.wDate}>{dayMonth(ev.date)}</span>}
            <ChevronDown size={16} className={s.wChev} aria-hidden="true" />
          </button>
          <div className={s.controls}>
            <LangToggle c={c} />
            {c.mounted && canSpeak() && <SoundToggle c={c} />}
          </div>
        </div>
      </header>

      <main id="desk" className={cx(s.wrap, s.app)}>
        <section id="voice" className={cx(s.card, s.voice)} aria-label={ui === "en" ? "Speak an entry" : "Bolkar likhiye"} tabIndex={-1}>
          <div className={s.voiceTop}>
            <EngineStatus c={c} />
          </div>
          <div className={s.voiceMain}>
            <BigMic c={c} asking={asking} />
            <div className={s.heardCol}>
              <HeardLine c={c} />
            </div>
          </div>
          <div id="turn" className={s.turn} aria-label={ui === "en" ? "Reply" : "Jawab"} tabIndex={-1}>
            <TurnBody c={c} onEdit={openEditor} onSeeList={seeList} />
          </div>
          <TypeField c={c} />
          <DemoStepper c={c} />
        </section>

        <div className={s.side}>
          <Envelope c={c} onWeddings={openWeddings} />
          <Register
            c={c}
            editing={editing}
            setEditing={setEditing}
            search={search}
            closeSearch={() => c.latest && setClosedSearch(c.latest.id)}
          />
        </div>
      </main>

      <Story />

      <WeddingDialog c={c} dialogRef={weddingsRef} />

      <div className={s.dock} ref={dockRef}>
        <DockMic c={c} asking={asking} />
      </div>

      <p className="sr-only" aria-live="polite">
        <span key={c.latest?.id}>{live}</span>
      </p>
    </LangContext.Provider>
  );
}
