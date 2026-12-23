"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useScreenWakeLock } from "@/lib/useScreenWakeLock";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  ChevronLeft,
  ChevronRight,
  Flame,
  Check,
  Play,
  Pause,
  RefreshCw,
  Loader2,
  ClipboardList,
} from "lucide-react";
import CookedModal from "./CookedModal";
import IngredientIcon from "./IngredientIcon";
import UiIcon from "./UiIcon";
import DishReveal from "./kitchen/DishReveal";
import KitchenScene from "./kitchen/KitchenScene";
import TimerDock, { formatClock } from "./kitchen/TimerDock";
import { findStepIngredients, readStepScene } from "@/lib/cookingScene";
import { useKitchenTimers } from "@/lib/useKitchenTimers";
import styles from "./CookingSession.module.css";
import CookingHelp from "./CookingHelp";
import { cookingHelpCopy } from "@/lib/i18n/cookingHelp";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import type { CookedRecord, NutritionData } from "@/lib/storage";
import type { RecipeConsiderations } from "@/lib/recipeConsiderations";

type IngredientItem = {
  name: string;
  amount: string;
};

type CompletionRecipe = {
  title: string;
  time?: string;
  ingredients: IngredientItem[];
  steps?: string[];
  tips?: string;
  genre?: string | null;
  dish_badge?: string | null;
  considerations?: RecipeConsiderations;
  nutrition?: NutritionData | null;
  source?: NonNullable<CookedRecord['source']>;
  sourceRecipeId?: string;
  servings?: number;
};

type Props = {
  title: string;
  steps: string[];
  ingredients?: IngredientItem[];
  completionRecipe?: CompletionRecipe;
  source?: NonNullable<CookedRecord['source']>;
  sourceRecipeId?: string | number;
  autoGenerateImages?: boolean;
  onClose: () => void;
};

type StepMeta = {
  seconds: number | null;
  heat: string | null;
};

function parseStepMeta(step: string): StepMeta {
  let seconds: number | null = null;
  const timePattern = /(\d+(?:\.\d+)?)(?:\s*[-–〜~]\s*\d+(?:\.\d+)?)?\s*(時間|分|秒|hours?|hrs?|hr|minutes?|mins?|min|seconds?|secs?|sec)/gi;
  const matches = Array.from(step.matchAll(timePattern));
  if (matches.length > 0) {
    seconds = matches.reduce((total, match) => {
      const value = Number(match[1]);
      const unit = match[2].toLowerCase();
      if (unit === "時間" || unit.startsWith("hour") || unit === "hr" || unit === "hrs") {
        return total + value * 3600;
      }
      if (unit === "分" || unit.startsWith("min")) {
        return total + value * 60;
      }
      return total + value;
    }, 0);
    seconds = Math.round(seconds);
  }
  const heatMatch = step.match(/強火|中火|弱火|予熱|沸騰|余熱|medium[-\s]?high heat|high heat|medium heat|low heat|preheat(?:ed)?|boil(?:ing)?|simmer(?:ing)?/i);
  return { seconds, heat: heatMatch ? heatMatch[0] : null };
}

