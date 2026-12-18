import { getLocalActorScope, getLocalActor } from './actor-directory.js';
import { getActiveEquipment } from '../features/player/equipment-query.js';
import { spendEnergy } from '../features/player/actor-resources.js';
import { victimAtCell } from '../features/world/effect-victim.js';
import { assertItemOwner, getItemOwner, invokeOwnedItem } from '../features/items/ownership.js';
import { runActorInventoryOperation } from './player-items.js';
import { assertRuleActor, isWorldActor } from './actor-rules.js';
import { resolveWeaponScope } from './weapon-domain.js';
import { createWorldElementalWandPorts } from './world-actor-elemental.js';
import {
  conductThunderWandLightning,
  electrifyLightningChainWater,
  findLightningChainTarget,
  useFrostWand,
  useLightningChainWand,
  useThunderWand,
} from '../features/items/elemental-wands.js';

const localPorts = new WeakMap();

export function getElementalWandPorts(runtime, actor, item) {
  assertRuleActor(runtime, actor, 'Elemental wand');
  assertItemOwner(actor, item);
  if (!isWorldActor(runtime, actor)) return getLocalElementalWandPorts(runtime);
  const scope = resolveWeaponScope(item, runtime);
  if (scope.actor !== actor || getItemOwner(item) !== actor)
    throw new TypeError('Elemental wand requires its owned actor scope');
  return createWorldElementalWandPorts(runtime, scope);
}

/** Legacy public helpers omit actor; a bound world weapon may only continue a registered scope. */
export function getElementalWandHelperPorts(runtime, item, actor) {
  return getElementalWandPorts(runtime, actor ?? getLocalActor(runtime), item);
}

export function getElementalWandWeaponMethods(runtime, name) {
  const portsFor = (scope) =>
    isWorldActor(runtime, scope.actor)
      ? createWorldElementalWandPorts(runtime, scope)
      : getElementalWandPorts(runtime, scope.actor, scope.item);
  const use = { 冰霜法杖: useFrostWand, 闪电链法杖: useLightningChainWand, 雷电法杖: useThunderWand }[name];
  const methods = {
    使用: (scope, targets, paths, user) =>
      use(scope.actor, scope.item, targets, paths, user ?? scope.actor.position, portsFor(scope)),
  };
  if (name === '闪电链法杖') {
    methods.电击水面 = (scope, x, y, damage) =>
      electrifyLightningChainWater(scope.actor, scope.item, x, y, damage, portsFor(scope));
    methods.寻找下一个弹射目标 = (scope, current, hit) =>
      findLightningChainTarget(scope.item, current, hit, portsFor(scope));
  } else if (name === '雷电法杖')
    methods.传导雷电 = (scope, x, y, damage, processed) =>
      conductThunderWandLightning(scope.item, x, y, damage, processed, portsFor(scope));
  return methods;
}

