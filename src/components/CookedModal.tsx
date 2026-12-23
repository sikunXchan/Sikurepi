"use client";

import { useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { BookOpen, Flame, Leaf, X, Sparkles, Loader2, Trash2 } from "lucide-react";
import {
  consumeLocalIngredientsDetailed,
  getIngredientAgeDays,
  getLocalIngredients,
  getLocalUserProfile,
  getLocalUserStats,
  getRescueEligibleIngredients,
  isIngredientMissing,
  recordLocalCookingDone,
  getLocalRecipeFeedback,
  saveLocalRecipeFeedback,
  FlavorFeedbackTag,
  NutritionData,
  RecipeFeedbackRating,
  RescuedIngredientSnapshot,
  CookedRecord,
  MealComponent,
  MealFormat,
} from "@/lib/storage";
import type { RecipeConsiderations } from "@/lib/recipeConsiderations";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { usePremium } from "@/lib/premium/PremiumContext";
import IngredientIcon from "./IngredientIcon";
import ChefPromotion from "./kitchen/ChefPromotion";
import CollectionBook, { type Discovery } from "./kitchen/CollectionBook";
import RecipeFeedbackPanel from "./RecipeFeedbackPanel";
import { buildIngredientCollection, STREAK_BADGE_MILESTONES } from "@/lib/ingredientCollection";
import { shareCookedRecipes } from "@/lib/communityRecipes";
import { isCommunityRecipe } from "@/lib/communityRecipeSchema";
import styles from "./CookedModal.module.css";

type RecipeLike = {
  communityRecipeId?: string;
  title: string;
  time?: string;
  ingredients: { name: string; amount?: string }[];
  steps?: string[];
  tips?: string;
  genre?: string | null;
  dish_badge?: string | null;
  considerations?: RecipeConsiderations;
  nutrition?: NutritionData | null;
  source?: NonNullable<CookedRecord['source']>;
  sourceRecipeId?: string;
  servings?: number;
  image_url?: string | null;
  meal_format?: MealFormat;
  components?: MealComponent[];
};

type Props = {
  recipe?: RecipeLike;
  recipeTitle?: string;
  ingredients?: { name: string; amount?: string }[];
  nutrition?: NutritionData | null;
  onClose: () => void;
  onCompleted?: () => void;
  onSuccess?: () => void;
  source?: NonNullable<CookedRecord['source']>;
  sourceRecipeId?: string | number;
};

export default function CookedModal({
  recipe,
  recipeTitle: propTitle,
  ingredients: propIngredients,
  nutrition: propNutrition,
  onClose,
  onCompleted,
  onSuccess,
  source: sourceProp,
  sourceRecipeId: sourceRecipeIdProp,
}: Props) {
  const { t } = useLanguage();
  const { isPremium } = usePremium();
  const title = recipe?.title || propTitle || t.cookingSession.cookedDefaultTitle;
  const rawIngredients = recipe?.ingredients || propIngredients || [];
  const nutrition = recipe?.nutrition || propNutrition || null;
  const feedbackRecipe: RecipeLike = recipe || { title, ingredients: rawIngredients, nutrition };
  const source = sourceProp || recipe?.source || 'generated';
  const sourceRecipeId = sourceRecipeIdProp != null
    ? String(sourceRecipeIdProp)
    : recipe?.sourceRecipeId;

  // レシピには在庫に無い調味料や不足食材も含まれる。在庫に実在する材料だけを
  // 初期選択し、料理を記録しただけで無関係な在庫が消える事故を防ぐ。
  const [selectedItems, setSelectedItems] = useState<Set<string>>(() => {
    const inventory = getLocalIngredients();
    return new Set(
      rawIngredients
        .filter((item) => !isIngredientMissing(item.name, inventory, false))
        .map((item) => item.name)
    );
  });
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [consumedCount, setConsumedCount] = useState(0);
  const [rescuedIngredients, setRescuedIngredients] = useState<RescuedIngredientSnapshot[]>([]);
  const [collectionReward, setCollectionReward] = useState<{
    newDiscoveries: number;
    completionPercent: number;
    streakDays: number;
    newStreakBadge: number | null;
  } | null>(null);
  // モーダルを開いた時点の対象を固定する。在庫更新後に対象が消えても、完了演出と
  // 記録へ正しく引き継げるようにする。
  const [rescueCandidates] = useState(() => getRescueEligibleIngredients());
  const [feedbackTags, setFeedbackTags] = useState<Set<FlavorFeedbackTag>>(new Set());
  const [wouldCookAgain, setWouldCookAgain] = useState(false);
  const [cookingComment, setCookingComment] = useState("");
  const [initialRecipeFeedback] = useState(() => getLocalRecipeFeedback(feedbackRecipe));
  const [recipeRating, setRecipeRating] = useState<RecipeFeedbackRating | null>(initialRecipeFeedback?.rating || null);
  const [recipeFeedbackNote, setRecipeFeedbackNote] = useState(initialRecipeFeedback?.note || "");
  const [shareStatus, setShareStatus] = useState<'idle' | 'sharing' | 'shared' | 'queued'>('idle');
  // handleConfirmは同期処理のため、setLoading(true)〜finallyのsetLoading(false)が
  // 同じJSタスク内で完結してしまい、Reactの再レンダーを待たずに終わる。
  // そのためstateのdisabled表示だけでは、素早い連打(ダブルタップ)で
  // recordLocalCookingDoneが2回呼ばれ自炊記録が重複する恐れがある。
  // refで同期的にガードし、実行中は問答無用で以降の呼び出しを無視する。
  const submittedRef = useRef(false);
  const [discoveries, setDiscoveries] = useState<Discovery[]>([]);
  const [promotion, setPromotion] = useState<{ from: number; to: number; totalCooked: number } | null>(null);
  const [promoting, setPromoting] = useState(false);

  // 完了後の演出は読み終えるまで閉じない。昇格したときは昇格式を挟む。
  const finishedRef = useRef(false);
  const finish = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onCompleted?.();
    onSuccess?.();
    onClose();
  };
  const proceed = () => {
    if (promotion && !promoting) setPromoting(true);
    else finish();
  };

  const toggleItem = (name: string) => {
    setSelectedItems((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  const toggleFeedback = (tag: FlavorFeedbackTag) => {
    setFeedbackTags((previous) => {
      const next = new Set(previous);
      if (next.has(tag)) next.delete(tag);
      else next.add(tag);
      return next;
    });
  };

  const handleConfirm = (consume: boolean) => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    setLoading(true);
    try {
      const beforeStats = getLocalUserStats();
      const beforeCollection = buildIngredientCollection(beforeStats.cooked_records || []);
      const previouslyUnlocked = new Set(beforeCollection.entries.filter((entry) => entry.unlocked).map((entry) => entry.key));
      const toConsume = consume ? Array.from(selectedItems) : [];
      let nextConsumedCount = 0;
      let nextRescuedIngredients: RescuedIngredientSnapshot[] = [];
      let consumedIngredientNames: string[] = [];
      if (toConsume.length > 0) {
        const consumedIngredients = consumeLocalIngredientsDetailed(toConsume);
        const rescueCandidateIds = new Set(rescueCandidates.map((item) => item.id));
        nextConsumedCount = consumedIngredients.length;
        consumedIngredientNames = consumedIngredients.map((item) => item.name);
        nextRescuedIngredients = consumedIngredients
          .filter((item) => rescueCandidateIds.has(item.id))
          .map((item) => ({ name: item.name, ageDays: getIngredientAgeDays(item) }));
      }
      if (recipeRating) {
        saveLocalRecipeFeedback(feedbackRecipe, recipeRating, recipeFeedbackNote, 'completion');
      }
      const feedback = feedbackTags.size > 0 || wouldCookAgain || recipeRating || recipeFeedbackNote.trim() || cookingComment.trim()
        ? {
            tags: Array.from(feedbackTags),
            wouldCookAgain,
            rating: recipeRating || undefined,
            note: recipeFeedbackNote.normalize('NFKC').trim().slice(0, 500) || undefined,
            comment: cookingComment.normalize('NFKC').trim().slice(0, 500) || undefined,
          }
        : undefined;
      const updatedStats = recordLocalCookingDone(
        nextConsumedCount,
        title,
        nutrition || undefined,
        rawIngredients.map((i) => i.name),
        feedback,
        consumedIngredientNames,
        nextRescuedIngredients,
        {
          source,
          sourceRecipeId,
          recipe: recipe ? {
            communityRecipeId: recipe.communityRecipeId,
            title,
            time: recipe.time || '',
            ingredients: rawIngredients.map((item) => ({ name: item.name, amount: item.amount || '' })),
            steps: recipe.steps || [],
            tips: recipe.tips || '',
            image_url: recipe.image_url || null,
            nutrition,
            genre: recipe.genre || null,
            dish_badge: recipe.dish_badge || null,
            considerations: recipe.considerations,
            servings: recipe.servings,
            meal_format: recipe.meal_format,
            components: recipe.components,
          } : undefined,
        },
      );

      // 図鑑・自炊回数と同じく「料理完了」を共有の起点にする。みんなのレシピを
      // 作った場合は自分の記録には数えるが、公開レシピを再投稿しない。
      const shareEnabled = !isPremium || getLocalUserProfile().shareGeneratedRecipes !== false;
      if (source !== 'community' && !feedbackRecipe.communityRecipeId && shareEnabled && isCommunityRecipe(feedbackRecipe)) {
        setShareStatus('sharing');
        void shareCookedRecipes([{
          ...feedbackRecipe,
          time: feedbackRecipe.time || '',
          ingredients: feedbackRecipe.ingredients.map((item) => ({ name: item.name, amount: item.amount || '' })),
          steps: feedbackRecipe.steps || [],
          tips: feedbackRecipe.tips || '',
          creator_comment: cookingComment.normalize('NFKC').trim().slice(0, 280) || null,
        }]).then((shared) => setShareStatus(shared ? 'shared' : 'queued'));
      }
      const afterCollection = buildIngredientCollection(updatedStats.cooked_records || []);
      const newStreakBadge = STREAK_BADGE_MILESTONES.find(
        (milestone) => beforeCollection.bestStreak < milestone && afterCollection.bestStreak >= milestone,
      ) || null;

      setConsumedCount(nextConsumedCount);
      setRescuedIngredients(nextRescuedIngredients);
      setCollectionReward({
        newDiscoveries: afterCollection.entries.filter((entry) => entry.unlocked && !previouslyUnlocked.has(entry.key)).length,
        completionPercent: afterCollection.completionPercent,
        streakDays: updatedStats.streak_days,
        newStreakBadge,
      });
      setDiscoveries(afterCollection.entries
        .filter((entry) => entry.unlocked && !previouslyUnlocked.has(entry.key))
        .map((entry) => ({ key: entry.key, name: entry.displayName, imageUrl: entry.imageUrl })));
      if (updatedStats.chef_level > beforeStats.chef_level) {
        setPromotion({ from: beforeStats.chef_level, to: updatedStats.chef_level, totalCooked: updatedStats.total_cooked });
      }
      setDone(true);
      window.dispatchEvent(new Event("storage-updated"));
      window.dispatchEvent(new Event("stats-updated"));
    } catch (e) {
      console.error(e);
      alert(t.cookingSession.cookedError);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      <div className={styles.overlay} onClick={done ? undefined : onClose}>
        <motion.div
          className={styles.modal}
          initial={{ opacity: 0, scale: 0.9, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.9, y: 20 }}
          onClick={(e) => e.stopPropagation()}
        >
          {done ? (
            <div className={styles.doneState}>
              <CollectionBook ingredients={rawIngredients.map((item) => item.name)} discoveries={discoveries} />
              {rescuedIngredients.length > 0 && (
                <div className={styles.rescuedIcons} aria-label={t.cookingSession.rescuedLabel}>
                  {rescuedIngredients.slice(0, 4).map((item) => (
                    <span key={item.name} className={styles.rescuedIcon}>
                      <IngredientIcon name={item.name} size={46} />
                    </span>
                  ))}
                </div>
              )}
              <h3>{rescuedIngredients.length > 0 ? t.cookingSession.rescuedDoneTitle : t.cookingSession.cookedDoneTitle}</h3>
              <p>
                {rescuedIngredients.length > 0
                  ? t.cookingSession.rescuedDoneMessage(rescuedIngredients.map((item) => item.name))
                  : t.cookingSession.cookedDoneMessage(consumedCount)}
              </p>
              {collectionReward && (
                <div className={styles.rewardSummary}>
                  <span>
                    <BookOpen size={15} />
                    {collectionReward.newDiscoveries > 0
                      ? t.cookingSession.collectionNew(collectionReward.newDiscoveries)
                      : t.cookingSession.collectionProgress(collectionReward.completionPercent)}
                  </span>
                  {rescuedIngredients.length > 0 && (
                    <span className={styles.rescueReward}><Leaf size={15} />{t.cookingSession.collectionRescue(rescuedIngredients.length)}</span>
                  )}
                  <span className={collectionReward.newStreakBadge ? styles.streakReward : ""}>
                    <Flame size={15} />
                    {collectionReward.newStreakBadge
                      ? t.cookingSession.streakBadgeEarned(collectionReward.newStreakBadge)
                      : t.cookingSession.streakProgress(collectionReward.streakDays)}
                  </span>
                </div>
              )}
              {shareStatus !== 'idle' && (
                <div className={styles.shareStatus} data-state={shareStatus}>
                  {shareStatus === 'sharing' && <Loader2 size={14} className="spin" />}
                  <span>{shareStatus === 'sharing'
                    ? t.cookingSession.communitySharing
                    : shareStatus === 'shared'
                      ? t.cookingSession.communityShared
                      : t.cookingSession.communityQueued}</span>
                </div>
              )}
              <button type="button" className={styles.finishBtn} onClick={proceed}>{promotion ? t.kitchen.next : t.kitchen.finish}</button>
            </div>
          ) : (
            <>
              <div className={styles.header}>
                <div className={styles.headerTitle}>
                  <Sparkles size={18} className={styles.sparkleIcon} />
                  <h3>{t.cookingSession.cookedTitle(title)}</h3>
                </div>
                <button
                  className={styles.closeBtn}
                  onClick={onClose}
                  aria-label={t.cookingSession.close}
                >
                  <X size={18} />
                </button>
              </div>

              <div className={styles.scrollContent}>
                <p className={styles.desc}>
                  {t.cookingSession.cookedDescription}
                </p>

                <RecipeFeedbackPanel
                  recipe={feedbackRecipe}
                  source="completion"
                  onChange={(nextRating, nextNote) => {
                    setRecipeRating(nextRating);
                    setRecipeFeedbackNote(nextNote);
                  }}
                />

                <div className={styles.feedbackSection}>
                <div className={styles.feedbackHeading}>
                  <strong>{t.cookingSession.feedbackTitle}</strong>
                  <span>{t.cookingSession.feedbackHint}</span>
                </div>
                <div className={styles.feedbackChips}>
                  {([
                    ['delicious', t.cookingSession.feedbackDelicious],
                    ['bland', t.cookingSession.feedbackBland],
                    ['salty', t.cookingSession.feedbackSalty],
                    ['too_sweet', t.cookingSession.feedbackTooSweet],
                    ['heavy', t.cookingSession.feedbackHeavy],
                  ] as [FlavorFeedbackTag, string][]).map(([tag, label]) => (
                    <button
                      key={tag}
                      type="button"
                      className={`${styles.feedbackChip} ${feedbackTags.has(tag) ? styles.feedbackChipActive : ''}`}
                      aria-pressed={feedbackTags.has(tag)}
                      onClick={() => toggleFeedback(tag)}
                    >
                      {label}
                    </button>
                  ))}
                  <button
                    type="button"
                    className={`${styles.feedbackChip} ${wouldCookAgain ? styles.feedbackChipActive : ''}`}
                    aria-pressed={wouldCookAgain}
                    onClick={() => setWouldCookAgain((value) => !value)}
                  >
                    {t.cookingSession.feedbackCookAgain}
                  </button>
                </div>
                </div>

                <label className={styles.commentField}>
                  <span>
                    <strong>{t.cookingSession.feedbackCommentLabel}</strong>
                    <small>{t.cookingSession.feedbackCommentHint}</small>
                  </span>
                  <textarea
                    value={cookingComment}
                    maxLength={500}
                    rows={3}
                    placeholder={t.cookingSession.feedbackCommentPlaceholder}
                    onChange={(event) => setCookingComment(event.target.value)}
                  />
                  <i>{cookingComment.length}/500</i>
                </label>

                <div className={styles.itemList}>
                {rawIngredients.map((item, idx) => {
                  const isChecked = selectedItems.has(item.name);
                  const isRescueCandidate = !isIngredientMissing(item.name, rescueCandidates, false);
                  return (
                    <label key={idx} className={`${styles.itemRow} ${isChecked ? styles.checkedRow : ""}`}>
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleItem(item.name)}
                        className={styles.checkbox}
                      />
                      <span className={styles.itemName}>
                        {item.name}
                        {isRescueCandidate && <small className={styles.rescueBadge}>{t.cookingSession.rescueCandidate}</small>}
                      </span>
                      {item.amount && <span className={styles.itemAmount}>{item.amount}</span>}
                    </label>
                  );
                })}
                </div>
              </div>

              <div className={styles.actions}>
                <button
                  className={styles.consumeBtn}
                  disabled={loading}
                  onClick={() => handleConfirm(true)}
                >
                  {loading ? (
                    <Loader2 size={16} className="spin" />
                  ) : (
                    <>
                      <Trash2 size={15} />
                      <span>{t.cookingSession.cookedCompleteButton(selectedItems.size)}</span>
                    </>
                  )}
                </button>

                {selectedItems.size > 0 && (
                  <button
                    className={styles.skipBtn}
                    disabled={loading}
                    onClick={() => handleConfirm(false)}
                  >
                    {t.cookingSession.cookedRecordOnly}
                  </button>
                )}
              </div>
            </>
          )}
        </motion.div>
        {promoting && promotion && <ChefPromotion {...promotion} onClose={finish} />}
      </div>
    </AnimatePresence>
  );
}
