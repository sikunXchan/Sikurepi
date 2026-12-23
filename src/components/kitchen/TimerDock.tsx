"use client";

import type { KitchenTimer } from "@/lib/useKitchenTimers";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import styles from "./TimerDock.module.css";

export function formatClock(totalSeconds: number) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = String(totalSeconds % 60).padStart(2, "0");
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}` : `${minutes}:${seconds}`;
}

/** 動いているタイマーを小鍋にして並べる。別の手順を見ていても消えない。 */
export default function TimerDock({ timers, onOpen, onStop }: { timers: KitchenTimer[]; onOpen: (step: number) => void; onStop: (step: number) => void }) {
  const { t } = useLanguage();
  if (timers.length === 0) return null;
  return (
    <div className={styles.dock} role="group" aria-label={t.kitchen.timers}>
      {timers.map((timer) => (
        <button
          key={timer.step}
          type="button"
          className={`${styles.pot} ${timer.running ? styles.cooking : ""} ${timer.ringing ? styles.ringing : ""}`}
          onClick={() => timer.ringing ? onStop(timer.step) : onOpen(timer.step)}
        >
          <svg viewBox="0 0 48 44" className={styles.icon} aria-hidden="true">
            <g className={styles.lid}><circle cx="24" cy="8" r="3.4" fill="#8d5d36" /><path d="M8 19Q10 10 24 10T40 19Z" fill="#f08a82" /></g>
            <rect x="1" y="22" width="8" height="5" rx="2.5" fill="#b94442" /><rect x="39" y="22" width="8" height="5" rx="2.5" fill="#b94442" />
            <path d="M7 19h34v14q0 8-8 8H15q-8 0-8-8Z" fill="#e2605c" />
            <clipPath id={`pot-${timer.step}`}><path d="M7 19h34v14q0 8-8 8H15q-8 0-8-8Z" /></clipPath>
            <rect clipPath={`url(#pot-${timer.step})`} x="7" width="34" height="22" y={19 + 22 * (timer.left / Math.max(1, timer.total))} fill="#ffc24d" />
          </svg>
          <span className={styles.copy}>
            <strong>{timer.ringing ? t.kitchen.timerDone : formatClock(timer.left)}</strong>
            <small>{timer.ringing ? t.kitchen.timerStop : t.kitchen.timerStep(timer.step + 1)}</small>
          </span>
        </button>
      ))}
    </div>
  );
}
