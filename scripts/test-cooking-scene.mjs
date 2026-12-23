import assert from 'node:assert/strict';
import { findStepIngredients, readStepScene } from '../src/lib/cookingScene.ts';

const names = (step, list) => findStepIngredients(step, list.map((name) => ({ name, amount: '1' }))).map((item) => item.name);

for (const [step, action, heat] of [
  ['玉ねぎを薄切りにし、しめじは石づきを取ってほぐす。', 'chopping', 0],
  ['フライパンにバターを溶かし、鶏肉を中火で5分焼く。', 'frying', 2],
  ['牛乳を加え、弱火で10分煮込む。', 'simmering', 1],
  ['強火でさっと炒める。', 'frying', 3],
  ['塩こしょうで味を整え、器に盛る。', 'plating', 0],
  ['200℃のオーブンで20分焼く。', 'baking', 0],
  ['ひき肉をよくこねる。', 'kneading', 0],
  ['Heat the skillet over medium-high heat and sear the chicken.', 'frying', 2],
  ['Simmer for 10 minutes.', 'simmering', 1],
  ['Slice the onion thinly.', 'chopping', 0],
]) assert.deepEqual([readStepScene(step).action, readStepScene(step).heat], [action, heat], step);

assert.deepEqual(names('フライパンにバターを溶かし、鶏肉を焼く。', ['鶏もも肉', '牛乳', 'バター']), ['鶏もも肉', 'バター']);
assert.deepEqual(names('牛乳を加える。', ['牛こま肉', '牛乳']), ['牛乳']);
assert.deepEqual(names('豆腐の水気を切る。', ['豆腐', '水']), ['豆腐']);
assert.deepEqual(names('醤油とごま油を加える。', ['油', '醤油', 'ごま油']), ['醤油', 'ごま油']);
assert.deepEqual(names('Add the chicken and onions.', ['boneless chicken thigh', 'yellow onion', 'olive oil']), ['boneless chicken thigh', 'yellow onion']);
console.log('cooking scene: ok');
