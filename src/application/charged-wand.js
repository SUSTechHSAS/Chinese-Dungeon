import { createRuntimeDateNowReader } from './runtime-clock.js';

import { runActorInventoryOperation } from './player-items.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor } from './actor-rules.js';
import { assertItemOwner } from '../features/items/ownership.js';
import { resolveWeaponScope } from './weapon-domain.js';
import { createWorldActorWeaponWorkflow } from './world-actor-weapon-workflow.js';
import { isRetiredWorldActorWeapon, trackWorldActorWeaponWork } from './world-actor-weapons.js';
import { callWeaponPort, invokeWeaponEffect } from '../features/combat/weapon-calls.js';
import { bindChargedWandPlant, createChargedWandLifetime } from './world-actor-charged-plants.js';
import { createChargedWandMonsterEffects } from './charged-wand-monsters.js';
import { isCompletedWorldActorDelayedContinuation } from './world-actor-delayed-weapons.js';
import { isWorldActorPresent } from './world-actor-presence.js';
import {
  executeChargedWandExplosion,
  scatterChargedWandMonsters,
  summonChargedWandPlants,
  unifyChargedWandMonsters,
  useChargedWand,
} from '../features/items/charged-wand.js';

const localPorts = new WeakMap();

/** Local-only compatibility assembly for the charged wand's actor and world operations. */
export function getLocalChargedWandPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const actor = getLocalActor(runtime);
    const requireActor = (selectedActor) => {
      if (selectedActor !== actor) throw new TypeError('Charged wand requires this runtime local actor');
    };
    const world = {};
    for (const [name, key] of [
      ['dungeon', '地牢'],
      ['monsterAnimations', '怪物动画状态'],
      ['monsterStatuses', '怪物状态表'],
      ['monsters', '所有怪物'],
      ['timers', '所有计时器'],
    ])
      Object.defineProperty(world, name, {
        get: () => runtime.state.world[key],
        set: (value) => (runtime.state.world[key] = value),
      });
    Object.defineProperties(world, {
      dungeonSize: { get: () => runtime.state.world.地牢大小 },
      currentFloor: { get: () => runtime.state.world.当前层数 },
    });

    const data = {
      get monsterCellType() {
        return runtime.data.单元格类型.怪物;
      },
      get activeMonsterState() {
        return runtime.data.怪物状态.活跃;
      },
    };
    const types = {
      getPetType: (selectedActor) => (requireActor(selectedActor), runtime.types.宠物),
      getMagicRangedPlantType: (selectedActor) => (requireActor(selectedActor), runtime.types.魔力远射植物),
      getGoldType: (selectedActor) => (requireActor(selectedActor), runtime.types.金币),
      getThiefType: (selectedActor) => (requireActor(selectedActor), runtime.types.盗贼怪物),
      getMonsterType: (selectedActor) => (requireActor(selectedActor), runtime.types.怪物),
    };
    const effects = {
      getRandom: (selectedActor) => (requireActor(selectedActor), runtime.state.game.prng),
      getNotify: (selectedActor) => (requireActor(selectedActor), runtime.rules.notifications.显示通知),
      getLog: (selectedActor) => (requireActor(selectedActor), runtime.rules.notifications.添加日志),
      getPlanCellEffects: (selectedActor) => (
        requireActor(selectedActor),
        runtime.rules.effects.计划显示格子特效
      ),
      getPositionAvailable: (selectedActor) => (
        requireActor(selectedActor),
        runtime.rules.placement.位置是否可用
      ),
      getPlaceItem: (selectedActor) => (
        requireActor(selectedActor),
        runtime.rules.placement.放置物品到单元格
      ),
      getPlaceMonster: (selectedActor) => (
        requireActor(selectedActor),
        runtime.rules.placement.放置怪物到单元格
      ),
      getRender: (selectedActor) => (requireActor(selectedActor), runtime.rules.renderer.绘制),
      getNow: (selectedActor) => (requireActor(selectedActor), createRuntimeDateNowReader(runtime)),
      getRefreshEquipment: (selectedActor) => (
        requireActor(selectedActor),
        runtime.rules.equipment.更新装备显示
      ),
      getDestroyItem: (selectedActor) => (id, direct) => {
        requireActor(selectedActor);
        return runActorInventoryOperation(runtime, selectedActor, 'destroyItem', id, direct);
      },
      getCollectItem: (selectedActor) => (item, direct) => {
        requireActor(selectedActor);
        return runActorInventoryOperation(runtime, selectedActor, 'collectItem', item, direct);
      },
      getItemName: (selectedActor, item) => (requireActor(selectedActor), item.获取名称),
      invokeSkill: (selectedActor, item, name) => {
        requireActor(selectedActor);
        const Type = runtime.types.充能魔杖;
        const method = item[name];
        if (Type && item instanceof Type && method === Type.prototype[name])
          return Reflect.apply(method, item, [selectedActor]);
        return Reflect.apply(method, item, []);
      },
    };
    const resources = {
      getInfiniteEnergy: () => runtime.state.editor.调试无限能量,
      getInitialEnergy: () => runtime.state.game.自定义全局设置.初始能量值,
      getRefreshEquipment: () => runtime.rules.equipment.更新装备显示,
      getNotify: () => runtime.rules.notifications.显示通知,
    };
    localPorts.set(runtime, { actor, world, data, types, effects, resources });
  }
  return localPorts.get(runtime);
}

