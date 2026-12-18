import { runtimeDateNow } from './runtime-clock.js';
import { prepareWindBombMove } from './world-actor-bombs.js';

import { processWindEffect, tryMoveWindInstance } from '../features/weather/wind.js';
import { getLocalActor } from './actor-directory.js';
import { hasOtherPlayers, isWorldActor, presentPlayerBodies as playerBodies } from './actor-rules.js';
import { getWorldFloorEpoch } from './world-floor-lifetime.js';

const localPorts = new WeakMap();

function getPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const world = {};
    Object.defineProperties(world, {
      dungeon: { get: () => runtime.state.world.地牢 },
      dungeonSize: { get: () => runtime.state.world.地牢大小 },
      visitedRooms: { get: () => runtime.state.world.已访问房间 },
      roomMap: { get: () => runtime.state.world.房间地图 },
      allMonsters: { get: () => runtime.state.world.所有怪物 },
      monsterAnimations: { get: () => runtime.state.world.怪物动画状态 },
    });
    const data = {};
    Object.defineProperties(data, {
      cellTypes: { get: () => runtime.data.单元格类型 },
      colors: { get: () => runtime.data.颜色表 },
      windProbability: { get: () => runtime.data.大风吹动概率 },
      monsterStatuses: { get: () => runtime.data.怪物状态 },
    });
    const types = {};
    Object.defineProperties(types, {
      item: { get: () => runtime.types.物品 },
      fireItem: { get: () => runtime.types.火焰物品 },
      gasTrap: { get: () => runtime.types.隐形毒气陷阱 },
      monster: { get: () => runtime.types.怪物 },
    });
    const render = {};
    Object.defineProperties(render, {
      cameraX: { get: () => runtime.state.render.当前相机X },
      cameraY: { get: () => runtime.state.render.当前相机Y },
      cameraViewSize: { get: () => runtime.state.render.相机显示边长 },
    });
    const game = {};
    game.random = () => runtime.state.game.prng.call(void 0);

    localPorts.set(runtime, {
      get localIsObserver() {
        return runtime.players?.localIsObserver === true;
      },
      world,
      data,
      types,
      render,
      game,
      movement: {
        getStraightLineFeasibility: () => runtime.rules.movement.检查直线移动可行性,
      },
      weather: {
        getTryMoveInstance: () => runtime.rules.weather.尝试执行吹动,
      },
      notifications: {
        getAddLog: () => runtime.rules.notifications.添加日志,
      },
      effects: {
        getProcessPlayerLanding: () => runtime.rules.turns.处理玩家着陆效果,
        getUpdateObjectIndicators: () => runtime.rules.indicators.更新物体指示器,
        prepareItemMove: (item, x, y, nx, ny) => prepareWindBombMove(runtime, item, x, y, nx, ny),
      },
      platform: {
        getConsole: () => runtime.platform.console,
      },
      getNow: () => runtimeDateNow(runtime),
      getWindViewports: () => {
        if (runtime.players?.localIsObserver !== true) return null;
        const size = runtime.state.world.地牢大小,
          viewSize = runtime.state.render.相机显示边长,
          half = Math.floor(viewSize / 2),
          limit = Math.max(0, size - viewSize);
        return playerBodies(runtime)
          .filter((body) => body.attributes.当前生命值 > 0)
          .map((body) => {
            const startX = Math.max(0, Math.min(body.position.x - half, limit)),
              startY = Math.max(0, Math.min(body.position.y - half, limit));
            return {
              startX,
              startY,
              endX: Math.min(size - 1, startX + viewSize + 1),
              endY: Math.min(size - 1, startY + viewSize + 1),
              visitedRooms: body.visitedRooms,
            };
          });
      },
      captureWindLifetime: () => {
        if (runtime.players?.localIsObserver !== true) return null;
        const state = runtime.state,
          world = state.world,
          dungeon = world.地牢,
          epoch = getWorldFloorEpoch(runtime);
        return () =>
          !runtime.disposed &&
          runtime.state === state &&
          runtime.state.world === world &&
          world.地牢 === dungeon &&
          getWorldFloorEpoch(runtime) === epoch;
      },
      otherPlayers: () => {
        if (!hasOtherPlayers(runtime)) return [];
        const local = getLocalActor(runtime);
        return playerBodies(runtime).filter(
          (body) =>
            body !== local && (runtime.players?.localIsObserver !== true || body.attributes.当前生命值 > 0),
        );
      },
      playerAt: (x, y, except) =>
        playerBodies(runtime).some(
          (body) => body !== except && body.position.x === x && body.position.y === y,
        ),
      canBlowPlayer: (body) =>
        runtime.players?.localIsObserver !== true ||
        (!runtime.disposed && isWorldActor(runtime, body) && body.attributes.当前生命值 > 0),
    });
  }
  return localPorts.get(runtime);
}

export function tryMoveLocalWindInstance(runtime, instance, movePlan, executed, windX, windY) {
  return tryMoveWindInstance(instance, movePlan, executed, windX, windY, getPorts(runtime));
}

export function processLocalWindEffect(runtime) {
  const actor = getLocalActor(runtime);
  return processWindEffect(actor, getPorts(runtime));
}
