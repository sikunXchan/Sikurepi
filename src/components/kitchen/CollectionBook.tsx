"use client";

import IngredientIcon from "../IngredientIcon";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import styles from "./CollectionBook.module.css";

export type Discovery = { key: string; name: string; imageUrl: string | null };

/** 使った食材が弧を描いて図鑑に飛び込み、初めての食材はページから飛び出す。 */
export default function CollectionBook({ ingredients, discoveries }: { ingredients: string[]; discoveries: Discovery[] }) {
  const { t } = useLanguage();
  const flying = ingredients.slice(0, 7);
  const landed = 0.35 + flying.length * 0.17 + 0.6;
  const shown = discoveries.slice(0, 3);
  return (
    <div className={styles.wrap}>
      <div className={styles.scene} aria-hidden="true">
        <svg className={styles.book} viewBox="0 0 240 120">
          <path d="M8 22Q64 4 120 24 176 4 232 22V112Q176 96 120 114 64 96 8 112Z" fill="#17766f" />
          <path d="M18 18Q70 2 120 22V104Q70 88 18 102Z" fill="#fffaf0" /><path d="M222 18Q170 2 120 22V104Q170 88 222 102Z" fill="#fff3dd" />
          <path d="M36 36q36-8 66 3M36 52q36-8 66 3M36 68q36-8 66 3M138 39q34-11 66-3M138 55q34-11 66-3M138 71q34-11 66-3" stroke="#e6d3b3" strokeWidth="4" strokeLinecap="round" fill="none" />
          <path d="M120 22V104" stroke="#d9c39c" strokeWidth="3" />
        </svg>
        {flying.map((name, i) => (
          <span key={`${name}-${i}`} className={styles.fly} style={{ "--i": i, "--from": `${(i % 2 ? 1 : -1) * (150 - i * 9)}px` } as React.CSSProperties}>
            <span><IngredientIcon name={name} size={54} /></span>
          </span>
        ))}
      </div>
      {shown.length > 0 && (
        <div className={styles.found} style={{ "--landed": `${landed}s` } as React.CSSProperties}>
          <strong>{t.kitchen.discovered}</strong>
          <ul>
            {shown.map((item, i) => (
              <li key={item.key} style={{ "--i": i } as React.CSSProperties}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {item.imageUrl ? <img src={item.imageUrl} alt="" width={64} height={64} /> : <IngredientIcon name={item.name} size={64} />}
                <span>{item.name}</span>
              </li>
            ))}
          </ul>
          {discoveries.length > shown.length && <p>{t.kitchen.discoveredMore(discoveries.length - shown.length)}</p>}
        </div>
      )}
    </div>
  );
}
