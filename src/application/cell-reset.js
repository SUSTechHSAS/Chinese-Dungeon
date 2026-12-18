import { resetCell } from '../features/world/cell-reset.js';

import { isPlayerContext } from '../features/player/context.js';
import { getLocalActor } from './actor-directory.js';

const portsByRuntime = new WeakMap();

export const id = 'application/cell-reset';

function localActor(runtime, actor) {
  const local = getLocalActor(runtime);
  if (actor == null) return local;
  if (actor !== local) throw new TypeError('Cell reset only has the existing local-player capability');
  return actor;
}

/** Capture the same local-only reset rule selected by the existing editor/world caller. */
export function bindLocalCellReset(runtime, actor) {
  const targetActor = localActor(runtime, actor);
  const reset = runtime.rules.placement.重置单元格;
  return (...args) => Reflect.apply(reset, void 0, [...args, targetActor]);
}

function createPorts(runtime) {
  return {
    getCell: (_actor, x, y) => runtime.state.world.地牢[y]?.[x],
    hasInventoryItem: (actor, id) => actor.inventory.has(id),
    getDestroyItem: () => runtime.rules.inventory.处理销毁物品,
    getTimers: () => runtime.state.world.所有计时器,
    setTimers: (_actor, timers) => {
      runtime.state.world.所有计时器 = timers;
    },
    getPortals: () => runtime.state.world.所有传送门,
    setPortals: (_actor, portals) => {
      runtime.state.world.所有传送门 = portals;
    },
    isCentipede: (_actor, monster) => monster instanceof runtime.types.蜈蚣怪物,
    isCentipedePart: (_actor, monster) => monster instanceof runtime.types.蜈蚣部位,
    getBodyParts: (_actor, monster) => monster?.身体部位,
    getCentipedeParent: (_actor, monster) => monster.主体,
    removeCentipedePart: (_actor, part) => part.移除自身(true),
    removeEntity: (_actor, entity) => entity.移除自身(),
    removeOptionalEntity: (_actor, entity) => entity?.移除自身(),
    getMonsters: () => runtime.state.world.所有怪物,
    setMonsters: (_actor, monsters) => {
      runtime.state.world.所有怪物 = monsters;
    },
    getDoorInstances: () => runtime.state.world.门实例列表,
    getRooms: () => runtime.state.world.房间列表,
    getWallType: () => runtime.data.单元格类型.墙壁,
    getColorCount: () => runtime.data.颜色表.length,
    getGenerateWalls: () => runtime.rules.rooms.生成墙壁,
    getRender: () => runtime.rules.renderer.绘制,
  };
}

function ports(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function install($game) {
  // Original statement 972; keeps the legacy rule name and selects only its local actor.
  $game.defineFunction('重置单元格', function 重置单元格(横坐标, 纵坐标, 刷新墙壁 = true, actor = null) {
    const actorUsesRefreshSlot = actor == null && isPlayerContext(刷新墙壁);
    const targetActor = localActor($game, actorUsesRefreshSlot ? 刷新墙壁 : actor);
    return resetCell(targetActor, 横坐标, 纵坐标, actorUsesRefreshSlot ? true : 刷新墙壁, ports($game));
  });
}
