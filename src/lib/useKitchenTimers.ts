"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// 調理モードのタイマー。手順を移動しても残り、何個でも同時に動く。
// 残り秒を1つずつ減らすのではなく終了時刻との差で出すため、アプリを裏に回して
// 戻ってきてもずれない。

export type KitchenTimer = {
  step: number;
  total: number;
  left: number;
  running: boolean;
  /** 0になって、まだ止められていない */
  ringing: boolean;
};

type Entry = { step: number; total: number; endsAt: number | null; left: number; ringing: boolean };

const RING_INTERVAL_MS = 1600;
const MAX_RINGS = 20;

function chime(context: AudioContext) {
  // キッチンタイマーの「チン」を2回。長く響く高い鐘の音を合成する。
  [0, 0.42].forEach((offset) => {
    [[1568, 0.22], [2349, 0.12], [3136, 0.06]].forEach(([frequency, volume]) => {
      const at = context.currentTime + offset;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(volume, at + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 1.1);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(at);
      oscillator.stop(at + 1.15);
    });
  });
}

export function useKitchenTimers() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const audio = useRef<AudioContext | null>(null);

  const active = entries.some((entry) => entry.endsAt !== null);
  useEffect(() => {
    if (!active) return;
    const tick = () => {
      const at = Date.now();
      setNow(at);
      setEntries((list) => list.some((entry) => entry.endsAt !== null && entry.endsAt <= at)
        ? list.map((entry) => entry.endsAt !== null && entry.endsAt <= at ? { ...entry, endsAt: null, left: 0, ringing: true } : entry)
        : list);
    };
    const id = setInterval(tick, 250);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [active]);

  const ringing = entries.some((entry) => entry.ringing);
  useEffect(() => {
    if (!ringing) return;
    let count = 0;
    const ring = () => {
      count += 1;
      if (audio.current) {
        void audio.current.resume();
        chime(audio.current);
      }
      if ("vibrate" in navigator) navigator.vibrate([200, 100, 200]);
      if (count >= MAX_RINGS) clearInterval(id);
    };
    const id = setInterval(ring, RING_INTERVAL_MS);
    ring();
    return () => clearInterval(id);
  }, [ringing]);

  useEffect(() => () => { void audio.current?.close(); }, []);

  // iPhoneは指で触れた瞬間にしか音の準備を許可しないため、開始ボタンの中で用意する
  const prepareSound = () => {
    if (audio.current) { void audio.current.resume(); return; }
    try { audio.current = new AudioContext(); } catch { /* 音が使えない環境では表示だけで知らせる */ }
  };

  const toggle = useCallback((step: number, seconds: number) => {
    prepareSound();
    const at = Date.now();
    setNow(at);
    setEntries((list) => {
      const current = list.find((entry) => entry.step === step);
      if (!current) return [...list, { step, total: seconds, endsAt: at + seconds * 1000, left: seconds, ringing: false }];
      return list.map((entry) => {
        if (entry !== current) return entry;
        if (entry.endsAt !== null) return { ...entry, endsAt: null, left: Math.max(1, Math.ceil((entry.endsAt - at) / 1000)) };
        const left = entry.left > 0 ? entry.left : entry.total;
        return { ...entry, endsAt: at + left * 1000, left, ringing: false };
      });
    });
  }, []);

  /** 時間を足す。鳴っている途中なら止めて、足した分だけ続ける。 */
  const extend = useCallback((step: number, seconds: number) => {
    const at = Date.now();
    setNow(at);
    setEntries((list) => list.map((entry) => {
      if (entry.step !== step) return entry;
      if (entry.endsAt !== null) return { ...entry, endsAt: entry.endsAt + seconds * 1000, total: entry.total + seconds };
      if (entry.ringing) return { ...entry, endsAt: at + seconds * 1000, left: seconds, total: seconds, ringing: false };
      return { ...entry, left: entry.left + seconds, total: entry.total + seconds };
    }));
  }, []);

  const remove = useCallback((step: number) => {
    setEntries((list) => list.filter((entry) => entry.step !== step));
  }, []);

  const timers: KitchenTimer[] = entries.map((entry) => ({
    step: entry.step,
    total: entry.total,
    left: entry.endsAt !== null ? Math.max(0, Math.ceil((entry.endsAt - now) / 1000)) : entry.left,
    running: entry.endsAt !== null,
    ringing: entry.ringing,
  }));

  return { timers, toggle, extend, remove };
}
