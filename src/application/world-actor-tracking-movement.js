import {
  findMonsterEscape,
  findMonsterPath,
  findMonsterTargetPath,
} from '../features/monsters/navigation.js';
import { findAStarPath } from '../features/world/pathfinding.js';
import { getNativeThornContact } from './world-actor-seed-contact.js';
import { createTargetDistanceMap } from '../world/target-distance.js';
import { runMonsterMovementTurn } from '../features/monsters/movement-turn.js';
import {
  checkMonsterMovementFeasibility,
  isMonsterPositionValid,
  planMonsterMovement,
} from '../features/monsters/movement-planning.js';
import { settleMonsterStep, slideMonsterAcrossIce } from '../features/monsters/movement-settlement.js';
import { restoreMonsterBackground, saveMonsterPositionType } from '../world/monster-occupancy.js';
import { moveMonsterOnGrid } from '../world/monster-movement.js';
import { moveMonsterRandomly } from '../features/monsters/random-movement.js';
import { consumeMonsterMovementStatus } from '../features/monsters/status-movement.js';
import { tryMonsterPotion } from '../features/monsters/potion-use.js';
import { tryMonsterEscape } from '../features/monsters/fleeing.js';
import { evadeDangerousMonsterBomb } from '../features/monsters/bomb-evasion.js';
import { processMonsterTerrainEffect } from '../features/monsters/terrain-effects.js';
import { getWorldActorNavigation } from './world-actor-targeting.js';
import { runtimeDateNow } from './runtime-clock.js';

/** Same native movement rules, with the owner's exploration/status/navigation and a captured
 * world. No local player's distance map, room protection, tracking counter or presentation ports.
 */
