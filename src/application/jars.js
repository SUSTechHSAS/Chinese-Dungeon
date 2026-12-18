import { breakJarAndReleaseContents, decideJarContents } from '../features/items/jars.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor } from './actor-rules.js';
import { resolveWorldActorDialogueJarPorts } from './world-actor-dialogue-jars.js';

export const id = 'application/jars';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  const world = {};
  Object.defineProperties(world, {
    dungeon: { get: () => runtime.state.world.地牢 },
    dungeonSize: { get: () => runtime.state.world.地牢大小 },
    monsterPool: { get: () => runtime.state.world.怪物池 },
    itemPool: { get: () => runtime.state.world.物品池 },
  });

  const data = {};
  Object.defineProperties(data, {
    itemCellType: { get: () => runtime.data.单元格类型.物品 },
    colorPalette: { get: () => runtime.data.颜色表 },
    activeMonsterState: { get: () => runtime.data.怪物状态.活跃 },
  });

  const actor = {
    getInventoryCapability(selectedActor) {
      if (isWorldActor(runtime, selectedActor))
        return {
          has: (itemId) => selectedActor.inventory.has(itemId),
          delete: (itemId) => selectedActor.inventory.delete(itemId),
          refresh: () => undefined,
        };
      if (selectedActor !== getLocalActor(runtime)) {
        throw new TypeError('Jar inventory mutation requires this runtime local actor');
      }
      return {
        has: (itemId) => selectedActor.inventory.has(itemId),
        delete: (itemId) => selectedActor.inventory.delete(itemId),
        refresh: () => runtime.rules.inventory.更新背包显示.call(void 0),
      };
    },
  };

  return {
    world,
    data,
    actor,
    random: () => runtime.state.game.prng.call(void 0),
    spawning: {
      weightedRandomChoice: (...args) => Reflect.apply(runtime.rules.spawning.加权随机选择, void 0, args),
    },
    registry: {
      get constructors() {
        return runtime.registry.constructors;
      },
    },
    placement: {
      isAvailable: (...args) => Reflect.apply(runtime.rules.placement.位置是否可用, void 0, args),
      placeMonster: (...args) => Reflect.apply(runtime.rules.placement.放置怪物到单元格, void 0, args),
      placeItem: (...args) => Reflect.apply(runtime.rules.placement.放置物品到单元格, void 0, args),
    },
    notifications: {
      display: (...args) => Reflect.apply(runtime.rules.notifications.显示通知, void 0, args),
      addLog: (...args) => Reflect.apply(runtime.rules.notifications.添加日志, void 0, args),
    },
    effects: {
      planCellEffects: (...args) => Reflect.apply(runtime.rules.effects.计划显示格子特效, void 0, args),
      draw: () => Reflect.apply(runtime.rules.renderer.绘制, void 0, []),
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function decideJarContentsAtCurrentFloor(runtime, jar) {
  const layer = runtime.state.world.当前层数 ?? 0;
  return Reflect.apply(jar.决定罐子内容, jar, [layer]);
}

export function decideJarContentsForRuntime(runtime, jar, layer) {
  const base = getPorts(runtime);
  const ports = resolveWorldActorDialogueJarPorts(runtime, jar, null, base) ?? base;
  return decideJarContents(jar, layer, ports);
}

export function breakJarForRuntime(runtime, jar, triggeringMonster = null, actor = null) {
  const base = getPorts(runtime);
  const ports = resolveWorldActorDialogueJarPorts(runtime, jar, actor, base, true) ?? base;
  return breakJarAndReleaseContents(jar, triggeringMonster, actor, ports);
}
