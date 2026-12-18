/**
 * features/crafting/fusion
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { recipeCatalog } from './recipe-catalog.js';
import {
  assertRecipeInputOwners,
  collectRecipeEntries,
  commitRecipeConsumption,
} from './recipe-operations.js';

const localStagingAdapters = new WeakMap();

export function registerLocalFusionStagingAdapter(runtime, adapter) {
  if (!runtime || typeof runtime !== 'object') throw new TypeError('Fusion runtime must be an object');
  if (typeof adapter !== 'function') throw new TypeError('Fusion staging adapter must be a function');
  const previous = localStagingAdapters.get(runtime);
  if (previous && previous !== adapter) throw new Error('Fusion staging adapter is already registered');
  localStagingAdapters.set(runtime, adapter);
  return adapter;
}

function runLocalStagingAdapter(runtime, operation, ...args) {
  const adapter = localStagingAdapters.get(runtime);
  if (!adapter) throw new TypeError('Fusion staging requires the local application adapter');
  return Reflect.apply(adapter, undefined, [operation, ...args]);
}

export const id = 'features/crafting/fusion';

export function install($game, catalog = recipeCatalog) {
  // Original statement 692, HTML line 46301
  $game.addInitializer(692, function () {
    $game.initialize('融合区物品', [null, null, null, null]);
  });
  // 存储物品的唯一标识 Symbol
  // Original statement 693, HTML line 46302
  $game.addInitializer(693, function () {
    $game.initialize('融合结果', null);
  });

  // Original statement 695, HTML line 46324
  $game.addInitializer(695, function () {
    $game.initialize('fusionGoldQuantities', [0, 0, 0, 0]);
  });

  // Original statement 696, HTML line 46326
  $game.defineFunction('添加到融合区', function 添加到融合区(物品实例, 起始元素) {
    return runLocalStagingAdapter($game, 'addToFusion', 物品实例, 起始元素);
  });

  // Original statement 697, HTML line 46400
  $game.addInitializer(697, function () {
    $game.initialize('当前匹配的融合配方', null);
  });

  // Original statement 698, HTML line 46404
  $game.defineFunction('从融合区移除', function 从融合区移除(格子索引) {
    return runLocalStagingAdapter($game, 'removeFromFusion', 格子索引);
  });

  // Original statement 699, HTML line 46439
  $game.defineFunction('执行融合', function 执行融合(actor, executionPorts) {
    if (actor == null || typeof executionPorts?.assertActor !== 'function')
      throw new TypeError('Fusion execution requires an explicit actor and capabilities');
    executionPorts.assertActor(actor);
    if (executionPorts.isOnline(actor)) {
      executionPorts.sendRequest(actor, 'playerAction', { type: 'fuseExec' });
      return;
    }
    const recipeCapabilities = executionPorts.recipe;
    if (!recipeCapabilities.fusion.result) {
      executionPorts.notify(actor, '没有有效的融合结果！', '错误');
      return;
    }
    const transaction = {
      actor,
      ports: executionPorts,
      originalFusionSlotItems: [...recipeCapabilities.fusion.items],
      consumedItemSymbols: new Set(),
      consumedGoldQuantities: [0, 0, 0, 0],
    };
    assertRecipeInputOwners(actor, transaction.originalFusionSlotItems);
    const recipe = catalog.findExecutionRecipe(recipeCapabilities);
    if (recipe && !recipe.execute(recipeCapabilities, transaction)) return;
    commitRecipeConsumption(recipeCapabilities, transaction);
    recipeCapabilities.fusion.result = null;
    recipeCapabilities.fusion.selectedRecipe = null;
    executionPorts.checkRecipe(actor);
    executionPorts.refreshWindow(actor);
    executionPorts.refreshInventory(actor);
    executionPorts.refreshEquipment(actor);
  });

  // Original statement 700, HTML line 46887
  $game.defineFunction('检查融合配方', function 检查融合配方(actor, executionPorts) {
    if (actor == null || typeof executionPorts?.assertActor !== 'function')
      throw new TypeError('Fusion preview requires an explicit actor and capabilities');
    executionPorts.assertActor(actor);
    const recipeCapabilities = executionPorts.recipe;
    recipeCapabilities.fusion.selectedRecipe = null;
    const output = executionPorts.preparePreview(actor, () => {
      recipeCapabilities.fusion.result = null;
    });
    const entries = collectRecipeEntries(recipeCapabilities, actor);
    if (!entries.length) return;
    const items = entries.map((entry) => entry.item);
    const sortedNames = items.map((item) => item.名称).sort();
    const match = catalog.findPreviewRecipe(recipeCapabilities, { entries, items, sortedNames });
    if (!match) return;
    const presentation = match.recipe.preview(recipeCapabilities, match.inputs);
    executionPorts.renderPreview(actor, output, presentation);
  });

  // Original statement 701, HTML line 47285
  $game.defineFunction('更新融合窗口', function 更新融合窗口() {
    return runLocalStagingAdapter($game, 'updateFusionWindow');
  });

  // Original statement 702, HTML line 47337
  $game.defineFunction('清空融合区', function 清空融合区() {
    return runLocalStagingAdapter($game, 'clearFusion');
  });
}
