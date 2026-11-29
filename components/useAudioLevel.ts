"use client";

// Live microphone level, 0..1, for the listening visual. It calls `onFrame`
// every animation frame with the overall level and a few band levels, so the
// view can set transforms directly on elements — no React re-render per frame.

import { useEffect, useRef } from "react";

export function useAudioLevel(stream: MediaStream | null, onFrame: (level: number, bands: number[]) => void, bandCount = 5) {
  const cb = useRef(onFrame);
  useEffect(() => {
    cb.current = onFrame;
  }, [onFrame]);

  useEffect(() => {
    if (!stream) {
      cb.current(0, new Array(bandCount).fill(0));
      return;
    }
    let raf = 0;
    let ctx: AudioContext | null = null;
    try {
      ctx = new AudioContext();
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.7;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      // Speech lives roughly in the lower third of the spectrum at this FFT size.
      const usable = Math.floor(data.length / 3);
      const tick = () => {
        analyser.getByteFrequencyData(data);
        let sum = 0;
        const bands: number[] = [];
        const per = Math.max(1, Math.floor(usable / bandCount));
        for (let b = 0; b < bandCount; b++) {
          let s = 0;
          for (let i = b * per; i < (b + 1) * per; i++) s += data[i];
          const v = s / per / 255;
          bands.push(v);
          sum += v;
        }
        cb.current(Math.min(1, (sum / bandCount) * 1.6), bands.map((v) => Math.min(1, v * 1.6)));
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    } catch {
      // No Web Audio: the listening state simply shows without a live level.
    }
    return () => {
      cancelAnimationFrame(raf);
      ctx?.close().catch(() => {});
    };
  }, [stream, bandCount]);
}
