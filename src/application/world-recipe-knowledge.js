import {
  readRecipeData,
  readRecipeList,
  readRecipeKnowledge,
} from '../features/crafting/recipe-knowledge.js';
import { refreshLocalRecipeBook } from './recipe-book.js';

const catalogs = new WeakMap();
const sameList = (actual, expected) =>
  actual.length === expected.length && expected.every((entry, index) => actual[index] === entry);

function writableList(value) {
  if (
    !Array.isArray(value) ||
    Object.getPrototypeOf(value) !== Array.prototype ||
    !Object.isExtensible(value)
  )
    throw new TypeError('Recipe catalog must be an ordinary mutable array');
  const descriptors = Object.getOwnPropertyDescriptors(value);
  if (Reflect.ownKeys(descriptors).length !== value.length + 1 || !descriptors.length.writable)
    throw new TypeError('Recipe catalog is not writable');
  for (let index = 0; index < value.length; index++) {
    const descriptor = descriptors[index];
    if (
      !descriptor ||
      !Object.hasOwn(descriptor, 'value') ||
      !descriptor.writable ||
      !descriptor.configurable
    )
      throw new TypeError('Recipe catalog contains a non-data entry');
  }
  return value;
}

function catalog(runtime) {
  if (runtime.disposed) throw new TypeError('Recipe runtime is disposed');
  const fusion = writableList(runtime.data.融合配方列表),
    discovered = writableList(runtime.state.game.已发现的程序生成配方);
  let record = catalogs.get(runtime);
  if (!record) {
    // createGame pins this immediately after original initialization, before any client snapshot.
    // In small explicit DI runtimes, exclude only exact derived objects, never similarly named statics.
    record = { fusion, baseline: fusion.filter((recipe) => !discovered.includes(recipe)), generation: 0 };
    catalogs.set(runtime, record);
  }
  if (record.fusion !== fusion) throw new TypeError('Recipe catalog identity changed');
  return record;
}

export function installWorldRecipeKnowledge(runtime) {
  catalog(runtime);
  runtime.onDispose?.(() => catalogs.delete(runtime));
}

export function getWorldRecipeKnowledge(runtime) {
  catalog(runtime);
  return {
    discoveredRecipes: runtime.state.game.已发现的程序生成配方,
    fusionRecipes: runtime.data.融合配方列表,
  };
}

export function validateNativeRecipeForRuntime(runtime, recipe) {
  try {
    catalog(runtime);
    readRecipeData(recipe);
    return true;
  } catch {
    return false;
  }
}

export function captureWorldRecipeKnowledge(runtime) {
  const { discoveredRecipes } = getWorldRecipeKnowledge(runtime);
  return readRecipeKnowledge({ version: 1, recipes: discoveredRecipes });
}

/** Pure staging against a pinned static catalog. A restore/room change replaces derived knowledge;
 * it does not append the previous room's recipes or discard original/custom static entries. */
export function prepareWorldRecipeKnowledge(runtime, knowledge, { staticRecipes } = {}) {
  const replacingStatic = staticRecipes !== undefined;
  // A detached, offline Host checkpoint may restore its original complete static catalog.
  // Client snapshots still use the pinned local baseline and cannot replace recipe authority.
  if (replacingStatic && (runtime.state.network?.联机模式 || runtime.session?.transport?.connected === true))
    throw new TypeError('Only an offline recipe host may restore the static catalog');
  const record = catalog(runtime),
    data = readRecipeKnowledge(knowledge),
    fusion = record.fusion,
    expected = fusion.slice(),
    previousDiscovery = runtime.state.game.已发现的程序生成配方,
    generation = record.generation;
  // Preserve explicitly added local static definitions too. Only an exact current discovery that
  // was not in the trusted baseline is classified as derived; descriptions alone grant no identity.
  const baseline = replacingStatic ? readRecipeList(staticRecipes).slice() : record.baseline.slice();
  if (!replacingStatic)
    for (const recipe of fusion)
      if (!baseline.includes(recipe) && !previousDiscovery.includes(recipe)) baseline.push(recipe);
  const discoveredRecipes = Object.freeze(data.recipes.slice()),
    next = baseline.slice();
  for (const recipe of discoveredRecipes)
    if (!next.some((candidate) => candidate.说明 === recipe.说明)) next.push(recipe);
  Object.freeze(next);
  const descriptor = Object.getOwnPropertyDescriptor(runtime.state.game, '已发现的程序生成配方');
  if (descriptor && (!Object.hasOwn(descriptor, 'value') || !descriptor.writable))
    throw new TypeError('Shared recipe knowledge is not writable');
  let committed = false;
  const assertCurrent = () => {
    if (
      committed ||
      runtime.disposed ||
      catalogs.get(runtime) !== record ||
      record.generation !== generation ||
      runtime.data.融合配方列表 !== fusion ||
      (replacingStatic && (runtime.state.network?.联机模式 || runtime.session?.transport?.connected === true))
    )
      throw new TypeError('Prepared recipe knowledge is no longer current');
    writableList(fusion);
    if (!sameList(fusion, expected)) throw new TypeError('Prepared recipe knowledge is no longer current');
  };
  return {
    discoveredRecipes,
    fusionRecipes: next,
    assertCurrent,
    commit() {
      assertCurrent();
      // Keep the original const-array identity: existing crafting ports reference this very list.
      Array.prototype.splice.call(fusion, 0, fusion.length, ...next);
      runtime.state.game.已发现的程序生成配方 = discoveredRecipes.slice();
      record.baseline = baseline;
      record.generation++;
      committed = true;
    },
  };
}

export function restoreWorldRecipeKnowledge(runtime, recipes) {
  const prepared = prepareWorldRecipeKnowledge(runtime, { version: 1, recipes });
  prepared.commit();
  return prepared;
}

/** Rebuild after legacy local restore uses the same source-owned baseline as native recovery. */
export function restoreWorldRecipeSession(runtime, recipeInfo = {}) {
  const generated = readRecipeList(recipeInfo.程序生成配方列表 ?? []);
  const prepared = prepareWorldRecipeKnowledge(runtime, {
    version: 1,
    recipes: recipeInfo.已发现的程序生成配方 ?? [],
  });
  prepared.commit();
  runtime.state.game.程序生成配方列表 = generated.slice();
}

export function notifyWorldRecipeKnowledgeChanged(runtime) {
  // Presentation cannot enqueue/replay a native action, acquire a body, or change knowledge.
  try {
    refreshLocalRecipeBook(runtime);
  } catch (error) {
    try {
      runtime.platform.console?.warn?.('配方知识已更新，配方书刷新失败', error);
    } catch {}
    try {
      runtime.events?.emit?.('network:presentation-error', { event: 'recipeKnowledge', error });
    } catch {}
  }
}
