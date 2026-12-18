import { callLocalCraftingImplementation, registerActorCraftingImplementation } from './player-crafting.js';
import { registerLocalFusionStagingAdapter } from '../features/crafting/fusion.js';
import { addFusionItem, removeFusionItem, clearFusionArea } from '../features/crafting/fusion-staging.js';
import { spendEnergy } from '../features/player/actor-resources.js';
import { collectActorInventoryItem, destroyActorInventoryItem } from './player-items.js';
import {
  clearFusionRecipePreview,
  renderFusionRecipePreview,
  renderFusionWindow,
} from '../ui/inventory/fusion.js';
import { assertItemOwner } from '../features/items/ownership.js';
import { withItemCollectionReceipt } from '../features/inventory/collection-receipt.js';
import { getLocalActor } from './actor-directory.js';
import { getLocalPlayerItemActorCallback } from './player-item-use.js';
import {
  beginNetworkFusionWindowRender,
  captureNetworkFusionAction,
  renderNetworkFusionPreview,
  requestNetworkFusion,
} from './network-fusion.js';

const portsByRuntime = new WeakMap();
const installedRuntimes = new WeakSet();

function requireLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Fusion staging requires an explicit actor');
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Fusion staging only has the existing local-player capability');
  return actor;
}

function createRecipeCapabilities(runtime, actor) {
  const fields = (entries) => {
    const result = {};
    for (const [name, access] of Object.entries(entries)) {
      Object.defineProperty(result, name, {
        enumerable: true,
        get() {
          requireLocalActor(runtime, actor);
          return access.get(runtime);
        },
        ...(access.set
          ? {
              set(value) {
                requireLocalActor(runtime, actor);
                access.set(runtime, value);
              },
            }
          : {}),
      });
    }
    return result;
  };

  return {
    actor,
    assertActor: (selected) => requireLocalActor(runtime, selected),
    fusion: fields({
      items: {
        get: (current) => current.state.game.融合区物品,
        set: (current, value) => {
          current.state.game.融合区物品 = value;
        },
      },
      result: {
        get: (current) => current.state.game.融合结果,
        set: (current, value) => {
          current.state.game.融合结果 = value;
        },
      },
      goldQuantities: {
        get: (current) => current.state.game.fusionGoldQuantities,
        set: (current, value) => {
          current.state.game.fusionGoldQuantities = value;
        },
      },
      selectedRecipe: {
        get: (current) => current.state.game.当前匹配的融合配方,
        set: (current, value) => {
          current.state.game.当前匹配的融合配方 = value;
        },
      },
      generatedRecipes: { get: (current) => current.state.game.已发现的程序生成配方 },
    }),
    types: fields(
      Object.fromEntries(
        [
          '磨刀石',
          '武器类',
          '防御装备类',
          '岩浆桶',
          '水桶',
          '药水类',
          '血水桶',
          '炸弹',
          '药水弹',
          '附魔卷轴',
          '金币',
          '空桶',
          '药水桶',
          '冰桶',
          '治疗药水',
          '狂暴药水',
          '隐身药水',
          '硫酸药水',
          '中毒药水',
          '冰冻药水',
          '抗火药水',
          '失明药水',
        ].map((name) => [name, { get: (current) => current.types[name] }]),
      ),
    ),
    data: fields({
      materials: { get: (current) => current.data.材质 },
      fusionRecipes: { get: (current) => current.data.融合配方列表 },
      fusionBuffTypes: { get: (current) => current.data.融合Buff类型 },
    }),
    registry: fields({
      constructors: { get: (current) => current.registry.constructors },
    }),
    random: fields({
      prng: { get: (current) => current.state.game.prng },
    }),
    now() {
      requireLocalActor(runtime, actor);
      const DateConstructor = runtime.platform?.window?.Date ?? Date;
      return DateConstructor.now();
    },
    rules: fields({
      cloning: { get: (current) => current.rules.cloning },
      buffs: { get: (current) => current.rules.buffs },
    }),
  };
}

