"use client";

// Everything the desk screen does, without how it looks: speech in (browser
// or Sarvam), the conversation, the register in localStorage, spoken replies.
// The view components only read this state and call these actions, so the
// look can change freely without touching the voice loop.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { deleteEntry, editEntry, handle, searchFor, type DeskState, type EntryEdit, type Pending, type Reply, type Turn } from "@/lib/desk";
import { familyOf, eventOf, startWedding, switchWedding } from "@/lib/ledger";
import { seedLedger } from "@/lib/seed";
import { browserSpeechAvailable, listenOnce } from "@/lib/speech/browser";
import { startRecording, type Recorder } from "@/lib/speech/record";
import { primeAudio, speak, stopSpeaking } from "@/lib/speech/speak";
import type { Intent, Ledger } from "@/lib/types";

const STORAGE_KEY = "lifafa.ledger.v1";
const LANG_KEY = "lifafa.lang";

export type Engine = "sarvam" | "browser";
/** What the next spoken sentence is for: the desk (write, ask, correct) or the register's search box. */
export type MicTarget = "desk" | "search";
export type Lang = "hi-IN" | "en-IN";
export type MicState = "idle" | "listening" | "processing";
export type Source = "voice" | "typed" | "demo" | "edit" | "search";
export type LogLine = {
  heard: string;
  reply: Reply;
  intents: Intent[];
  id: number;
  /** The register just before this turn, to show what a correction or undo changed. */
  before: Ledger;
  /** The question that was open when this was said, if any. */
  pendingBefore?: Pending;
  source: Source;
};

/** The demo script: one sentence per feature, in an order that tells the story. */
export const DEMO: { feature: string; featureEn: string; say: string }[] = [
  { feature: "Nayi entry", featureEn: "New entry", say: "Sharma ji Kanpur wale gyarah sau ek" },
  { feature: "Do Sharma", featureEn: "Two Sharmas", say: "शर्मा जी 2100" },
  { feature: "Jawab", featureEn: "The answer", say: "Lucknow wale" },
  { feature: "Pichhla hisaab", featureEn: "Look up", say: "Bade mama ne kya diya tha?" },
  { feature: "Khoj", featureEn: "Search", say: "Kanpur wale kaun aaye?" },
  { feature: "Rakam se khoj", featureEn: "Search by amount", say: "5000 se zyada kisne diya?" },
  { feature: "UPI", featureEn: "UPI", say: "Verma ji 2100 online" },
  { feature: "Saamaan", featureEn: "An item", say: "Gupta ji ne ek saree di" },
  { feature: "Do ek saath", featureEn: "Two at once", say: "Tiwari ji Jhansi wale 501, Das ji 1100" },
  { feature: "Sudhaar", featureEn: "Correction", say: "nahi, 2100" },
  { feature: "Hatao", featureEn: "Remove", say: "pichli entry hatao" },
  { feature: "Kul", featureEn: "Total", say: "kul kitna hua" },
  { feature: "Cash ginti", featureEn: "Cash count", say: "cash gina 5000" },
];

function loadLedger(): Ledger | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const l = JSON.parse(raw) as Ledger;
    return l.version === 1 && Array.isArray(l.gifts) ? l : null;
  } catch {
    return null;
  }
}

function saveLedger(l: Ledger) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(l));
  } catch {
    // Private window or storage blocked: the register still works for this session.
  }
}

export function ledgerCsv(l: Ledger): string {
  const rows = [["date", "event", "family", "relation", "place", "amount", "mode", "item", "heard"]];
  for (const g of [...l.gifts].sort((a, b) => a.at - b.at)) {
    const f = familyOf(l, g.familyId);
    const e = eventOf(l, g.eventId);
    rows.push([e?.date ?? "", e?.title ?? "", f?.display ?? "", f?.relation ?? "", f?.place ?? f?.group ?? "", String(g.amount), g.mode, g.item ?? "", g.heard]);
  }
  return rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\n");
}