/** Local-only assembly for the three built-in elemental wand workflows. */
export function getLocalElementalWandPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const actor = getLocalActor(runtime);
    const requireActor = (selectedActor) => {
      if (selectedActor !== actor) throw new TypeError('Elemental wand requires this runtime local actor');
    };
    const world = {};
    for (const [name, key] of [
      ['dungeon', '地牢'],
      ['timers', '所有计时器'],
    ]) {
      Object.defineProperty(world, name, {
        get: () => runtime.state.world[key],
        set: (value) => (runtime.state.world[key] = value),
      });
    }
    Object.defineProperty(world, 'dungeonSize', { get: () => runtime.state.world.地牢大小 });

    const data = {
      get water() {
        return runtime.data.环境类型.水;
      },
      get bloodWater() {
        return runtime.data.环境类型.血水;
      },
      get ice() {
        return runtime.data.环境类型.冰;
      },
      get bloodIce() {
        return runtime.data.环境类型.血冰;
      },
      get itemCellType() {
        return runtime.data.单元格类型.物品;
      },
      get colorTableLength() {
        return runtime.data.颜色表.length;
      },
      get activeMonsterState() {
        return runtime.data.怪物状态.活跃;
      },
      get copperMaterial() {
        return runtime.data.材质.铜质;
      },
      get effectColors() {
        return runtime.data.效果颜色编号映射;
      },
      get effectNames() {
        return runtime.data.效果名称编号映射;
      },
    };

    const types = {
      getMonsterType: () => runtime.types.怪物,
      getAltarType: () => runtime.types.祭坛类,
      getBombType: () => runtime.types.炸弹,
      getFireType: () => runtime.types.火焰物品,
      createItem: (configuration) => new runtime.types.物品(configuration),
      createFireItem: (configuration) => new runtime.types.火焰物品(configuration),
      createStatusEffect: (...args) => new runtime.types.状态效果(...args),
      createPlayerStatusEffect(
        selectedActor,
        type,
        color,
        icon,
        duration,
        remainingTurns = null,
        source = null,
        strength = 1,
      ) {
        requireActor(selectedActor);
        return new runtime.types.状态效果(
          type,
          color,
          icon,
          duration,
          remainingTurns,
          source,
          selectedActor,
          strength,
        );
      },
    };

    const effects = {
      checkLineOfSight: (...args) => runtime.rules.pathfinding.检查视线.call(void 0, ...args),
      findPath: (...args) => runtime.rules.pathfinding.广度优先搜索路径.call(void 0, ...args),
      getStraightPath: (...args) => runtime.rules.pathfinding.获取直线路径.call(void 0, ...args),
      random: () => runtime.state.game.prng.call(void 0),
      addLog: (...args) => runtime.rules.notifications.添加日志.call(void 0, ...args),
      notify: (...args) => runtime.rules.notifications.显示通知.call(void 0, ...args),
      getNotify: (selectedActor) => (requireActor(selectedActor), runtime.rules.notifications.显示通知),
      planCellEffects: (...args) => runtime.rules.effects.计划显示格子特效.call(void 0, ...args),
      setTimeout: (callback, delay) => runtime.platform.setTimeout.call(void 0, callback, delay),
      render: () => runtime.rules.renderer.绘制.call(void 0),
      refreshEquipment: () => runtime.rules.equipment.更新装备显示.call(void 0),
      getDestroyItem: (selectedActor) => {
        requireActor(selectedActor);
        return (id, direct) => {
          requireActor(selectedActor);
          return runActorInventoryOperation(runtime, selectedActor, 'destroyItem', id, direct);
        };
      },
      isPositionAvailable: (...args) => runtime.rules.placement.位置是否可用.call(void 0, ...args),
      placeItem: (...args) => runtime.rules.placement.放置物品到单元格.call(void 0, ...args),
      getActiveEquipment: (selectedActor) => (requireActor(selectedActor), getActiveEquipment(actor)),
      spendEnergy: (selectedActor, amount) => {
        requireActor(selectedActor);
        return spendEnergy(actor, amount, false, {
          getInfiniteEnergy: () => runtime.state.editor.调试无限能量,
          getInitialEnergy: () => runtime.state.game.自定义全局设置.初始能量值,
          getRefreshEquipment: () => runtime.rules.equipment.更新装备显示,
          getNotify: () => runtime.rules.notifications.显示通知,
        });
      },
      getActorAtCell: (selectedActor, x, y) => {
        requireActor(selectedActor);
        return victimAtCell(getLocalActorScope(runtime).actors, x, y);
      },
      damageActor: (selectedActor, victim, amount, kind) => {
        requireActor(selectedActor);
        return runtime.rules.combat.伤害玩家.call(void 0, amount, kind, victim);
      },
      triggerEnchantments: (selectedActor, item, targets) => {
        requireActor(selectedActor);
        const method = item.触发通用附魔;
        return invokeOwnedItem(selectedActor, item, method, [targets]);
      },
      isBuiltInLightningWaterHelper: (item, method) => {
        const Type = runtime.types.闪电链法杖;
        return typeof Type === 'function' && item instanceof Type && method === Type.prototype.电击水面;
      },
      isBuiltInThunderConductionHelper: (item, method) => {
        const Type = runtime.types.雷电法杖;
        return typeof Type === 'function' && item instanceof Type && method === Type.prototype.传导雷电;
      },
    };

    localPorts.set(runtime, { actor, world, data, types, effects });
  }
  return localPorts.get(runtime);
}