export function createWorldOwnedMonsterMovement(runtime, missile, lifetime, check, Status) {
  const actor = lifetime.actor,
    state = runtime.state.world;
  const guarded =
    (fn) =>
    (...args) => {
      check();
      const result = fn(...args);
      check();
      return result;
    };
  const getters = (entries, wrap = guarded) =>
    Object.defineProperties(
      {},
      Object.fromEntries(
        Object.entries(entries).map(([key, fn]) => [key, { get: wrap(fn), enumerable: true }]),
      ),
    );
  const worldFields = {
    dungeon: () => lifetime.dungeon,
    monsterStatuses: () => lifetime.statuses,
    size: () => state.地牢大小,
    dungeonSize: () => state.地牢大小,
    roomMap: () => state.房间地图,
    rooms: () => state.房间列表,
    visitedRooms: () => actor.visitedRooms,
    gameStatus: () => runtime.state.game.游戏状态,
  };
  const dataFields = {
    cellTypes: () => runtime.data.单元格类型,
    environments: () => runtime.data.环境类型,
  };
  const typeFields = {
    placedObstacle: () => runtime.types.已放置的障碍物,
    obsidian: () => runtime.types.黑曜石,
    smoke: () => runtime.types.烟雾,
  };
  const world = getters(worldFields),
    data = getters(dataFields),
    types = getters(typeFields);
  // Pure navigation probes validate on entry/return and around every effectful callback.
  // Reading their captured grid and live metadata is not itself a state commit. Avoid a full
  // actor/world check for every repeated port read on every BFS edge. These are live getters,
  // not cached terrain, room sets, class values, query results, or a cross-turn validation lease.
  // Mutating movement/terrain/placement below continue to use the individually guarded ports.
  const readOnly = (fn) => fn;
  const queryWorld = getters(worldFields, readOnly),
    queryData = getters(dataFields, readOnly),
    queryTypes = getters(typeFields, readOnly);
  // The native chase query has two writes in addition to computing a path. Validate before
  // committing either one, including after a distance-cell getter or numeric coercion ran.
  // This facade never enters an ownership selector; callbacks stay bound to the real actor.
  const queryActor = {
    get position() {
      return actor.position;
    },
    get distanceMap() {
      return actor.distanceMap;
    },
    set distanceMap(value) {
      check();
      actor.distanceMap = value;
      check();
    },
    get visitedRooms() {
      return actor.visitedRooms;
    },
    get trackingMonsterCount() {
      return actor.trackingMonsterCount;
    },
    set trackingMonsterCount(value) {
      check();
      actor.trackingMonsterCount = value;
      check();
    },
  };
  const navigation = getWorldActorNavigation(runtime, actor);
  const planPorts = {
    world,
    data,
    types,
    effects: {
      getMovementDirection: () => guarded((...args) => runtime.rules.pathfinding.获取移动方向(...args)),
    },
  };
  const queryPlanPorts = { ...planPorts, world: queryWorld, data: queryData, types: queryTypes };
  const canMove = guarded((...args) => checkMonsterMovementFeasibility(missile, ...args, queryPlanPorts));
  const isValid = guarded(
    (x, y) =>
      Number.isSafeInteger(x) &&
      Number.isSafeInteger(y) &&
      x >= 0 &&
      y >= 0 &&
      x < queryWorld.size &&
      y < queryWorld.size &&
      isMonsterPositionValid(missile, x, y, queryPlanPorts),
  );
  const pathPorts = {
    world: queryWorld,
    data: queryData,
    types: queryTypes,
    effects: {
      getDistanceMap: () =>
        guarded((x, y) =>
          createTargetDistanceMap(x, y, { world: queryWorld, data: queryData, types: queryTypes }),
        ),
      getMoveDirection: () => guarded((...args) => runtime.rules.geometry.getMoveDirection(...args)),
      getCanMove: () => guarded(navigation.canMove),
      getPositionValid: () => isValid,
    },
  };
  const path = guarded((x, y) => findMonsterPath(queryActor, missile, x, y, pathPorts));
  const escape = guarded((x, y, range) => findMonsterEscape(queryActor, missile, x, y, range, pathPorts));
  const effect = guarded((...args) => runtime.rules.effects.计划显示格子特效(...args));
  const noLog = () => {};
  const random = guarded(() => runtime.state.game.prng());
  const now = guarded(() => runtimeDateNow(runtime));
  const positionPorts = {
    world: {
      getCell: guarded((y, x) => lifetime.dungeon[y][x]),
      getMonsterAnimations: guarded(() => state.怪物动画状态),
    },
    data: { getItemCellType: () => data.cellTypes.物品, getMonsterCellType: () => data.cellTypes.怪物 },
  };
  const restoreBackground = guarded((target) => restoreMonsterBackground(target, positionPorts));
  const savePosition = guarded((target, x, y) => saveMonsterPositionType(target, x, y, positionPorts));
  const terrainPorts = {
    getNativeThornContact: (bush, monster) => getNativeThornContact(runtime, bush, monster),
    world,
    data: getters({
      environments: () => runtime.data.环境类型,
      effectColorIds: () => runtime.data.效果颜色编号映射,
      effectNameIds: () => runtime.data.效果名称编号映射,
    }),
    types: getters({
      redBlueSwitch: () => runtime.types.红蓝开关,
      greenPurpleSwitch: () => runtime.types.绿紫开关,
      fireItem: () => runtime.types.火焰物品,
      thornBush: () => runtime.types.荆棘丛,
      statusEffect: () => Status,
    }),
    random: { getPrng: () => random },
    effects: {
      getAddLog: () => noLog,
      getPotionWaterEffect: () => guarded((...args) => runtime.rules.environment.触发药水水域效果(...args)),
    },
  };
  const terrainEffect = guarded((target) => processMonsterTerrainEffect(target, terrainPorts));
  const settlePorts = {
    world: {
      ...world,
      moveMonster: guarded((target, oldX, oldY, x, y, after) =>
        moveMonsterOnGrid(
          target,
          oldX,
          oldY,
          x,
          y,
          {
            getWorld: guarded(() => state),
            getCellTypes: () => data.cellTypes,
            getNow: now,
            restoreBackground,
            savePosition,
          },
          after,
        ),
      ),
    },
    data,
    movement: { isPossible: guarded(navigation.canMove) },
    effects: {
      getPositionValidity: () => isValid,
      getPlanCellEffects: () => effect,
      getGenerateWalls: () => guarded(() => runtime.rules.rooms.生成墙壁()),
      isJar: (item) => item instanceof runtime.types.罐子,
      isJarBroken: (item) => item.自定义数据.get('已破碎'),
      getBreakJar: (jar) => guarded((target) => jar.破碎并释放内容(target)),
      isArchmage: (target) => target instanceof runtime.types.大魔法师,
      getHealthBar: (target) => guarded(() => target.绘制血条()),
      getTerrainEffect: (target) => guarded(() => terrainEffect(target)),
    },
  };
  const randomMove = guarded(() =>
    moveMonsterRandomly(missile, {
      ...positionPorts,
      restoreBackground,
      savePosition,
      terrainEffect,
      movement: { getFeasibility: () => guarded(navigation.canMove) },
      placement: { getAvailability: () => isValid },
      random,
      getNow: now,
    }),
  );
  const statusPorts = {
    world: getters({ weather: () => state.当前天气效果 }),
    effects: {
      getDamage: () => guarded((amount, source) => missile.受伤(amount, source)),
      getFearOrigin: () => actor.position,
      getEscapeTarget: () => escape,
      getPath: () => path,
      getRandomMovement: () => randomMove,
      getHealthBar: () => guarded(() => missile.绘制血条()),
    },
  };
  const view = getters({
    animationEnabled: () => runtime.state.render.切换动画,
    iconMap: () => runtime.state.render.图标映射,
    cameraDisplaySize: () => runtime.state.render.相机显示边长,
  });
  const effects = {
    getLog: () => noLog,
    getPlanCellEffects: () => effect,
    getHealthBar: (target) => guarded(() => target.绘制血条()),
  };
  const targetPath = guarded((x, y) =>
    findMonsterTargetPath(missile, x, y, {
      pathfinding: {
        getAStarPath: () =>
          guarded((...args) =>
            findAStarPath(
              {
                world: queryWorld,
                cellTypes: { wall: data.cellTypes.墙壁, lockedDoor: data.cellTypes.上锁的门 },
                geometry: {
                  getMoveDirection: guarded((...points) =>
                    runtime.rules.geometry.getMoveDirection(...points),
                  ),
                },
                portals: {
                  canMoveAdjacent: guarded((...points) => runtime.rules.portals.快速检查相邻移动(...points)),
                },
              },
              ...args,
            ),
          ),
      },
    }),
  );
  const fleeing = {
    world,
    random,
    types: { isTrap: (item) => item instanceof runtime.types.陷阱基类 },
    effects,
    monster: { getTargetPath: () => targetPath, getEscapeTarget: () => escape },
  };
  const evade = guarded(() =>
    evadeDangerousMonsterBomb(actor, missile, {
      actor,
      world: { getTimers: guarded(() => state.所有计时器) },
      effects: {
        isBomb: (_actor, timer) => timer instanceof runtime.types.炸弹,
        getBombSource: (_actor, timer) => timer.自定义数据.get('来源'),
        getExplosionRadius: (_actor, timer) => timer.自定义数据.get('爆炸范围'),
        getEscapeTarget: () => escape,
        getPath: () => path,
        getLog: () => noLog,
      },
    }),
  );
  const movementPorts = {
    world,
    data,
    view,
    effects,
    random,
    game: getters({
      status: () => runtime.state.game.游戏状态,
      isCustomLevel: () => runtime.state.game.是否是自定义关卡,
    }),
    types: { isBombMonster: (target) => target instanceof runtime.types.炸弹怪物 },
    target: { body: () => actor },
    monster: {
      getTryPotion: () => guarded(() => tryMonsterPotion(actor, missile, { world, view, effects })),
      getTryEscape: () => guarded(() => tryMonsterEscape(actor, missile, fleeing)),
      getEvadeBomb: () => evade,
      getPlanMovement: () => guarded(() => planMonsterMovement(missile, planPorts, { canMove, isValid })),
    },
    movement: {
      consumeStatus: (_actor, target, status, rate) =>
        consumeMonsterMovementStatus(target, status, rate, () => ({ actor, ports: statusPorts })),
      slideOnIce: guarded((target, destination, dx, dy) =>
        slideMonsterAcrossIce(target, destination, dx, dy, settlePorts),
      ),
      settleStep: guarded((target, oldX, oldY, destination) =>
        settleMonsterStep(target, oldX, oldY, destination, settlePorts),
      ),
    },
  };
  return {
    path,
    escape,
    targetPath,
    terrain: terrainEffect,
    randomMove,
    restore: () => restoreBackground(missile),
    save: (x, y) => savePosition(missile, x, y),
    canMove,
    isValid,
    plan: guarded(() => planMonsterMovement(missile, planPorts, { canMove, isValid })),
    move: guarded(() => runMonsterMovementTurn(actor, missile, movementPorts)),
  };
}

export { createWorldOwnedMonsterMovement as createWorldTrackingWindMovement };