export default function CookingSession({
  title,
  steps,
  ingredients,
  completionRecipe,
  source,
  sourceRecipeId,
  autoGenerateImages = false,
  onClose,
}: Props) {
  const { t, language } = useLanguage();
  const [showHelp, setShowHelp] = useState(false);
  const [index, setIndex] = useState(0);
  const [finished, setFinished] = useState(false);
  const [direction, setDirection] = useState(1);
  const kitchenTimers = useKitchenTimers();
  const [stepImages, setStepImages] = useState<Record<number, string>>({});
  const [imageLoading, setImageLoading] = useState<Record<number, boolean>>({});
  const [imageErrors, setImageErrors] = useState<Record<number, string>>({});
  const [showIngredients, setShowIngredients] = useState(false);
  const [showCookedModal, setShowCookedModal] = useState(false);

  const nodeRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const ingredientNames = useMemo(() => ingredients?.map((i) => i.name), [ingredients]);

  const metas = useMemo(() => steps.map(parseStepMeta), [steps]);
  const total = steps.length;
  const progressPct = total > 1 ? (index / (total - 1)) * 100 : 0;

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  useScreenWakeLock(!showCookedModal);

  useEffect(() => {
    nodeRefs.current[index]?.scrollIntoView({
      behavior: "smooth",
      inline: "center",
      block: "nearest",
    });
  }, [index]);

  const scenes = useMemo(() => steps.map(readStepScene), [steps]);
  const stepIngredients = useMemo(() => findStepIngredients(steps[index] || "", ingredients || []), [steps, index, ingredients]);
  const stepTimer = kitchenTimers.timers.find((timer) => timer.step === index);

  const goNext = useCallback(() => {
    setDirection(1);
    setIndex((prev) => {
      if (prev >= total - 1) {
        setFinished(true);
        return prev;
      }
      return prev + 1;
    });
  }, [total]);

  const goPrev = useCallback(() => {
    setDirection(-1);
    setIndex((prev) => Math.max(0, prev - 1));
  }, []);

  const goTo = useCallback(
    (i: number) => {
      setFinished(false);
      setDirection(1);
      setIndex(i);
    },
    []
  );

  const generateStepImage = useCallback(
    async (i: number) => {
      setImageLoading((prev) => ({ ...prev, [i]: true }));
      setImageErrors((prev) => {
        const next = { ...prev };
        delete next[i];
        return next;
      });
      try {
        const res = await fetch("/api/recipes/step-image", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title, step: steps[i], ingredients: ingredientNames }),
        });
        const data = await res.json();
        if (!res.ok || !data.image) throw new Error(data.error || t.cookingSession.imageError);
        setStepImages((prev) => ({ ...prev, [i]: data.image }));
      } catch (err) {
        const message = err instanceof Error ? err.message : t.cookingSession.imageError;
        setImageErrors((prev) => ({ ...prev, [i]: message }));
      } finally {
        setImageLoading((prev) => ({ ...prev, [i]: false }));
      }
    },
    [title, steps, ingredientNames, t.cookingSession.imageError]
  );

  // α mode: generate every step's image up front, one at a time
  useEffect(() => {
    if (!autoGenerateImages) return;
    let cancelled = false;
    (async () => {
      for (let i = 0; i < steps.length; i++) {
        if (cancelled) return;
        await generateStepImage(i);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoGenerateImages]);

  const generatedImageCount = useMemo(
    () => steps.filter((_, i) => stepImages[i]).length,
    [steps, stepImages]
  );

  // Keyboard support (desktop testing / accessibility)
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (showHelp || showIngredients || showCookedModal) return;
      if (e.key === "ArrowRight") goNext();
      if (e.key === "ArrowLeft") goPrev();
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [goNext, goPrev, onClose, showHelp, showIngredients, showCookedModal]);

  const handleTapZone = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest(`.${styles.noTap}`)) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    if (clickX < rect.width * 0.35) {
      goPrev();
    } else {
      goNext();
    }
  };

  const currentMeta = metas[index];

  return (
    // タイマーの列が増えたぶん台所を縮め、操作ボタンが隠れないようにする
    <div className={styles.overlay} style={kitchenTimers.timers.length > 0 ? { "--scene-zoom": 0.74 } as React.CSSProperties : undefined}>
      <div className={styles.header}>
        <div className={styles.headerText}>
          <div className={styles.headerTitle}>{title}</div>
          {autoGenerateImages && (
            <div className={styles.headerSubtitle}>
              {t.cookingSession.imagePreparing(generatedImageCount, total)}
            </div>
          )}
        </div>
        {ingredients && ingredients.length > 0 && (
          <button className={styles.ingredientsBtn} onClick={() => setShowIngredients(true)}>
            <ClipboardList size={16} />
            {t.cookingSession.ingredients}
          </button>
        )}
        <button className={styles.closeBtn} onClick={onClose} aria-label={t.cookingSession.close}>
          <X size={22} />
        </button>
      </div>

      {!finished && <button type="button" className={styles.helpButton} onClick={() => setShowHelp(true)}>
        {cookingHelpCopy[language].open}
      </button>}
      {showHelp && <CookingHelp title={title} step={steps[index] || ''} index={index} ingredients={ingredients || []} onClose={() => setShowHelp(false)} />}

      <AnimatePresence>
        {showIngredients && (
          <motion.div
            className={styles.ingredientsBackdrop}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowIngredients(false)}
          >
            <motion.div
              className={styles.ingredientsSheet}
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 300, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className={styles.ingredientsSheetHeader}>
                <span>{t.cookingSession.ingredients}</span>
                <button
                  className={styles.closeBtn}
                  onClick={() => setShowIngredients(false)}
                  aria-label={t.cookingSession.close}
                >
                  <X size={20} />
                </button>
              </div>
              <ul className={styles.ingredientsSheetList}>
                {ingredients?.map((item, i) => (
                  <li key={i}>
                    <span className={styles.ingredientsSheetNameGroup}>
                      <IngredientIcon name={item.name} size={26} />
                      <span className={styles.ingredientsSheetName}>{item.name}</span>
                    </span>
                    <span className={styles.ingredientsSheetAmount}>{item.amount}</span>
                  </li>
                ))}
              </ul>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className={styles.timelineWrap}>
        <div className={styles.timelineTrack}>
          <div className={styles.timelineLineBg} />
          <motion.div
            className={styles.timelineLineFill}
            animate={{ width: `${progressPct}%` }}
            transition={{ type: "spring", stiffness: 120, damping: 20 }}
          />
          {steps.map((_, i) => (
            <button
              key={i}
              ref={(el) => {
                nodeRefs.current[i] = el;
              }}
              className={`${styles.node} ${i === index ? styles.nodeActive : ""} ${
                i < index || finished ? styles.nodeDone : ""
              }`}
              onClick={() => goTo(i)}
            >
              {i < index || (finished && i <= index) ? <Check size={14} /> : i + 1}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.stage}>
        {finished ? (
            <div key="finished" className={styles.finishedCard}>
              <DishReveal title={title} genre={completionRecipe?.genre} />
              <h2>{t.cookingSession.completeTitle}</h2>
              <p>{t.cookingSession.completeMessage}</p>
              <button
                className={styles.finishBtn}
                style={{ marginBottom: "12px", background: "linear-gradient(135deg, #ff6f91 0%, #ff4f7d 100%)", color: "white" }}
                onClick={() => setShowCookedModal(true)}
              >
                <UiIcon slug="cooking_pot" size={18} alt="" /> {t.cookingSession.recordConsumption}
              </button>
              <button className={styles.finishBtn} onClick={onClose}>
                {t.cookingSession.close}
              </button>
            </div>
          ) : (
            <div
              key={index}
              className={styles.stepCard}
              onClick={handleTapZone}
            >
              {!autoGenerateImages && <KitchenScene scene={scenes[index]} ingredients={stepIngredients.map((item) => item.name)} />}
              <div className={styles.stepBody} data-direction={direction}>
              <div className={styles.stepLabel}>
                STEP {index + 1} / {total}
                {currentMeta?.heat && <span className={styles.badge}><Flame size={14} /> {currentMeta.heat}</span>}
              </div>

              {autoGenerateImages && (
                <div className={`${styles.imageBox} ${styles.noTap}`}>
                  {stepImages[index] ? (
                    <div className={styles.imageWrap}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={stepImages[index]} alt={t.cookingSession.imageAlt(index + 1)} className={styles.stepImage} />
                      <button
                        className={styles.imageRegenBtn}
                        onClick={(e) => {
                          e.stopPropagation();
                          generateStepImage(index);
                        }}
                        disabled={imageLoading[index]}
                        title={t.cookingSession.regenerateImage}
                      >
                        {imageLoading[index] ? (
                          <Loader2 className="spinner" size={14} />
                        ) : (
                          <RefreshCw size={14} />
                        )}
                      </button>
                    </div>
                  ) : imageLoading[index] ? (
                    <div className={styles.imagePlaceholder}>
                      <Loader2 className="spinner" size={20} />
                      <span>{t.cookingSession.generatingImage}</span>
                    </div>
                  ) : imageErrors[index] ? (
                    <button
                      className={styles.imageRetryBtn}
                      onClick={(e) => {
                        e.stopPropagation();
                        generateStepImage(index);
                      }}
                    >
                      <RefreshCw size={14} /> {t.cookingSession.retry}
                    </button>
                  ) : null}
                  {imageErrors[index] && <p className={styles.imageError}>{imageErrors[index]}</p>}
                </div>
              )}

              <p className={styles.stepText}>{steps[index]}</p>

              {stepIngredients.length > 0 && (
                <ul className={styles.stepIngredients} aria-label={t.kitchen.stepIngredients}>
                  {stepIngredients.map((item) => (
                    <li key={item.name}><IngredientIcon name={item.name} size={30} /><span>{item.name}</span><strong>{item.amount}</strong></li>
                  ))}
                </ul>
              )}

              {currentMeta?.seconds != null && (
                <div className={`${styles.timerBox} ${styles.noTap}`}>
                  <span className={styles.timerClock}>{formatClock(stepTimer?.left ?? currentMeta.seconds)}</span>
                  <div className={styles.timerActions}>
                    {stepTimer?.ringing ? (
                      <button className={styles.timerBtn} onClick={() => kitchenTimers.remove(index)}><Check size={16} />{t.kitchen.timerStop}</button>
                    ) : (
                      <button className={styles.timerBtn} onClick={() => kitchenTimers.toggle(index, currentMeta.seconds!)}>
                        {stepTimer?.running ? <Pause size={16} /> : <Play size={16} />}
                        {stepTimer?.running ? t.cookingSession.pause : stepTimer ? t.kitchen.timerResume : t.cookingSession.startTimer}
                      </button>
                    )}
                    {stepTimer && <button className={styles.timerSub} onClick={() => kitchenTimers.extend(index, 60)}>{t.kitchen.timerExtend}</button>}
                    {stepTimer && !stepTimer.ringing && <button className={styles.timerSub} onClick={() => kitchenTimers.remove(index)}>{t.kitchen.timerReset}</button>}
                  </div>
                </div>
              )}

              {currentMeta?.seconds == null && <div className={styles.tapHint}>{t.cookingSession.tapHint}</div>}
              </div>
            </div>
          )}
      </div>

      <TimerDock timers={kitchenTimers.timers} onOpen={goTo} onStop={kitchenTimers.remove} />

      <div className={styles.controls}>
        <button className={styles.navBtn} onClick={goPrev} disabled={index === 0 || finished}>
          <ChevronLeft size={20} />
        </button>

        <button className={styles.navBtn} onClick={goNext} disabled={finished}>
          {index === total - 1 ? <Check size={20} /> : <ChevronRight size={20} />}
        </button>
      </div>

      {showCookedModal && (
        <CookedModal
          recipe={completionRecipe}
          recipeTitle={completionRecipe ? undefined : title}
          ingredients={completionRecipe ? undefined : (ingredients || [])}
          source={source}
          sourceRecipeId={sourceRecipeId}
          onClose={() => setShowCookedModal(false)}
          onSuccess={() => onClose()}
        />
      )}
    </div>
  );
}