export function useDeskController() {
  const [desk, setDesk] = useState<DeskState>(() => ({ ledger: seedLedger() }));
  const [mounted, setMounted] = useState(false);
  const [lang, setLang] = useState<Lang>("hi-IN");
  /** Whether the server has a Sarvam key; null until it has answered. */
  const [sarvam, setSarvam] = useState<boolean | null>(null);
  const [engine, setEngine] = useState<Engine>("browser");
  const [mic, setMic] = useState<MicState>("idle");
  const [target, setTarget] = useState<MicTarget>("desk");
  const [interim, setInterim] = useState("");
  const [log, setLog] = useState<LogLine[]>([]);
  const [error, setError] = useState("");
  const [muted, setMuted] = useState(false);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const stopRef = useRef<(() => void) | null>(null);
  const recRef = useRef<Recorder | null>(null);
  const levelRef = useRef<MediaStream | null>(null);
  const sessionRef = useRef(0);
  const busyRef = useRef(false);
  const deskRef = useRef(desk);
  const mutedRef = useRef(muted);
  const langRef = useRef(lang);
  const targetRef = useRef<MicTarget>("desk");
  const sarvamRef = useRef(false);

  /** Stop the extra stream opened only for the level meter. */
  const stopLevel = useCallback(() => {
    levelRef.current?.getTracks().forEach((t) => t.stop());
    levelRef.current = null;
    setStream(null);
  }, []);

  // Leaving the page stops every open microphone and any speech.
  useEffect(
    () => () => {
      stopRef.current?.();
      recRef.current?.stream.getTracks().forEach((t) => t.stop());
      levelRef.current?.getTracks().forEach((t) => t.stop());
      stopSpeaking();
    },
    [],
  );

  useEffect(() => {
    deskRef.current = desk;
  }, [desk]);
  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);
  useEffect(() => {
    langRef.current = lang;
  }, [lang]);

  /** Speak a reply in the desk's language: Hindi says `say`, English says `text`. Sarvam's voice when its key is set. */
  const voice = useCallback((r: Reply) => {
    if (langRef.current === "en-IN") speak(r.text, "en", sarvamRef.current);
    else speak(r.say, "hi", sarvamRef.current);
  }, []);

  /** Switch the desk's language (labels, replies, voice, and what the recogniser listens for). */
  const chooseLang = useCallback((l: Lang) => {
    setLang(l);
    langRef.current = l;
    try {
      localStorage.setItem(LANG_KEY, l);
    } catch {}
  }, []);

  useEffect(() => {
    const stored = loadLedger();
    if (stored) {
      deskRef.current = { ledger: stored };
      // Saved register is read after mount so server and client render the same first frame.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDesk({ ledger: stored });
    }
    try {
      const savedLang = localStorage.getItem(LANG_KEY);
      if (savedLang === "hi-IN" || savedLang === "en-IN") {
        langRef.current = savedLang;
        // Read after mount, like the register, so server and client render the same first frame.
        setLang(savedLang);
      }
    } catch {}
    setMounted(true);
    fetch("/api/transcribe")
      .then((r) => r.json())
      .then((d: { sarvam?: boolean }) => {
        setSarvam(Boolean(d.sarvam));
        sarvamRef.current = Boolean(d.sarvam);
        if (d.sarvam) setEngine("sarvam");
      })
      .catch(() => setSarvam(false));
  }, []);

  useEffect(() => {
    if (mounted) saveLedger(desk.ledger);
  }, [desk.ledger, mounted]);

  /** Apply one turn to the register, log it, and answer it. */
  const apply = useCallback(
    (turn: Turn, heard: string, source: Source) => {
      const before = deskRef.current.ledger;
      const pendingBefore = deskRef.current.pending;
      deskRef.current = turn.state;
      setDesk(turn.state);
      setLog((old) =>
        [{ heard, reply: turn.reply, intents: turn.intents, id: Date.now() + Math.random(), before, pendingBefore, source }, ...old].slice(0, 8),
      );
      setError("");
      // A change made by hand is shown, not spoken: the person is already looking at it.
      if (!mutedRef.current && source !== "edit") voice(turn.reply);
    },
    [voice],
  );

  /** Run one utterance (spoken, typed, or a sample) through the desk. */
  const run = useCallback(
    (text: string, source: Source = "typed") => {
      const heard = text.trim();
      if (!heard) return;
      if (source !== "voice") primeAudio();
      setInterim(heard);
      apply(handle(deskRef.current, heard), heard, source);
    },
    [apply],
  );

  /** Search the register (from its search box, by typing or by voice). */
  const runSearch = useCallback(
    (text: string, source: Source = "search") => {
      const heard = text.trim();
      if (!heard) return;
      if (source !== "voice") primeAudio();
      setInterim(heard);
      apply(searchFor(deskRef.current, heard), heard, source);
    },
    [apply],
  );

  /** A finished spoken sentence goes to whatever the mic was opened for. */
  const deliver = useCallback(
    (text: string) => (targetRef.current === "search" ? runSearch(text, "voice") : run(text, "voice")),
    [run, runSearch],
  );

  /** Start a new wedding at the desk, or reopen one from the register. */
  const newWedding = useCallback((title: string, date: string) => {
    const next = { ledger: startWedding(deskRef.current.ledger, title, date) };
    deskRef.current = next;
    setDesk(next);
    setLog([]);
    setInterim("");
  }, []);
  const openWedding = useCallback((id: string) => {
    const next = { ledger: switchWedding(deskRef.current.ledger, id) };
    deskRef.current = next;
    setDesk(next);
    setLog([]);
    setInterim("");
  }, []);

  /** Change any entry by hand (who, how much, how). */
  const edit = useCallback(
    (id: string, e: EntryEdit) => apply(editEntry(deskRef.current, id, e), [e.name, e.place].filter(Boolean).join(", "), "edit"),
    [apply],
  );

  /** Remove any entry by hand. */
  const remove = useCallback(
    (id: string) => {
      const g = deskRef.current.ledger.gifts.find((x) => x.id === id);
      const f = g ? familyOf(deskRef.current.ledger, g.familyId) : undefined;
      apply(deleteEntry(deskRef.current, id), f?.display ?? "", "edit");
    },
    [apply],
  );

  const dictionary = useMemo(() => {
    const words = new Set<string>();
    for (const f of desk.ledger.families) for (const w of [f.name, f.place, f.group]) if (w) words.add(w);
    return [...words];
  }, [desk.ledger.families]);

  const toggle = useCallback(async (want: MicTarget) => {
    if (busyRef.current) return;
    setError("");
    stopSpeaking();
    // This tap is what lets a phone play the spoken reply that comes back later.
    primeAudio();

    if (mic === "listening") {
      // Stop whichever session is running, whatever engine is selected now.
      if (stopRef.current) {
        stopRef.current();
        return;
      }
      const rec = recRef.current;
      recRef.current = null;
      setStream(null);
      if (!rec) {
        setMic("idle");
        return;
      }
      busyRef.current = true;
      setMic("processing");
      try {
        const text = await rec.stop();
        if (text) deliver(text);
        else setError("Kuch sunai nahi diya");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Sarvam failed");
        setEngine("browser");
      } finally {
        busyRef.current = false;
        setMic("idle");
      }
      return;
    }
    if (mic === "processing") return;

    // Browsers allow the microphone only on https or localhost: say so plainly.
    if (!window.isSecureContext) {
      setError("insecure");
      return;
    }

    targetRef.current = want;
    setTarget(want);

    if (engine !== "browser") {
      busyRef.current = true;
      try {
        const rec = await startRecording(dictionary, lang);
        recRef.current = rec;
        setStream(rec.stream);
        setInterim("");
        setMic("listening");
      } catch {
        setError("Mic not available");
      } finally {
        busyRef.current = false;
      }
      return;
    }

    if (!browserSpeechAvailable()) {
      setError("This browser has no speech recognition. Use Chrome or Edge, or type below.");
      return;
    }
    const session = ++sessionRef.current;
    setInterim("");
    setMic("listening");
    // A level meter for the browser path: a separate, read-only mic stream,
    // dropped at once if the listening session has already ended. Not on phones:
    // there the recogniser needs the microphone to itself.
    if (!matchMedia("(pointer: coarse)").matches) {
      navigator.mediaDevices
        ?.getUserMedia({ audio: true })
        .then((st) => {
          if (session !== sessionRef.current) {
            st.getTracks().forEach((t) => t.stop());
            return;
          }
          levelRef.current = st;
          setStream(st);
        })
        .catch(() => {});
    }
    const stop = listenOnce(lang, {
      onInterim: setInterim,
      onFinal: deliver,
      onError: setError,
      onEnd: () => {
        sessionRef.current++;
        stopRef.current = null;
        setMic("idle");
        stopLevel();
      },
    });
    if (session === sessionRef.current) stopRef.current = stop;
  }, [mic, engine, dictionary, lang, deliver, stopLevel]);

  const toggleMic = useCallback(() => toggle("desk"), [toggle]);
  const toggleSearchMic = useCallback(() => toggle("search"), [toggle]);

  const [demoIndex, setDemoIndex] = useState(0);
  const runDemo = useCallback(
    (i: number) => {
      const step = DEMO[i];
      if (!step) return;
      run(step.say, "demo");
      setDemoIndex(i + 1 >= DEMO.length ? DEMO.length : i + 1);
    },
    [run],
  );

  const reset = useCallback(() => {
    const fresh = { ledger: seedLedger() };
    deskRef.current = fresh;
    setDesk(fresh);
    setLog([]);
    setInterim("");
    setError("");
    setDemoIndex(0);
  }, []);

  const download = useCallback(() => {
    const blob = new Blob(["﻿" + ledgerCsv(deskRef.current.ledger)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "shagun-register.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }, []);

  const insecure = mounted && !window.isSecureContext;
  const noMic = mounted && (insecure || (engine === "browser" && !browserSpeechAvailable()));

  return {
    desk,
    ledger: desk.ledger,
    pending: desk.pending,
    mounted,
    lang,
    setLang: chooseLang,
    sarvam,
    engine,
    setEngine,
    mic,
    target,
    interim,
    log,
    latest: log[0],
    error,
    muted,
    setMuted,
    stream,
    noMic,
    insecure,
    run,
    runSearch,
    newWedding,
    openWedding,
    edit,
    remove,
    runDemo,
    demoIndex,
    setDemoIndex,
    toggleMic,
    toggleSearchMic,
    reset,
    download,
    replay: voice,
  };
}

export type DeskController = ReturnType<typeof useDeskController>;
