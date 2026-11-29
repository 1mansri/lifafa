"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Calculator,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Download,
  Keyboard,
  Mic as MicIcon,
  MicOff,
  PenLine,
  Play,
  RotateCcw,
  Square,
  Users,
  Volume2,
  VolumeX,
  Banknote,
  Smartphone,
  Gift,
} from "lucide-react";
import { currentEvent, eventOf, familyOf, giftsToday, totals } from "@/lib/ledger";
import { formatRupees } from "@/lib/numbers";
import { canSpeak } from "@/lib/speech/speak";
import type { Ledger } from "@/lib/types";
import { LifafaMark } from "./Icons";
import Story from "./Story";
import { cx, HeardLine, ModeIcon, TurnBody } from "./Turn";
import { useAudioLevel } from "./useAudioLevel";
import { DEMO, useDeskController, type DeskController } from "./useDeskController";
import { cap, dayMonth, lastTimeGift, modeLabel, timeOf, whereField, whoLabel } from "./view";
import s from "./desk.module.css";

const hasHi = (t: string) => /[ऀ-ॿ]/.test(t);

// ---------------------------------------------------------------- header controls

function LangToggle({ c }: { c: DeskController }) {
  return (
    <div className={s.seg} role="group" aria-label="Bolne ki bhasha">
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
  return (
    <button
      className={s.iconBtn}
      onClick={() => c.setMuted(!c.muted)}
      aria-pressed={!c.muted}
      aria-label="Jawab bolkar sunao"
      title={c.muted ? "Jawab bolkar sunao: band" : "Jawab bolkar sunao: chalu"}
    >
      {c.muted ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
    </button>
  );
}

function EngineStatus({ c }: { c: DeskController }) {
  if (c.wispr) {
    return (
      <div className={cx(s.seg, s.segSm)} role="group" aria-label="Speech engine">
        <button aria-pressed={c.engine === "wispr"} onClick={() => c.setEngine("wispr")} disabled={c.mic !== "idle"}>
          <span>Wispr</span>
        </button>
        <button aria-pressed={c.engine === "browser"} onClick={() => c.setEngine("browser")} disabled={c.mic !== "idle"}>
          <span>Browser</span>
        </button>
      </div>
    );
  }
  return (
    <p className={s.engine}>
      <span className={cx(s.ix, s.engineName)}>
        <span className={c.wispr === null ? s.dotHollow : s.dot} aria-hidden="true" />
        <span>{c.wispr === null ? "Speech check ho raha hai" : "Browser speech"}</span>
      </span>
      {c.wispr === false && <span className={s.engineNote}>Wispr key not set</span>}
    </p>
  );
}

// ---------------------------------------------------------------- mic

function stateOf(c: DeskController, asking: boolean): { text: string; err?: boolean } {
  if (c.error) return { text: friendlyError(c.error), err: true };
  if (c.noMic) return { text: "Is browser mein mic nahi" };
  if (c.mic === "listening") return { text: c.engine === "wispr" ? "Boliye, phir dabaiye" : "Sun raha hoon" };
  if (c.mic === "processing") return { text: "Likh raha hoon" };
  if (asking) return { text: "Jawab boliye" };
  return { text: "Dabaiye aur boliye" };
}

function friendlyError(e: string): string {
  if (/permission|refused/i.test(e)) return "Mic ki permission dijiye";
  if (/blocked|service/i.test(e)) return "Is browser ne speech rok di";
  if (/wispr/i.test(e)) return "Wispr nahi chala, browser speech par";
  if (/sunai|no-speech/i.test(e)) return "Kuch sunai nahi diya";
  if (/internet|network/i.test(e)) return "Speech ke liye internet chahiye";
  if (/not available|no microphone/i.test(e)) return "Mic nahi mila";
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
  const ringRef = useLevelRing(c);
  const listening = c.mic === "listening";
  const processing = c.mic === "processing";
  const state = stateOf(c, asking);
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
          aria-label={listening ? "Sunna band karein" : "Boliye"}
        >
          <MicGlyph c={c} size={44} />
        </button>
      </div>
      <p className={cx(s.micLabel, state.err && s.micErr)} role={state.err ? "alert" : undefined} title={state.err ? c.error : undefined}>
        {state.err && <CircleAlert size={16} aria-hidden="true" />}
        <span>{state.text}</span>
      </p>
      {c.noMic ? (
        <p className={s.micHint}>Chrome ya Edge, https ya localhost par</p>
      ) : (
        <p className={s.micHint}>
          ya <kbd>Space</kbd>
        </p>
      )}
    </div>
  );
}

function DockMic({ c, asking }: { c: DeskController; asking: boolean }) {
  const ringRef = useLevelRing(c);
  const listening = c.mic === "listening";
  const processing = c.mic === "processing";
  const state = stateOf(c, asking);
  return (
    <button
      className={cx(s.dockMic, listening && s.micOn, asking && s.micAsking, state.err && s.dockErr)}
      onClick={c.toggleMic}
      aria-disabled={c.noMic || processing || undefined}
      aria-busy={processing || undefined}
      aria-label={listening ? "Sunna band karein" : `Boliye: ${state.text}`}
    >
      <span className={s.dm}>
        {listening && <span ref={ringRef} className={s.dmRing} aria-hidden="true" />}
        {processing && <span className={s.micArc} aria-hidden="true" />}
        <MicGlyph c={c} size={24} />
      </span>
      <span className={s.dockText}>{state.text}</span>
    </button>
  );
}

// ---------------------------------------------------------------- typing and demo

function TypeField({ c }: { c: DeskController }) {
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
        <span className="sr-only">Bolne ki jagah likhiye</span>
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
        <span>Likho</span>
      </button>
    </form>
  );
}

