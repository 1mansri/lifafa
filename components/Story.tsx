"use client";

// How it works, in one screen: say a sentence, it is understood, it is written.
// Then the one thing a careful desk does: when two families match, it asks.
// Motion only where it explains: the field tags arrive one by one, once, when the
// section comes into view; the voice bars move only while it is on screen.
// Without JavaScript or with reduced motion, everything is shown in its final state.

import { useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { ArrowRight, Check, Ear, KeyRound, MessageCircleQuestion, Mic, MonitorSmartphone, Search, WifiOff } from "lucide-react";
import s from "./story.module.css";

gsap.registerPlugin(useGSAP, ScrollTrigger);

const PARSE: [string, string][] = [
  ["शर्मा जी", "Naam"],
  ["कानपुर वाले", "Jagah"],
  ["ग्यारह सौ एक", "Rakam"],
];

const BARS = [14, 26, 40, 22, 32, 46, 28, 18, 36, 24, 12, 30, 20, 10];

export default function Story() {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      // The desk above grows as entries are written: keep trigger positions true.
      const desk = document.getElementById("desk");
      let t = 0;
      const ro = new ResizeObserver(() => {
        clearTimeout(t);
        t = window.setTimeout(() => ScrollTrigger.refresh(), 150);
      });
      if (desk) ro.observe(desk);
      document.fonts?.ready.then(() => ScrollTrigger.refresh());

      // Voice bars move only while the section is on screen.
      ScrollTrigger.create({ trigger: root.current, start: "top bottom", end: "bottom top", toggleClass: { targets: root.current, className: s.live } });

      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const tl = gsap.timeline({ scrollTrigger: { trigger: `.${s.flow}`, start: "top 75%", once: true } });
        // Nothing starts hidden: the tags and values only settle into place, so a page that is
        // never scrolled (or a screenshot) still shows everything.
        tl.from(`.${s.tag}`, { scale: 0.7, duration: 0.4, ease: "back.out(2.5)", stagger: 0.18 });
        tl.from(`.${s.mini} dd`, { y: 6, duration: 0.3, ease: "power2.out", stagger: 0.08 }, "-=0.15");
        tl.from(`.${s.mini} .${s.chipOk}`, { scale: 0.85, duration: 0.3, ease: "back.out(2.5)" }, "-=0.15");
      });
      return () => {
        ro.disconnect();
        clearTimeout(t);
      };
    },
    { scope: root },
  );

  return (
    <section id="story" ref={root} className={s.how} aria-labelledby="how-h">
      <div className={s.wrap}>
        <div className={s.head}>
          <h2 id="how-h">Shaadi ki diary, ab bolkar</h2>
          <p className={s.lede}>Ek vaakya boliye. Lifafa naam, jagah aur rakam khud likh leta hai.</p>
        </div>

        <ol className={s.flow}>
          <li className={s.step}>
            <p className={s.stepHead}>
              <span className={s.n}>
                <span>1</span>
              </span>
              <span>Boliye</span>
            </p>
            <div className={`${s.card} ${s.dark}`}>
              <span className={s.voiceLine}>
                <span className={s.roundDark}>
                  <Mic size={18} aria-hidden="true" />
                </span>
                <span className={s.wave} aria-hidden="true">
                  {BARS.map((h, i) => (
                    <i key={i} style={{ height: h, animationDelay: `${(i % 7) * -0.13}s` }} />
                  ))}
                </span>
              </span>
              <p lang="hi">शर्मा जी कानपुर वाले ग्यारह सौ एक</p>
            </div>
          </li>
          <li className={s.arrow} aria-hidden="true">
            <ArrowRight size={20} />
          </li>
          <li className={s.step}>
            <p className={s.stepHead}>
              <span className={s.n}>
                <span>2</span>
              </span>
              <span>Samjha</span>
            </p>
            <div className={`${s.card} ${s.parsed}`}>
              {PARSE.map(([w, tag]) => (
                <div className={s.parse} key={tag}>
                  <span lang="hi">{w}</span>
                  <span className={s.tag}>{tag}</span>
                </div>
              ))}
            </div>
          </li>
          <li className={s.arrow} aria-hidden="true">
            <ArrowRight size={20} />
          </li>
          <li className={s.step}>
            <p className={s.stepHead}>
              <span className={s.n}>
                <span>3</span>
              </span>
              <span>Likh liya</span>
            </p>
            <div className={`${s.card} ${s.mini}`}>
              <span className={s.chipOk}>
                <Check size={16} aria-hidden="true" />
                <span>Likh liya</span>
              </span>
              <dl>
                <dt>Naam</dt>
                <dd lang="hi">शर्मा जी</dd>
                <dt>Jagah</dt>
                <dd lang="hi">कानपुर</dd>
                <dt>Rakam</dt>
                <dd className={`${s.big} num`}>₹1,101</dd>
              </dl>
              <p className={s.last}>
                <span>Pichhli baar</span>
                <b className="num">₹2,100</b>
              </p>
            </div>
          </li>
        </ol>

        <div className={s.asks}>
          <div className={s.said}>
            <span className={s.k}>Suna</span>
            <span className={s.pill} lang="hi">
              <Ear size={18} aria-hidden="true" />
              <span>शर्मा जी 2100</span>
            </span>
          </div>
          <span className={s.arrowInline} aria-hidden="true">
            <ArrowRight size={20} />
          </span>
          <div className={s.qb}>
            <span className={s.k}>Poochha</span>
            <div className={s.bubble}>
              <span className={s.roundMari}>
                <MessageCircleQuestion size={18} aria-hidden="true" />
              </span>
              <p lang="hi">दो शर्मा परिवार मिले। कौन से?</p>
            </div>
          </div>
          <span className={s.arrowInline} aria-hidden="true">
            <ArrowRight size={20} />
          </span>
          <div className={s.pick}>
            <span className={s.k}>Jawab</span>
            <div className={s.pickRow}>
              <span className={`${s.opt} ${s.optOn}`}>
                <Check size={16} aria-hidden="true" />
                <span>Kanpur wale</span>
              </span>
              <span className={s.opt}>
                <span>Lucknow wale</span>
              </span>
            </div>
          </div>
          <p className={s.asksHint}>
            <Mic size={16} aria-hidden="true" />
            <span>
              Andaza nahi lagata. Bas boliye: <b>Kanpur wale</b>
            </span>
          </p>
        </div>

        <ul className={s.facts}>
          <li>
            <span className={s.roundLine}>
              <Search size={16} aria-hidden="true" />
            </span>
            <span>
              Saal bhar baad bhi poochiye: <b>&ldquo;Kanpur wale kaun aaye?&rdquo;</b>
            </span>
          </li>
          <li>
            <span className={s.roundLine}>
              <KeyRound size={16} aria-hidden="true" />
            </span>
            <span>Koi key nahi</span>
          </li>
          <li>
            <span className={s.roundLine}>
              <WifiOff size={16} aria-hidden="true" />
            </span>
            <span>Parser offline chalta hai</span>
          </li>
          <li>
            <span className={s.roundLine}>
              <MonitorSmartphone size={16} aria-hidden="true" />
            </span>
            <span>Register isi browser mein</span>
          </li>
        </ul>
      </div>
    </section>
  );
}
