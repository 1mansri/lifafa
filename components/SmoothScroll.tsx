"use client";

// Lenis smooth scroll for the whole page, driven by GSAP's ticker so Lenis
// and ScrollTrigger share one clock (no double requestAnimationFrame, no
// drift between scroll position and scroll-linked animation).
// With prefers-reduced-motion, Lenis stops smoothing and scroll tracks input 1:1.

import { useEffect, useRef, type ReactNode } from "react";
import { ReactLenis, useLenis, type LenisRef } from "lenis/react";
import "lenis/dist/lenis.css";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

function ScrollTriggerSync() {
  useLenis(ScrollTrigger.update);
  return null;
}

export default function SmoothScroll({ children }: { children: ReactNode }) {
  const lenisRef = useRef<LenisRef>(null);

  useEffect(() => {
    const update = (time: number) => lenisRef.current?.lenis?.raf(time * 1000);
    gsap.ticker.add(update);
    gsap.ticker.lagSmoothing(0);
    return () => gsap.ticker.remove(update);
  }, []);

  return (
    <ReactLenis root ref={lenisRef} options={{ autoRaf: false, lerp: 0.1, anchors: true, respectReducedMotion: true, allowNestedScroll: true }}>
      <ScrollTriggerSync />
      {children}
    </ReactLenis>
  );
}
