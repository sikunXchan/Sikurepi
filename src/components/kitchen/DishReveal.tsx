"use client";

import { useEffect } from "react";
import confetti from "canvas-confetti";
import RecipeThumbnail from "../RecipeThumbnail";
import styles from "./DishReveal.module.css";

const LIFT_MS = 950;

/** 完成の瞬間。銀のふたが揺れて持ち上がり、湯気と一緒に料理が現れる。 */
export default function DishReveal({ title, genre }: { title: string; genre?: string | null }) {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setTimeout(() => {
      confetti({ particleCount: 110, spread: 95, startVelocity: 38, origin: { y: 0.42 }, zIndex: 10001, colors: ["#ff6f91", "#20b2aa", "#fbbf24", "#ffffff"] });
      navigator.vibrate?.(30);
    }, LIFT_MS);
    return () => clearTimeout(id);
  }, []);

  return (
    <div className={styles.reveal} aria-hidden="true">
      <span className={styles.shine} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className={`${styles.bear} ${styles.left}`} src="/mascot/bear_excited.png" alt="" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className={`${styles.bear} ${styles.right}`} src="/mascot/bear_love.png" alt="" />
      <svg className={styles.plate} viewBox="0 0 240 40"><ellipse cx="120" cy="22" rx="118" ry="16" fill="#b9c3cc" /><ellipse cx="120" cy="17" rx="118" ry="16" fill="#eef2f5" /><ellipse cx="120" cy="17" rx="92" ry="11" fill="#dbe2e8" /></svg>
      <span className={styles.dish}><RecipeThumbnail genre={genre} fallbackIngredientName={title} size={150} /></span>
      <i className={styles.steam} /><i className={styles.steam} /><i className={styles.steam} />
      <svg className={styles.cloche} viewBox="0 0 220 150">
        <circle cx="110" cy="14" r="11" fill="#dfe6ec" stroke="#9aa7b3" strokeWidth="3" />
        <path d="M8 140C8 66 54 26 110 26s102 40 102 114Z" fill="#d6dee5" stroke="#9aa7b3" strokeWidth="3" />
        <path d="M34 128C36 82 60 54 92 44 66 66 56 92 54 128Z" fill="#fff" />
        <path d="M178 128c0-24-6-44-18-60 24 16 34 38 34 60Z" fill="#b3bfca" />
        <rect x="0" y="136" width="220" height="12" rx="6" fill="#eef2f5" stroke="#9aa7b3" strokeWidth="3" />
      </svg>
    </div>
  );
}