function DemoStepper({ c }: { c: DeskController }) {
  const i = Math.min(c.demoIndex, DEMO.length - 1);
  const done = c.demoIndex >= DEMO.length;
  const step = DEMO[done ? DEMO.length - 1 : i];
  return (
    <div className={s.demo} role="group" aria-label="Demo">
      <span className={s.stepBadge}>
        <span>Demo</span>
        <span className="num">
          <b>{done ? DEMO.length : i + 1}</b>/{DEMO.length}
        </span>
      </span>
      <p className={s.demoText}>
        <span className={s.demoTitle}>{step.feature}</span>
        <span className={s.demoSay} lang={hasHi(step.say) ? "hi" : undefined}>
          “{step.say}”
        </span>
      </p>
      <div className={s.demoCtl}>
        <button className={s.sq} onClick={() => c.setDemoIndex(Math.max(0, i - 1))} disabled={i === 0 && !done} aria-label="Pichhla">
          <ChevronLeft size={18} aria-hidden="true" />
        </button>
        {done ? (
          <button className={cx(s.btn, s.btnInk, s.btnSm)} onClick={() => c.setDemoIndex(0)}>
            <RotateCcw size={16} aria-hidden="true" />
            <span>Phir se</span>
          </button>
        ) : (
          <button className={cx(s.btn, s.btnInk, s.btnSm)} onClick={() => c.runDemo(i)} aria-label={`Chalao: ${step.say}`}>
            <Play size={16} aria-hidden="true" />
            <span>Chalao</span>
          </button>
        )}
        <button
          className={s.sq}
          onClick={() => c.setDemoIndex(Math.min(DEMO.length - 1, i + 1))}
          disabled={done || i >= DEMO.length - 1}
          aria-label="Agla"
        >
          <ChevronRight size={18} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- envelope: the night's total

function Envelope({ c }: { c: DeskController }) {
  const l = c.ledger;
  const t = totals(l);
  const ev = currentEvent(l);
  const today = giftsToday(l);
  const items = today.filter((g) => g.item).map((g) => g.item as string);
  const given = new Set(today.map((g) => g.familyId));
  const left = l.families.filter((f) => !given.has(f.id)).length;
  const diff = l.countedCash !== undefined ? l.countedCash - t.cash : undefined;
  return (
    <section className={s.envelope} aria-label="Aaj ka kul">
      <svg className={s.flap} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path className={s.flapFill} d="M0 0 L50 100 L100 0 Z" />
        <path className={s.flapEdge} d="M0 0 L50 100 L100 0" />
      </svg>
      <span className={s.seal} lang="hi" aria-hidden="true">
        <span>शुभ</span>
      </span>
      <div className={s.envBody}>
        <p className={s.envK}>
          <span>Kul</span>
          <span className={s.envTo}>
            {ev.title}
            {c.mounted && `, ${dayMonth(ev.date)}`}
          </span>
        </p>
        <p className={cx(s.envTotal, "num")}>{formatRupees(t.total)}</p>
        <dl className={s.envSplit}>
          <div>
            <dt className={s.ix}>
              <Banknote size={16} aria-hidden="true" />
              <span>Cash</span>
            </dt>
            <dd className="num">{formatRupees(t.cash)}</dd>
          </div>
          <div>
            <dt className={s.ix}>
              <Smartphone size={16} aria-hidden="true" />
              <span>UPI</span>
            </dt>
            <dd className="num">{formatRupees(t.upi)}</dd>
          </div>
          <div>
            <dt className={s.ix}>
              <Gift size={16} aria-hidden="true" />
              <span>Saamaan</span>
            </dt>
            <dd className="num">
              {t.items}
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
            <span>Abhi aane baaki: {left}</span>
          </span>
        ) : (
          <>
            <span className={s.ix}>
              <Calculator size={16} aria-hidden="true" />
              <span>Cash gina: {formatRupees(l.countedCash ?? 0)}</span>
            </span>
            <span className={cx(s.envChip, diff === 0 ? s.envOk : s.envOff)}>
              {diff === 0 ? <Check size={14} aria-hidden="true" /> : <CircleAlert size={14} aria-hidden="true" />}
              <span>{diff === 0 ? "Barabar" : `${formatRupees(Math.abs(diff))} ${diff > 0 ? "zyada" : "kam"}`}</span>
            </span>
          </>
        )}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- register

function Rows({ c }: { c: DeskController }) {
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
        return (
          <li key={g.id} className={cx(s.rowItem, fresh.has(g.id) && s.fresh)}>
            <details>
              <summary className={s.row}>
                <span className={s.who}>
                  <span className={s.tile} title={modeLabel(g.mode)}>
                    <ModeIcon mode={g.mode} />
                  </span>
                  <span className={s.whoText}>
                    <b lang={hasHi(who) ? "hi" : undefined}>{who}</b>
                    <small>
                      {[where, modeLabel(g.mode)].filter(Boolean).join(", ")}
                      <span className={s.rMetaTime}>, {timeOf(g.at)}</span>
                    </small>
                  </span>
                </span>
                <span className={cx(s.rTime, "num")}>{timeOf(g.at)}</span>
                <span className={cx(s.rAmt, "num")}>
                  <span className="sr-only">Aaj: </span>
                  {g.amount ? formatRupees(g.amount) : cap(g.item)}
                  {g.amount && g.item ? <small> + {cap(g.item)}</small> : null}
                </span>
                <span className={cx(s.rLast, !prev && s.rNew, "num")}>
                  <span className="sr-only">Pichhli baar: </span>
                  {prev ? (
                    <>
                      {prev.amount ? formatRupees(prev.amount) : cap(prev.item)} ({prevEv?.date.slice(0, 4)})
                    </>
                  ) : (
                    "Pehli baar"
                  )}
                </span>
              </summary>
              <p className={s.rHeard}>
                Suna:{" "}
                {g.heard.split(" · ").map((h, k) => (
                  <q key={k} lang={hasHi(h) ? "hi" : undefined}>
                    {h}
                  </q>
                ))}
              </p>
            </details>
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

const TONE_WORD: Record<string, string> = { ok: "Ho gaya", ask: "Sawaal", info: "Jawab", warn: "Dhyan dijiye" };

function Log({ c }: { c: DeskController }) {
  if (c.log.length < 2) return null;
  return (
    <details className={s.more}>
      <summary>
        <span>Pichhli baatein ({c.log.length - 1})</span>
        <ChevronDown size={16} aria-hidden="true" />
      </summary>
      <ol className={s.log}>
        {c.log.slice(1, 6).map((x, k) => {
          // The log is newest first: the next newer turn saw the register exactly as this turn left it.
          const after = c.log[k].before;
          const written = (x.reply.giftIds ?? []).map((id) => after.gifts.find((g) => g.id === id)).filter(Boolean);
          return (
            <li key={x.id}>
              <q lang={hasHi(x.heard) ? "hi" : undefined}>{x.heard}</q>
              {written.length ? (
                written.map((g) => (
                  <span key={g!.id} className={s.logGift}>
                    <span>{whoLabel(familyOf(after, g!.familyId))}</span>
                    <span className="num">{g!.amount ? formatRupees(g!.amount) : cap(g!.item)}</span>
                  </span>
                ))
              ) : (
                <span className={s.logTone}>{TONE_WORD[x.reply.tone]}</span>
              )}
            </li>
          );
        })}
      </ol>
    </details>
  );
}

function Register({ c }: { c: DeskController }) {
  const l = c.ledger;
  const today = giftsToday(l);
  const left = l.families.filter((f) => !today.some((g) => g.familyId === f.id)).length;
  const past = l.events.filter((e) => !e.current).length;
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    if (!confirm) return;
    const t = setTimeout(() => setConfirm(false), 3000);
    return () => clearTimeout(t);
  }, [confirm]);
  return (
    <section className={cx(s.card, s.register)} aria-labelledby="reg-h">
      <div className={s.regHead}>
        <h2 id="reg-h">Aaj ka register</h2>
        <span className={s.regCount}>{today.length} lifafe</span>
        <div className={s.regActions}>
          <button className={s.btnGhost} onClick={c.download} aria-label="CSV download">
            <Download size={16} aria-hidden="true" />
            <span>CSV</span>
          </button>
          <button
            className={cx(s.btnGhost, confirm && s.btnDanger)}
            onClick={() => {
              if (confirm) {
                c.reset();
                setConfirm(false);
              } else setConfirm(true);
            }}
          >
            <RotateCcw size={16} aria-hidden="true" />
            <span>{confirm ? "Phir dabaiye" : "Demo reset"}</span>
          </button>
        </div>
      </div>
      {today.length ? (
        <>
          <div className={s.regCols} aria-hidden="true">
            <span>Naam</span>
            <span>Samay</span>
            <span>Rakam</span>
            <span>Pichhli baar</span>
          </div>
          <Rows c={c} />
          {left > 0 && (
            <details className={s.more}>
              <summary>
                <span className={s.ix}>
                  <Users size={16} aria-hidden="true" />
                  <span>Abhi aane baaki ({left})</span>
                </span>
                <ChevronDown size={16} aria-hidden="true" />
              </summary>
              <FamilyList l={l} limit={12} />
            </details>
          )}
        </>
      ) : (
        <div className={s.empty}>
          <p className={s.emptyLead}>Pehla lifafa boliye.</p>
          <p className={s.emptySub}>
            Yaad hain: {l.families.length} parivar, {past} shaadiyan
          </p>
          <FamilyList l={l} limit={5} />
        </div>
      )}
      <Log c={c} />
    </section>
  );
}

// ---------------------------------------------------------------- page

export default function Desk() {
  const c = useDeskController();
  const asking = c.latest?.reply.tone === "ask" && Boolean(c.pending);
  const ev = currentEvent(c.ledger);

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

  const live = c.latest ? `${c.latest.heard}. ${c.latest.reply.text}` : "";

  return (
    <>
      <a className={s.skip} href="#voice">
        Bolne par jaayen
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
          <p className={s.wedding}>
            <span className={s.wName}>{ev.title}</span>
            {c.mounted && <span className={s.wDate}>{dayMonth(ev.date)}</span>}
          </p>
          <div className={s.controls}>
            <LangToggle c={c} />
            {c.mounted && canSpeak() && <SoundToggle c={c} />}
          </div>
        </div>
      </header>

      <main id="desk" className={cx(s.wrap, s.app)}>
        <section id="voice" className={cx(s.card, s.voice)} aria-label="Bolkar likhiye" tabIndex={-1}>
          <div className={s.voiceTop}>
            <EngineStatus c={c} />
          </div>
          <div className={s.voiceMain}>
            <BigMic c={c} asking={asking} />
            <div className={s.heardCol}>
              <HeardLine c={c} />
            </div>
          </div>
          <div id="turn" className={s.turn} aria-label="Jawab" tabIndex={-1}>
            <TurnBody c={c} />
          </div>
          <TypeField c={c} />
          <DemoStepper c={c} />
        </section>

        <div className={s.side}>
          <Envelope c={c} />
          <Register c={c} />
        </div>
      </main>

      <Story />

      <div className={s.dock} ref={dockRef}>
        <DockMic c={c} asking={asking} />
      </div>

      <p className="sr-only" aria-live="polite">
        <span key={c.latest?.id}>{live}</span>
      </p>
    </>
  );
}