function createExecutionPorts(runtime, actor, stagingPorts) {
  const assertActor = (selected) => requireLocalActor(runtime, selected);
  return {
    assertActor,
    recipe: createRecipeCapabilities(runtime, actor),
    isOnline(selected) {
      assertActor(selected);
      return runtime.state.network.联机模式;
    },
    preparePreview(selected, clearResult) {
      assertActor(selected);
      return clearFusionRecipePreview(stagingPorts, clearResult);
    },
    renderPreview(selected, output, presentation) {
      assertActor(selected);
      return renderFusionRecipePreview({
        output,
        result: runtime.state.game.融合结果,
        presentation,
        actor: selected,
        executionPorts: stagingPorts.execution,
        ports: stagingPorts,
      });
    },
    spendEnergy(selected, amount) {
      assertActor(selected);
      return spendEnergy(selected, amount, false, {
        getInfiniteEnergy: () => runtime.state.editor.调试无限能量,
        getInitialEnergy: () => runtime.state.game.自定义全局设置.初始能量值,
        getRefreshEquipment: () => runtime.rules.equipment.更新装备显示,
        getNotify: () => runtime.rules.notifications.显示通知,
      });
    },
    refundEnergy(selected, amount) {
      assertActor(selected);
      selected.attributes.当前能量值 = Math.min(
        100,
        selected.attributes.当前能量值 + (amount / runtime.state.game.自定义全局设置.初始能量值) * 100,
      );
    },
    notify(selected, ...args) {
      assertActor(selected);
      return runtime.rules.notifications.显示通知.call(void 0, ...args);
    },
    log(selected, ...args) {
      assertActor(selected);
      return runtime.rules.notifications.添加日志.call(void 0, ...args);
    },
    collectItem(selected, item, direct) {
      assertActor(selected);
      return collectActorInventoryItem(runtime, selected, item, direct);
    },
    destroyItem(selected, id, direct) {
      assertActor(selected);
      return destroyActorInventoryItem(runtime, selected, id, direct);
    },
    enchantScroll(selected, scroll, item) {
      assertActor(selected);
      assertItemOwner(selected, scroll);
      const implementation = scroll.附魔效果;
      const result = implementation.call(scroll, item);
      assertItemOwner(selected, scroll);
      return result;
    },
    placeItem(selected, item, x, y) {
      assertActor(selected);
      return runtime.rules.placement.放置物品到单元格.call(void 0, item, x, y);
    },
    removeFusionSlot(selected, index) {
      assertActor(selected);
      return removeFusionItem(selected, stagingPorts, index);
    },
    sendRequest(selected, ...args) {
      assertActor(selected);
      return runtime.session.send.call(runtime.session, ...args);
    },
    checkRecipe(selected) {
      assertActor(selected);
      return runtime.rules.fusion.检查融合配方.call(void 0, selected, stagingPorts.execution);
    },
    refreshWindow(selected) {
      assertActor(selected);
      return renderFusionWindow(selected, stagingPorts);
    },
    refreshInventory(selected) {
      assertActor(selected);
      return runtime.rules.inventory.更新背包显示.call(void 0);
    },
    refreshEquipment(selected) {
      assertActor(selected);
      return runtime.rules.equipment.更新装备显示.call(void 0);
    },
  };
}

function createPorts(runtime, actor) {
  const fusion = {};
  Object.defineProperties(fusion, {
    items: { get: () => runtime.state.game.融合区物品 },
    result: {
      get: () => runtime.state.game.融合结果,
      set: (value) => {
        runtime.state.game.融合结果 = value;
      },
    },
    goldQuantities: { get: () => runtime.state.game.fusionGoldQuantities },
  });

  const ports = {
    actor,
    fusion,
    types: {
      get gold() {
        return runtime.types.金币;
      },
    },
    data: {
      get maxStack() {
        return runtime.data.最大堆叠数;
      },
    },
    network: {
      get online() {
        return runtime.state.network.联机模式;
      },
    },
    get session() {
      return runtime.session;
    },
    get document() {
      return runtime.platform.document;
    },
    legacyReceiver: runtime.compat.thisValue(undefined),
    get schedule() {
      return runtime.platform.setTimeout;
    },
    get notify() {
      return runtime.rules.notifications.显示通知;
    },
    get animate() {
      return runtime.rules.effects.创建并播放物品移动动画;
    },
    get cloneItem() {
      return runtime.rules.cloning.克隆物品;
    },
    get collectItem() {
      return runtime.rules.inventory.尝试收集物品;
    },
    collectGoldWithReceipt(item) {
      requireLocalActor(runtime, actor);
      return withItemCollectionReceipt(actor, item, () =>
        runtime.rules.inventory.尝试收集物品.call(void 0, item, true, actor),
      );
    },
    refreshRecipe: () => runtime.rules.fusion.检查融合配方.call(void 0, actor, ports.execution),
    refreshWindow: (_actor) => renderFusionWindow(actor, ports),
    get refreshInventory() {
      return runtime.rules.inventory.更新背包显示;
    },
    get refreshEquipment() {
      return runtime.rules.equipment.更新装备显示;
    },
    // Actor-bound items (the torch) require their actor when unequipped; the same resolver as the
    // equipment and inventory adapters appends it only to registered callbacks.
    getUnequip: (item) => getLocalPlayerItemActorCallback(runtime, actor, item, '取消装备'),
    remove: (_actor, index) => removeFusionItem(actor, ports, index),
    beginWindowRender: () => beginNetworkFusionWindowRender(runtime),
    bindRemove: (_actor, index) => captureNetworkFusionAction(runtime, 'remove', { index }),
    bindExecute: () => captureNetworkFusionAction(runtime, 'execute', {}),
    renderAuthorityPreview: () => renderNetworkFusionPreview(runtime),
    execute: (selected = actor, execution = ports.execution) => {
      requireLocalActor(runtime, selected);
      return runtime.rules.fusion.执行融合.call(void 0, selected, execution);
    },
    get commandLine() {
      return runtime.state.game.命令行模式开启;
    },
    get gsapAvailable() {
      return typeof runtime.platform.optionalGlobal('gsap') !== 'undefined';
    },
  };
  ports.execution = createExecutionPorts(runtime, actor, ports);
  return ports;
}

