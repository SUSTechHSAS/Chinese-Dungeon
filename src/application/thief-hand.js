import { runActorInventoryOperation } from './player-items.js';
import { assertItemOwner } from '../features/items/ownership.js';
import { spendEnergy } from '../features/player/actor-resources.js';
import { removeMerchant } from '../features/world/merchant-presence.js';
import { getLocalActor } from './actor-directory.js';
import { assertRuleActor, isWorldActor } from './actor-rules.js';
import { createWorldThiefHandPorts } from './world-actor-thief-hand.js';

const localPorts = new WeakMap();

function requireActor(expected, actor) {
  if (actor !== expected) throw new TypeError('Thief hand requires this runtime local actor');
}

function createPorts(runtime, actor, overrides) {
  const selected =
    (fn) =>
    (owner, ...args) => {
      requireActor(actor, owner);
      return fn(...args);
    };
  const world = {
    getSize: selected(() => runtime.state.world.地牢大小),
    getCell: selected((y, x) => runtime.state.world.地牢[y]?.[x]),
    getCurrentFloor: selected(() => runtime.state.world.当前层数),
    quickLine: selected((x1, y1, x2, y2, range) =>
      runtime.rules.pathfinding.快速直线检查.call(void 0, x1, y1, x2, y2, range),
    ),
    isPositionAvailable: selected((x, y, includeMonsters) =>
      runtime.rules.placement.位置是否可用.call(void 0, x, y, includeMonsters),
    ),
    removeMerchant: selected((merchant, manner) =>
      removeMerchant(merchant, manner, {
        world: { getCell: (y, x) => runtime.state.world.地牢[y]?.[x] },
        data: { itemCellType: runtime.data.单元格类型.物品 },
        effects: {
          getLog: () => runtime.rules.notifications.添加日志,
          getDraw: () => runtime.rules.renderer.绘制,
        },
      }),
    ),
  };
  const types = {};
  for (const [name, key] of [
    ['monster', '怪物'],
    ['merchant', '神秘商人'],
    ['gambler', '赌徒'],
    ['gold', '金币'],
    ['thief', '盗贼怪物'],
    ['archmage', '大魔法师'],
    ['minotaur', '米诺陶'],
    ['tombstone', '墓碑'],
    ['throneGuardian', '王座守护者'],
    ['royalGuard', '皇家守卫'],
    ['resurrectedMonster', '复活怪物'],
    ['giant', '巨人怪物'],
    ['trackingWindMissile', '追踪风弹弹头'],
    ['centipedePart', '蜈蚣部位'],
    ['centipede', '蜈蚣怪物'],
  ])
    types[name] = runtime.types[key];
  types.statusEffect = (owner) => (requireActor(actor, owner), runtime.types.状态效果);

  const effects = {
    getSpendEnergy: (owner) => {
      requireActor(actor, owner);
      return (amount) =>
        spendEnergy(owner, amount, false, {
          getInfiniteEnergy: () => runtime.state.editor.调试无限能量,
          getInitialEnergy: () => runtime.state.game.自定义全局设置.初始能量值,
          getRefreshEquipment: () => runtime.rules.equipment.更新装备显示,
          getNotify: () => runtime.rules.notifications.显示通知,
        });
    },
    getRandom: (owner) => (requireActor(actor, owner), runtime.state.game.prng),
    getNotify: (owner) => (requireActor(actor, owner), runtime.rules.notifications.显示通知),
    getLog: (owner) => (requireActor(actor, owner), runtime.rules.notifications.添加日志),
    getRefreshEquipment: (owner) => (requireActor(actor, owner), runtime.rules.equipment.更新装备显示),
    getRefreshInventory: (owner) => (requireActor(actor, owner), runtime.rules.inventory.更新背包显示),
    getUnequipItem: (owner) => (item) => {
      requireActor(actor, owner);
      assertItemOwner(owner, item);
      const unequip = item.取消装备;
      assertItemOwner(owner, item);
      return Reflect.apply(unequip, item, []);
    },
    getDestroyItem: (owner) => (id, direct) => {
      requireActor(actor, owner);
      return runActorInventoryOperation(runtime, owner, 'destroyItem', id, direct);
    },
    getCollectItem: (owner) => (item, direct) => {
      requireActor(actor, owner);
      return runActorInventoryOperation(runtime, owner, 'collectItem', item, direct);
    },
    getPlaceItem: (owner) => (item, x, y) => {
      requireActor(actor, owner);
      return runtime.rules.placement.放置物品到单元格.call(void 0, item, x, y);
    },
    getPlaceMonster: (owner) => (monster, x, y) => {
      requireActor(actor, owner);
      return runtime.rules.placement.放置怪物到单元格.call(void 0, monster, x, y);
    },
    getDamagePlayer: (owner) => (amount, source, victim) => {
      requireActor(actor, owner);
      if (victim !== owner) throw new TypeError('Thief hand damage victim must be its explicit actor');
      return runtime.rules.combat.伤害玩家.call(void 0, amount, source, victim);
    },
    getPlanCellEffects:
      (owner) =>
      (...args) => {
        requireActor(actor, owner);
        return runtime.rules.effects.计划显示格子特效.call(void 0, ...args);
      },
    getItemDefinitions: (owner) => {
      requireActor(actor, owner);
      return runtime.rules.catalog.获取所有可用的定义;
    },
    getCreateItem: (owner) => (Type, configuration) => {
      requireActor(actor, owner);
      return new Type(configuration);
    },
    getCreateFireItem: (owner) => (configuration) => {
      requireActor(actor, owner);
      return new runtime.types.火焰物品(configuration);
    },
    getCloneItem: (owner) => (item) => {
      requireActor(actor, owner);
      return runtime.rules.cloning.克隆物品.call(void 0, item);
    },
    getMonsterDamage: (owner, monster) => {
      requireActor(actor, owner);
      return monster.受伤;
    },
    getCreateMonster: (owner) => (configuration) => {
      requireActor(actor, owner);
      return new runtime.types.怪物({
        ...configuration,
        掉落物: new runtime.types.金币({ 数量: 1 }),
      });
    },
  };
  const data = {
    activeMonsterState: runtime.data.怪物状态.活跃,
    getFireColor: (owner) => (
      requireActor(actor, owner),
      runtime.data.效果颜色编号映射[runtime.data.效果名称编号映射.火焰]
    ),
    getFireIcon: (owner) => (requireActor(actor, owner), runtime.state.render.图标映射.火焰),
    getItemCellType: () => runtime.data.单元格类型.物品,
  };
  const ports = {
    actor,
    world,
    types,
    data,
    effects,
    resources: {
      getInitialEnergy: (owner) => (requireActor(actor, owner), runtime.state.game.自定义全局设置.初始能量值),
    },
  };
  if (!overrides) return ports;
  return {
    ...ports,
    ...overrides,
    world: { ...ports.world, ...overrides.world },
    types: { ...ports.types, ...overrides.types },
    data: { ...ports.data, ...overrides.data },
    effects: { ...ports.effects, ...overrides.effects },
    resources: { ...ports.resources, ...overrides.resources },
  };
}

export function getThiefHandPorts(runtime, actor, scope) {
  assertRuleActor(runtime, actor, 'Thief hand');
  if (scope.actor !== actor) throw new TypeError('Thief hand requires its explicit weapon actor');
  return isWorldActor(runtime, actor)
    ? createWorldThiefHandPorts(runtime, scope, createPorts)
    : getLocalThiefHandPorts(runtime, actor);
}

/** This adapter assembles the existing single-player runtime only. */
export function getLocalThiefHandPorts(runtime, actor) {
  const local = getLocalActor(runtime);
  requireActor(local, actor);
  if (!localPorts.has(runtime)) localPorts.set(runtime, createPorts(runtime, local));
  return localPorts.get(runtime);
}
