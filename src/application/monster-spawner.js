import { isPositionAvailableWithActor } from './item-placement.js';

import { trySpawnMonsterSpawner, updateMonsterSpawnerCountdown } from '../features/world/monster-spawner.js';
import { getLocalActor } from './actor-directory.js';
import { runWorldTimer } from './world-timer-context.js';
import { advanceHostSpawner, spawnHostEntities } from '../features/world/host-spawner.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  const actor = getLocalActor(runtime);
  const assertActor = (selectedActor) => {
    if (selectedActor == null) throw new TypeError('Monster spawner requires an explicit actor');
    if (selectedActor !== actor) throw new TypeError('Monster spawner requires this runtime local actor');
  };
  const world = {};
  for (const [name, key] of [
    ['monsters', '所有怪物'],
    ['timers', '所有计时器'],
  ])
    Object.defineProperty(world, name, { get: () => runtime.state.world[key] });

  const types = {};
  for (const [name, key] of [
    ['monster', '怪物'],
    ['item', '物品'],
    ['patrolMonster', '巡逻怪物'],
    ['bomb', '炸弹'],
  ])
    Object.defineProperty(types, name, { get: () => runtime.types[key] });

  return {
    actor,
    world,
    data: {
      get activeMonsterState() {
        return runtime.data.怪物状态.活跃;
      },
    },
    types,
    registry: {
      get constructors() {
        return runtime.registry.constructors;
      },
    },
    placement: {
      isAvailable(selectedActor, ...args) {
        assertActor(selectedActor);
        return isPositionAvailableWithActor(runtime, selectedActor, ...args);
      },
      placeItem(item, x, y) {
        return Reflect.apply(runtime.rules.placement.放置物品到单元格, void 0, [item, x, y]);
      },
      placeMonster(monster, x, y) {
        return Reflect.apply(runtime.rules.placement.放置怪物到单元格, void 0, [monster, x, y]);
      },
    },
    effects: {
      useBomb(bomb, x, y) {
        return Reflect.apply(bomb.使用, bomb, [false, x, y]);
      },
    },
    random() {
      return Reflect.apply(runtime.state.game.prng, undefined, []);
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

function hostPorts(runtime, context, base) {
  const fields = {
    radius: '生成半径',
    count: '生成数量',
    limit: '生成上限',
    interval: '生成间隔',
    active: '是否激活',
    bomb: '是否生成点燃的炸弹',
    direction: '巡逻方向',
    name: '生成物类名',
  };
  const config = Object.fromEntries(
    Object.entries(fields).map(([name, key]) => [name, context.data.get(key)]),
  );
  config.enhanced = context.dungeon[context.y][context.x].关联物品.强化;
  config.Constructor = runtime.registry.constructors[config.name];
  const current = () =>
    context.current() &&
    Object.entries(fields).every(([name, key]) => context.data.get(key) === config[name]) &&
    context.dungeon[context.y][context.x].关联物品.强化 === config.enhanced &&
    (config.bomb || runtime.registry.constructors[config.name] === config.Constructor);
  const isLive = (instance) => {
    if (!instance || !context.current()) return false;
    const cell = context.dungeon[instance.y]?.[instance.x];
    if (instance instanceof base.types.monster)
      return cell?.关联怪物 === instance && context.world.所有怪物.includes(instance);
    return instance instanceof base.types.item && cell?.关联物品 === instance;
  };
  const isAvailable = (x, y) => current() && base.placement.isAvailable(base.actor, x, y, true);
  return {
    config,
    current,
    isLive,
    isAvailable,
    types: base.types,
    activeState: base.data.activeMonsterState,
    random: () => (current() ? base.random() : NaN),
    canPlace(instance, x, y) {
      if (!isAvailable(x, y)) return false;
      if (instance instanceof base.types.monster) return true;
      return instance instanceof base.types.item && !context.dungeon[y][x].关联物品;
    },
    discardUnplaced(instance) {
      if (!context.current() || isLive(instance)) return;
      if (instance instanceof base.types.item && context.world.所有计时器.includes(instance))
        context.world.所有计时器 = context.world.所有计时器.filter((entry) => entry !== instance);
      if (instance instanceof base.types.monster && context.world.所有怪物.includes(instance))
        context.world.所有怪物 = context.world.所有怪物.filter((entry) => entry !== instance);
    },
    placeItem: (...args) => base.placement.placeItem(...args),
    placeMonster: (...args) => base.placement.placeMonster(...args),
    useBomb: (...args) => (current() ? base.effects.useBomb(...args) : false),
  };
}

function runSpawner(runtime, actor, spawner, hostRun, legacyRun) {
  const base = getPorts(runtime);
  if (actor == null) throw new TypeError('Monster spawner requires an explicit actor');
  if (actor !== base.actor) throw new TypeError('Monster spawner requires this runtime local actor');
  return runWorldTimer(runtime, spawner, (context) =>
    context ? hostRun(spawner, hostPorts(runtime, context, base)) : legacyRun(actor, spawner, base),
  );
}

export function updateMonsterSpawnerForRuntime(runtime, actor, spawner) {
  return runSpawner(runtime, actor, spawner, advanceHostSpawner, updateMonsterSpawnerCountdown);
}

export function trySpawnMonsterSpawnerForRuntime(runtime, actor, spawner) {
  return runSpawner(runtime, actor, spawner, spawnHostEntities, trySpawnMonsterSpawner);
}