const strategies = {
  执行爆炸: (actor, item, ports) => executeChargedWandExplosion(actor, item, ports),
  召唤植物: (actor, item, ports) => summonChargedWandPlants(actor, item, ports),
  大同: (actor, _item, ports) => unifyChargedWandMonsters(actor, ports),
  分散: (actor, _item, ports) => scatterChargedWandMonsters(actor, ports),
};

/** Public helpers and the random dispatch share one operation. Unknown overrides keep the
 * native zero-argument convention; they are never lent an actor or an execution scope. */
export function runChargedWandForRuntime(runtime, actor, item, method, targets, paths, user, execution) {
  execution?.check();
  const scope = isWorldActor(runtime, actor) ? (execution ?? resolveWeaponScope(item, runtime)) : null;
  if (
    scope &&
    (isRetiredWorldActorWeapon(runtime, actor, item, scope.ports) ||
      isCompletedWorldActorDelayedContinuation(runtime, scope))
  )
    return false;
  if (scope && scope.actor !== actor) throw new TypeError('Charged wand belongs to another actor');
  if (!scope && actor !== getLocalActor(runtime))
    throw new TypeError('Charged wand requires this runtime local actor');
  assertItemOwner(actor, item);
  const lifetime = createChargedWandLifetime(runtime, actor);
  const workflow = scope ? createWorldActorWeaponWorkflow(runtime, scope) : null;
  workflow?.scope.requireAvailable();
  const inventory = actor.inventory,
    data = item.自定义数据,
    id = item.唯一标识;
  const position = actor.position,
    originX = position.x,
    originY = position.y;
  const listed = inventory.get(id) === item;
  let retired = false;
  const localCurrent = () =>
    lifetime.current() &&
    actor.inventory === inventory &&
    item.自定义数据 === data &&
    (retired
      ? item.唯一标识 === null && ![...inventory.values()].includes(item)
      : item.唯一标识 === id && (!listed || inventory.get(id) === item));
  const current = () =>
    lifetime.current() &&
    actor.position === position &&
    position.x === originX &&
    position.y === originY &&
    (workflow ? workflow.current() : localCurrent());
  const expired = new TypeError('Charged wand operation lifetime changed');
  const check = () => {
    if (!current()) throw expired;
    workflow?.scope.check();
  };
  const call = (name, ...args) => {
    const owned = workflow.scope;
    return invokeWeaponEffect(owned, callWeaponPort(owned, owned.ports, name), args);
  };
  const base = scope ? null : getLocalChargedWandPorts(runtime);
  const requireActor = (selected) => {
    check();
    if (selected !== actor) throw new TypeError('Charged wand actor mismatch');
  };
  const effect = (localName, worldName) => (selected) => {
    requireActor(selected);
    return (...args) => {
      check();
      const result = scope
        ? call(worldName, ...args)
        : Reflect.apply(base.effects[localName](actor), undefined, args);
      check();
      return result;
    };
  };
  const records = new Map();
  const world = {};
  for (const [name, key] of [
    ['dungeon', '地牢'],
    ['dungeonSize', '地牢大小'],
    ['currentFloor', '当前层数'],
    ['monsters', '所有怪物'],
    ['monsterStatuses', '怪物状态表'],
    ['monsterAnimations', '怪物动画状态'],
    ['timers', '所有计时器'],
  ])
    Object.defineProperty(world, name, {
      get: () => {
        check();
        return lifetime.world[key];
      },
      set: (value) => {
        check();
        lifetime.world[key] = value;
      },
    });
  const types = {};
  for (const [name, key] of [
    ['getPetType', '宠物'],
    ['getMagicRangedPlantType', '魔力远射植物'],
    ['getGoldType', '金币'],
    ['getThiefType', '盗贼怪物'],
    ['getMonsterType', '怪物'],
  ])
    types[name] = (selected) => {
      requireActor(selected);
      return runtime.types[key];
    };
  const ports = {
    actor,
    world,
    types,
    check,
    data: { monsterCellType: runtime.data.单元格类型.怪物, activeMonsterState: runtime.data.怪物状态.活跃 },
    resources: base?.resources,
    getCooldown: () =>
      scope
        ? callWeaponPort(workflow.scope, workflow.scope.ports, 'getFinalWeaponCooldown', [item])
        : item.最终冷却回合,
    canStart(position) {
      check();
      if (scope && position !== actor.position)
        throw new TypeError('Charged wand origin belongs to another actor');
      const { x, y } = actor.position;
      return (
        Number.isSafeInteger(x) &&
        Number.isSafeInteger(y) &&
        x >= 0 &&
        y >= 0 &&
        x < lifetime.size &&
        y < lifetime.size &&
        Boolean(lifetime.dungeon[y]?.[x]) &&
        (actor.attributes.当前生命值 === undefined || actor.attributes.当前生命值 > 0) &&
        (actor.attributes.当前能量值 === undefined ||
          (Number.isFinite(actor.attributes.当前能量值) && actor.attributes.当前能量值 >= 0)) &&
        Number.isSafeInteger(item.堆叠数量) &&
        item.堆叠数量 > 0 &&
        Number.isFinite(data.get('耐久')) &&
        data.get('耐久') > 0 &&
        Number.isFinite(data.get('能量消耗')) &&
        data.get('能量消耗') >= 0 &&
        Number.isFinite(data.get('冷却剩余')) &&
        (!data.has('静默回合') || (Number.isFinite(data.get('静默回合')) && data.get('静默回合') <= 0))
      );
    },
    ...(scope ? { spendEnergy: (amount) => call('getSpendEnergy', amount) } : {}),
    monsters: createChargedWandMonsterEffects(runtime, lifetime, check),
    preparePlant(plant) {
      check();
      records.set(plant, bindChargedWandPlant(runtime, plant, lifetime));
    },
    registerPlant(plant) {
      check();
      records.get(plant).commit();
    },
    effects: {
      getRandom: effect('getRandom', 'getRandom'),
      getNotify: effect('getNotify', 'getNotify'),
      getLog: effect('getLog', 'getLog'),
      getPlanCellEffects: effect('getPlanCellEffects', 'getCellEffect'),
      getRender: effect('getRender', 'getDraw'),
      getRefreshEquipment: effect('getRefreshEquipment', 'getRefreshEquipment'),
      getCollectItem: effect('getCollectItem', 'getCollectItem'),
      getNow: () => createRuntimeDateNowReader(runtime),
      getPositionAvailable: (selected) => {
        requireActor(selected);
        return (x, y) => {
          check();
          if (
            !Number.isSafeInteger(x) ||
            !Number.isSafeInteger(y) ||
            x < 0 ||
            y < 0 ||
            x >= lifetime.size ||
            y >= lifetime.size ||
            runtime.players?.list().some(
              (body) => isWorldActorPresent(runtime, body) && body.position.x === x && body.position.y === y,
            )
          )
            return false;
          const result = runtime.rules.placement.位置是否可用(x, y, false);
          check();
          return result;
        };
      },
      getPlaceItem: (selected) => {
        requireActor(selected);
        return (...args) => {
          check();
          const result = runtime.rules.placement.放置物品到单元格(...args);
          check();
          return result;
        };
      },
      getDestroyItem: (selected) => {
        requireActor(selected);
        return (itemId, direct) => {
          check();
          const result = scope
            ? call('getDestroyItem', itemId, direct)
            : Reflect.apply(base.effects.getDestroyItem(actor), undefined, [itemId, direct]);
          if (
            !scope &&
            lifetime.current() &&
            itemId === id &&
            item.唯一标识 === null &&
            item.自定义数据 === data &&
            actor.inventory === inventory &&
            ![...inventory.values()].includes(item)
          )
            retired = true;
          check();
          return result;
        };
      },
      invokeSkill(selected, source, name) {
        requireActor(selected);
        const skill = source[name];
        check();
        const Type = runtime.types.充能魔杖;
        const result =
          Type && source instanceof Type && skill === Type.prototype[name]
            ? strategies[name](actor, source, ports)
            : Reflect.apply(skill, source, []);
        check();
        return result;
      },
    },
  };
  const release = scope ? trackWorldActorWeaponWork(item) : () => {};
  try {
    return method === '使用'
      ? useChargedWand(actor, item, targets, paths, user, ports)
      : strategies[method](actor, item, ports);
  } catch (error) {
    if (error !== expired && current()) throw error;
    return false;
  } finally {
    for (const record of records.values()) if (!record.committed || !lifetime.current()) record.finish();
    release();
  }
}

export function useChargedWandWithScope(runtime, scope, targets, paths, user) {
  return runChargedWandForRuntime(runtime, scope.actor, scope.item, '使用', targets, paths, user, scope);
}