function getPorts(runtime, actor) {
  requireLocalActor(runtime, actor);
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, new WeakMap());
  const actors = portsByRuntime.get(runtime);
  if (!actors.has(actor)) actors.set(actor, createPorts(runtime, actor));
  return actors.get(actor);
}

function runStaging(runtime, actor, operation, ...args) {
  requireLocalActor(runtime, actor);
  const kind = { addToFusion: 'add', removeFromFusion: 'remove', clearFusion: 'remove' }[operation];
  if (kind) {
    const network = requestNetworkFusion(
      runtime,
      kind,
      operation === 'addToFusion'
        ? { item: args[0] }
        : operation === 'clearFusion'
          ? { all: true }
          : { index: args[0] },
    );
    if (network !== null) return network;
  }
  const ports = getPorts(runtime, actor);
  switch (operation) {
    case 'addToFusion':
      return addFusionItem(actor, ports, ...args);
    case 'removeFromFusion':
      return removeFusionItem(actor, ports, ...args);
    case 'clearFusion':
      return clearFusionArea(actor, ports, ...args);
    case 'updateFusionWindow':
      return renderFusionWindow(actor, ports);
    default:
      throw new TypeError('Unknown fusion staging operation: ' + String(operation));
  }
}

/** Install actor-aware staging capabilities while retaining legacy public names. */
export function installLocalFusionStaging(runtime) {
  if (installedRuntimes.has(runtime)) return;
  installedRuntimes.add(runtime);
  registerLocalFusionStagingAdapter(runtime, (operation, ...args) =>
    runLocalFusionStaging(runtime, operation, ...args),
  );
  for (const operation of ['addToFusion', 'removeFromFusion', 'clearFusion', 'updateFusionWindow']) {
    registerActorCraftingImplementation(runtime, operation, (actor, ...args) =>
      runStaging(runtime, actor, operation, ...args),
    );
  }
  registerActorCraftingImplementation(runtime, 'checkFusionRecipe', (actor) => {
    requireLocalActor(runtime, actor);
    if (renderNetworkFusionPreview(runtime)) return true;
    return callLocalCraftingImplementation(
      runtime,
      'checkFusionRecipe',
      actor,
      getPorts(runtime, actor).execution,
    );
  });
  registerActorCraftingImplementation(runtime, 'executeFusion', (actor) => {
    requireLocalActor(runtime, actor);
    const network = requestNetworkFusion(runtime, 'execute');
    if (network !== null) return network;
    const ports = getPorts(runtime, actor);
    return callLocalCraftingImplementation(runtime, 'executeFusion', actor, ports.execution);
  });
}

export function runLocalFusionStaging(runtime, operation, ...args) {
  return runStaging(runtime, getLocalActor(runtime), operation, ...args);
}

export function runActorFusionStaging(runtime, actor, operation, ...args) {
  return runStaging(runtime, actor, operation, ...args);
}
