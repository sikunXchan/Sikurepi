// ブリガード・ド・キュイジーヌ(伝統的なフランス料理の厨房組織)の10階級と、
// public/ranks/ のバッジ画像の対応。階級名と役割の説明は i18n 辞書で管理する。
const CHEF_BADGE_SLUGS = [
  "commis", "premier_commis", "garde_manger", "poissonnier", "rotisseur",
  "saucier", "aboyer", "sous_chef", "chef_de_cuisine", "chef_executif",
] as const;

export function getChefBadgeUrl(level: number): string {
  const index = Math.min(CHEF_BADGE_SLUGS.length, Math.max(1, Math.floor(level))) - 1;
  return `/ranks/${CHEF_BADGE_SLUGS[index]}.png`;
}
