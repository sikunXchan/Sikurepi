"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import confetti from "canvas-confetti";
import { getChefBadgeUrl } from "@/lib/chefBadges";
import { getChefLevelProgress } from "@/lib/storage";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import styles from "./ChefPromotion.module.css";

// 幕が開く → 今のバッジが表彰台に現れる → 回転して新しいバッジに替わる → 拍手
const SWAP_MS = 2350;

/** シェフの階級が上がったときの昇格式。タップで結果まで飛ばせる。 */
export default function ChefPromotion({ from, to, totalCooked, onClose }: { from: number; to: number; totalCooked: number; onClose: () => void }) {
  const { t } = useLanguage();
  const [awarded, setAwarded] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const next = getChefLevelProgress(totalCooked).nextThreshold;

  useEffect(() => {
    if (awarded) return;
    const id = setTimeout(() => setAwarded(true), SWAP_MS);
    return () => clearTimeout(id);
  }, [awarded]);

  useEffect(() => {
    if (!awarded || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const colors = ["#ffd24d", "#fff3c4", "#e0a11b", "#ffffff", "#d7373f"];
    const fire = (x: number, angle: number) => confetti({ particleCount: 60, angle, spread: 62, startVelocity: 48, origin: { x, y: 0.72 }, zIndex: 10021, colors });
    navigator.vibrate?.([30, 50, 80]);
    fire(0, 62); fire(1, 118);
    const id = setTimeout(() => { fire(0.1, 70); fire(0.9, 110); }, 650);
    return () => clearTimeout(id);
  }, [awarded]);

  return createPortal(
    <div className={styles.hall} role="dialog" aria-modal="true" aria-label={`${t.kitchen.promotionTitle} ${t.chefRanks[to - 1]}`} onClick={() => setAwarded(true)}>
      <span className={`${styles.spot} ${styles.spotLeft}`} /><span className={`${styles.spot} ${styles.spotRight}`} />
      <p className={`${styles.title} ${awarded ? styles.show : ""}`}>{t.kitchen.promotionTitle}</p>

      <div className={styles.stage}>
        <span className={`${styles.rays} ${awarded ? styles.show : ""}`} />
        <div className={`${styles.badge} ${awarded ? styles.turned : styles.waiting}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img key={awarded ? to : from} src={getChefBadgeUrl(awarded ? to : from)} alt="" />
          {awarded && <span className={styles.gleam} style={{ "--badge": `url("${getChefBadgeUrl(to)}")` } as React.CSSProperties} />}
        </div>
        <svg className={styles.podium} viewBox="0 0 260 60" aria-hidden="true">
          <path d="M30 14h200l16 46H14Z" fill="#7d1426" /><rect x="22" y="4" width="216" height="14" rx="5" fill="#f0c14b" /><path d="M44 26h172l6 16H38Z" fill="#a51f36" />
        </svg>
      </div>

      <div className={`${styles.result} ${awarded ? styles.show : ""}`}>
        <h2>{t.chefRanks[to - 1]}</h2>
        <p className={styles.duty}>{t.kitchen.rankDuties[to - 1]}</p>
        <p>{t.kitchen.promotionLevel(from, to)}</p>
        <p>{next === null ? t.kitchen.promotionTop : t.kitchen.promotionNext(t.chefRanks[to], next - totalCooked)}</p>
        <button type="button" onClick={(event) => { event.stopPropagation(); onClose(); }} disabled={!awarded}>{t.kitchen.promotionButton}</button>
      </div>

      <div className={`${styles.audience} ${awarded ? styles.cheer : ""}`} aria-hidden="true">
        {["bear_wave", "bear_excited", "bear_love", "bear_hero"].map((bear) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={bear} src={`/mascot/${bear}.png`} alt="" />
        ))}
      </div>

      <span className={`${styles.curtain} ${styles.curtainLeft}`} /><span className={`${styles.curtain} ${styles.curtainRight}`} /><span className={styles.valance} />
    </div>,
    document.body,
  );
}
