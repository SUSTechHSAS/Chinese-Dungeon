import { getLocalPlayerItemUse } from './player-item-use.js';
import { useWarpGate } from '../features/items/warp-gate.js';
import { getLocalActor } from './actor-directory.js';

const portsByRuntime = new WeakMap();

function assertLocalActor(runtime, actor) {
  if (!actor) throw new TypeError('Warp-gate use requires an explicit actor');
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Warp-gate use requires this runtime local actor');
}

function createPorts(runtime) {
  const world = {};
  for (const [name, domain, key] of [
    ['dungeon', 'world', '地牢'],
    ['roomMap', 'world', '房间地图'],
    ['rooms', 'world', '房间列表'],
    ['visitedRooms', 'world', '已访问房间'],
    ['survivalChallenge', 'game', '生存挑战激活'],
  ]) {
    Object.defineProperty(world, name, { get: () => runtime.state[domain][key] });
  }
  for (const [name, key] of [
    ['moveQueue', 'moveQueue'],
    ['isAutoMoving', 'isAutoMoving'],
  ]) {
    Object.defineProperty(world, name, {
      get: () => runtime.state.game[key],
      set: (value) => {
        runtime.state.game[key] = value;
      },
    });
  }

  const cellTypes = {};
  Object.defineProperty(cellTypes, 'wall', { get: () => runtime.data.单元格类型.墙壁 });

  return {
    assertActor: (actor) => assertLocalActor(runtime, actor),
    world,
    data: { cellTypes },
    effects: {
      getConfirm: () => runtime.platform.confirm,
      getFailChallenge: () => runtime.rules.challenges.处理挑战失败,
      getNotify: () => runtime.rules.notifications.显示通知,
      getRandom: () => runtime.state.game.prng,
      getUpdateViewport: () => runtime.rules.camera.更新视口,
      getDraw: () => runtime.rules.renderer.绘制,
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

/** Select a registered local callback while leaving an instance override untouched. */
export function getWarpGateUseForRuntime(runtime, actor, portal) {
  assertLocalActor(runtime, actor);
  return getLocalPlayerItemUse(runtime, actor, portal);
}

export function useWarpGateForRuntime(runtime, portal, actor) {
  assertLocalActor(runtime, actor);
  return useWarpGate(actor, portal, getPorts(runtime));
}
