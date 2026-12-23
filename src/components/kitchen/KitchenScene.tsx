"use client";

import IngredientIcon from "../IngredientIcon";
import type { CookingAction, StepScene } from "@/lib/cookingScene";
import styles from "./KitchenScene.module.css";

const BEARS: Record<CookingAction, string> = {
  chopping: "/animations/bear-chopping.webp",
  frying: "/animations/bear-pan-toss.webp",
  simmering: "/animations/bear-tasting.webp",
  baking: "/mascot/bear_love.png",
  mixing: "/animations/bear-mixing-v2.webp",
  kneading: "/animations/bear-kneading.webp",
  tasting: "/animations/bear-tasting.webp",
  plating: "/animations/bear-plating.webp",
  resting: "/mascot/bear_sleeping.png",
};

function Flames({ level }: { level: 1 | 2 | 3 }) {
  return (
    <g className={styles.flames} data-level={level}>
      {[-44, -22, 0, 22, 44].map((x, i) => (
        <g key={x} transform={`translate(${80 + x} 152)`}>
          <g className={styles.flame} style={{ animationDelay: `${-i * 0.17}s` }}>
            <path d="M0-34C3-22 12-17 12-7 12 0 6 4 0 4S-12 0-12-7C-12-17-3-22 0-34Z" fill={level === 1 ? "#4aa3ff" : "#ff8a2b"} />
            <path d="M0-18C2-12 6-9 6-4 6 0 3 2 0 2S-6 0-6-4C-6-9-2-12 0-18Z" fill={level === 1 ? "#d5ecff" : "#ffe27a"} />
          </g>
        </g>
      ))}
    </g>
  );
}

/** 手順に合わせて動く台所。くまの作業・火の強さ・鍋の中身が文章と揃う。 */
export default function KitchenScene({ scene, ingredients }: { scene: StepScene; ingredients: string[] }) {
  const { action, heat, vessel } = scene;
  const shown = ingredients.slice(0, 4);
  return (
    <div className={styles.scene} data-action={action} aria-hidden="true">
      <span className={styles.wall} />
      <span className={styles.window} />
      <span className={styles.counter} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className={`${styles.bear} ${vessel ? styles.beside : ""}`} src={BEARS[action]} alt="" draggable={false} />

      {vessel && heat > 0 && (
        <div className={styles.stove}>
          <span className={styles.steam} /><span className={styles.steam} /><span className={styles.steam} />
          <svg viewBox="0 0 160 176" className={styles.cooker}>
            <rect x="6" y="156" width="148" height="18" rx="6" fill="#5b5f66" />
            <rect x="22" y="150" width="116" height="7" rx="3" fill="#3c4046" />
            <Flames level={heat as 1 | 2 | 3} />
            {vessel === "pan" && (
              <g className={styles.shake}>
                <path d="M136 104h30" stroke="#8a5a3a" strokeWidth="9" strokeLinecap="round" />
                <path d="M14 96h124l-10 24q-3 6-10 6H34q-7 0-10-6Z" fill="#3f4550" />
                <ellipse cx="76" cy="96" rx="62" ry="9" fill="#565d69" />
                <ellipse cx="76" cy="97" rx="53" ry="6" fill="#f0c56b" />
                {[40, 62, 88, 108].map((x, i) => <circle key={x} className={styles.spark} cx={x} cy="92" r="2.4" fill="#ffd877" style={{ animationDelay: `${-i * 0.31}s` }} />)}
              </g>
            )}
            {vessel === "pot" && (
              <g>
                <rect x="4" y="82" width="18" height="9" rx="4" fill="#c24a4a" /><rect x="138" y="82" width="18" height="9" rx="4" fill="#c24a4a" />
                <path d="M18 70h124v42q0 16-16 16H34q-16 0-16-16Z" fill="#e2605c" />
                <path d="M28 78h10v36h-10Z" fill="#f08a82" />
                <ellipse cx="80" cy="70" rx="62" ry="10" fill="#b94442" />
                <ellipse cx="80" cy="71" rx="54" ry="7" fill="#f6dfae" />
                {[46, 66, 84, 104, 118].map((x, i) => <circle key={x} className={styles.bubble} cx={x} cy="70" r={3 + (i % 3)} fill="#fff6dc" style={{ animationDelay: `${-i * 0.43}s` }} />)}
              </g>
            )}
          </svg>
          {shown.map((name, i) => (
            <span key={name} className={styles.dropIn} data-vessel={vessel} style={{ left: `${18 + i * 17}%`, "--i": i } as React.CSSProperties}>
              <span><IngredientIcon name={name} size={34} /></span>
            </span>
          ))}
        </div>
      )}

      {!vessel && shown.length > 0 && (
        <div className={styles.board}>
          {shown.map((name, i) => (
            <span key={name} className={styles.hop} style={{ "--i": i } as React.CSSProperties}><IngredientIcon name={name} size={42} /></span>
          ))}
        </div>
      )}
    </div>
  );
}
