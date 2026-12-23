// 調理モードの「動くキッチン」が、手順の文章から場面を読み取るための純関数。
// 表示の演出にだけ使い、レシピの内容や安全判定には関与しない。

export type CookingAction =
  | 'chopping' | 'frying' | 'simmering' | 'baking' | 'mixing' | 'kneading' | 'tasting' | 'plating' | 'resting';

export type StepScene = {
  action: CookingAction;
  /** 0=火を使わない 1=弱火 2=中火 3=強火 */
  heat: 0 | 1 | 2 | 3;
  vessel: 'pan' | 'pot' | null;
};

// 1つの手順に複数の動作があるときは、上にあるものほど優先する。
// 「切って炒める」なら炒める、「煮込んで盛る」なら煮込むを見せる。
const ACTIONS: [CookingAction, RegExp][] = [
  ['simmering', /煮込|煮る|煮て|煮立|茹で|ゆで|沸騰|沸か|炊[くいき]|蒸[しすら]|simmer|boil|stew|poach|steam|braise/i],
  ['baking', /オーブン|トースター|グリル|\boven\b|\bbake|\broast|broil/i],
  ['frying', /炒め|焼[くいきけ]|揚げ|ソテー|フライパン|\bfry|saut[eé]|\bsear|brown|skillet|\bpan\b|toast/i],
  ['kneading', /こね|捏ね|丸め|成形|包[むみん]|\bknead|shape|\broll\b|form into/i],
  ['chopping', /切[るりっ]|刻[むみん]|みじん|薄切り|千切り|皮をむ|石づき|ほぐ|\bchop|slice|\bcut\b|dice|mince|peel|julienne/i],
  ['resting', /冷蔵庫|冷ま|寝かせ|休ませ|置[くい]|漬け|\brest\b|chill|refrigerat|marinat|let (?:it )?sit|\bcool\b/i],
  ['plating', /盛[るりっ]|器に|皿に|添え|かけて完成|\bplate\b|\bserve|garnish|top with/i],
  ['tasting', /味を(?:整|ととの|見)|味見|season to taste|taste|adjust the season/i],
  ['mixing', /混ぜ|和え|あえ|溶[くいき]|泡立|加え|\bmix|whisk|stir|combine|toss|\badd\b|beat/i],
];

export function readStepScene(step: string): StepScene {
  const action = ACTIONS.find(([, pattern]) => pattern.test(step))?.[0] ?? 'mixing';
  const hot = action === 'frying' || action === 'simmering';
  const stated = /強火|high heat/i.test(step) && !/medium[-\s]?high/i.test(step) ? 3
    : /中火|中強火|中弱火|medium/i.test(step) ? 2
      : /弱火|とろ火|low heat|simmer/i.test(step) ? 1 : 0;
  const heat = hot ? (stated || 2) as 1 | 2 | 3 : 0;
  return { action, heat, vessel: action === 'frying' ? 'pan' : action === 'simmering' ? 'pot' : null };
}

type NamedIngredient = { name: string; amount: string };

const CJK = /[\u3040-\u30ff\u3400-\u9fff]/;
// 「水気を切る」を材料の水、「醤油」を材料の油と読み違えないための除外語
const DECOYS = ['水気', '水分', '水洗い', '水にさらす', '塩気', '塩抜き', '油揚げ', '油切り', '油を切', '醤油', 'しょう油', 'ごま油', '米油', '酒蒸し', '卵白', '卵黄'];
const PROTEINS = ['鶏', '豚', '鮭', 'サーモン', 'えび', '海老', 'いか', 'たこ'];
const EN_PROTEINS = ['chicken', 'beef', 'pork', 'salmon', 'shrimp', 'tofu', 'egg', 'turkey', 'lamb', 'cod', 'tuna'];

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** 手順の文に出てくる材料だけを、レシピの並び順で返す。 */
export function findStepIngredients<T extends NamedIngredient>(step: string, ingredients: T[]): T[] {
  const base = (name: string) => name.normalize('NFKC').replace(/[(（[【].*?[)）\]】]/g, '').trim();
  const names = new Set(ingredients.map((item) => base(item.name)));
  let text = step.normalize('NFKC');
  const found = new Set<T>();

  // 長い名前から順に照合して塗りつぶし、「ごま油」の中の「油」を二重に拾わない
  const ordered = [...ingredients].sort((a, b) => base(b.name).length - base(a.name).length);
  const decoys = DECOYS.filter((word) => !names.has(word));
  for (const word of decoys) text = text.split(word).join('〓');

  for (const item of ordered) {
    const name = base(item.name);
    if (!name) continue;
    if (CJK.test(name)) {
      if (text.includes(name)) {
        found.add(item);
        text = text.split(name).join('〓');
      } else if (PROTEINS.some((protein) => name.includes(protein) && text.includes(protein))
        || (/牛(?!乳)/.test(name) && /牛肉|牛(?!乳)/.test(text))) {
        found.add(item);
      }
      continue;
    }
    const words = name.toLowerCase().split(/[\s,]+/).filter(Boolean);
    const last = words[words.length - 1];
    const candidates = [name, last, ...EN_PROTEINS.filter((protein) => words.includes(protein))];
    if (candidates.some((word) => word.length > 1 && new RegExp(`\\b${escapeRegExp(word.replace(/e?s$/i, ''))}(?:es|s)?\\b`, 'i').test(text))) {
      found.add(item);
    }
  }
  return ingredients.filter((item) => found.has(item));
}
