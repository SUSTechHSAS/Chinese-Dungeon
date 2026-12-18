import { runtimeDateNow } from './runtime-clock.js';
import { getLocalReachableDungeonCells } from './pathfinding.js';
import { getLocalMonsterTargetingScope } from './monster-targeting.js';

import { bindLocalCellReset } from './cell-reset.js';
import { pickMonsterSkill } from '../features/monsters/skill-pool.js';
import { resolvePetCombatContext } from './pet-combat.js';
import {
  resolveMonsterSkillSource,
  resolveMonsterSkillTarget,
  standsOnActorBody,
} from '../features/monsters/skill-target.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor } from './actor-rules.js';
import { isWorldActorPresent, isWorldActorPetPresent } from './world-actor-presence.js';
import { captureMonsterActorTarget, isMonsterActorTargetable } from './monster-target-lifecycle.js';
import { guardMonsterDamagePorts } from './monster-damage-guard.js';
import { getWorldThroneExecutionScope } from './world-final-ending.js';
import { getItemPlacementPorts } from './item-placement.js';
import { runActorInventoryOperation } from './player-items.js';
import { resetCell } from '../features/world/cell-reset.js';
import { isPositionAvailable, placeItemInCell, placeItemInRoom } from '../features/world/item-placement.js';
import { placeGiant, placeMonsterInCell, placeMonsterInRoom } from '../features/world/monster-placement.js';
import { findNearbyPlacement } from '../world/nearby-placement.js';
import { createNativeThroneAreaPorts } from './monster-throne-area-ports.js';
import {
  installChaosRiftCountdown,
  pruneChaosRiftTimers,
} from '../features/monsters/chaos-rift-lifecycle.js';

const localPorts = new WeakMap();

function liveSelectors(runtime, entries) {
  const selectors = {};
  for (const [name, select] of Object.entries(entries)) {
    Object.defineProperty(selectors, name, { enumerable: true, get: () => select(runtime) });
  }
  return selectors;
}

function liveWorldFields(runtime, names) {
  const fields = {};
  for (const name of names) {
    Object.defineProperty(fields, name, {
      enumerable: true,
      get: () => runtime.state.world[name],
      set: (value) => {
        runtime.state.world[name] = value;
      },
    });
  }
  return fields;
}

/** Reuse the original placement/reset rules with this live physical body, never the observer. */
function createNativeThronePlacement(runtime, actor, execution) {
  const check = () => execution.assert();
  let itemPorts;
  const available = (x, y, considerPlayer, ignoreMonsters) => {
    check();
    if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y)) return false;
    const bodiesBlock = considerPlayer === undefined || Boolean(considerPlayer);
    for (const body of runtime.players.list()) {
      if (body === actor || !isWorldActorPresent(runtime, body)) continue;
      if (bodiesBlock && body.position.x === x && body.position.y === y) return false;
      if (
        body.activePets.some(
          (pet) => isWorldActorPetPresent(runtime, body, pet) && pet.x === x && pet.y === y,
        )
      )
        return false;
    }
    const result = isPositionAvailable(actor, itemPorts, x, y, considerPlayer, ignoreMonsters);
    check();
    return result;
  };
  // The shared selectors retain no actor. Each native assembly wraps them in this source's scope.
  itemPorts = guardMonsterDamagePorts(
    {
      ...getItemPlacementPorts(runtime),
      legacyReceiver: undefined,
      rules: { getPositionAvailable: () => available },
    },
    check,
  );
  let monsterPorts;
  const monsterCell = (monster, x, y) => placeMonsterInCell(monster, x, y, monsterPorts);
  const giantCell = (monster, x, y) => placeGiant(monster, x, y, monsterPorts);
  monsterPorts = guardMonsterDamagePorts(
    {
      legacyReceiver: undefined,
      world: liveSelectors(runtime, {
        size: (current) => current.state.world.地牢大小,
        dungeon: (current) => current.state.world.地牢,
        roomMap: (current) => current.state.world.房间地图,
        monsters: (current) => current.state.world.所有怪物,
      }),
      data: liveSelectors(runtime, {
        itemCellType: (current) => current.data.单元格类型.物品,
        monsterCellType: (current) => current.data.单元格类型.怪物,
      }),
      types: liveSelectors(runtime, { giantMonster: (current) => current.types.巨人怪物 }),
      placement: {
        getPositionAvailable: () => available,
        getPlaceMonsterInCell: () => monsterCell,
        getPlaceGiant: () => giantCell,
      },
      presentation: { getDraw: () => runtime.rules.renderer.绘制 },
      random: () => Reflect.apply(runtime.state.game.prng, undefined, []),
      console: Object.fromEntries(
        ['log', 'warn', 'error'].map((name) => [
          name,
          (...args) => Reflect.apply(runtime.platform.console[name], runtime.platform.console, args),
        ]),
      ),
    },
    check,
  );
  const resetPorts = guardMonsterDamagePorts(
    {
      getCell: (_actor, x, y) => runtime.state.world.地牢[y]?.[x],
      hasInventoryItem: (selected, id) => selected === actor && actor.inventory.has(id),
      getDestroyItem: () => (id, direct, selected) => {
        if (selected !== actor) throw new TypeError('Native throne reset received another inventory owner');
        return runActorInventoryOperation(runtime, actor, 'destroyItem', id, direct);
      },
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
    },
    check,
  );
  return guardMonsterDamagePorts(
    {
      available,
      monsterAvailable: (x, y, ignoreMonsters) => available(x, y, true, ignoreMonsters),
      monsterCell,
      monsterRoom: (monster, room) => placeMonsterInRoom(monster, room, monsterPorts),
      itemCell: (item, x, y, type = runtime.data.单元格类型.物品, disableGlow, ignoreMonsters) =>
        placeItemInCell(itemPorts, item, x, y, type, disableGlow, ignoreMonsters),
      itemRoom: (item, room, type = runtime.data.单元格类型.物品, disableGlow, showEffect, ignoreMonsters) =>
        placeItemInRoom(itemPorts, item, room, type, disableGlow, showEffect, ignoreMonsters),
      reset: (x, y, refreshWalls = true) => resetCell(actor, x, y, refreshWalls, resetPorts),
      nearby: (x, y) =>
        findNearbyPlacement({
          getOrigin: () => {
            check();
            return { x, y };
          },
          getSize: () => {
            check();
            return runtime.state.world.地牢大小;
          },
          isAvailable: available,
        }),
      console: monsterPorts.console,
    },
    check,
  );
}

function createThronePorts(runtime, actor, monster = null, execution = null) {
  const requireActor = (selectedActor) => {
    execution?.assert();
    if (selectedActor !== actor) {
      throw new TypeError(
        execution
          ? 'Native throne guardian capability requires its selected actor'
          : 'Throne guardian capability requires this runtime local actor',
      );
    }
  };
  const requireParticipant = (selectedActor) => {
    execution?.assert();
    if (execution) {
      if (!isWorldActor(runtime, selectedActor))
        throw new TypeError('Native throne target requires a current physical actor');
    } else requireActor(selectedActor);
  };
  const skillTargets = new Set();
  const targetIdentityCurrent = (target) =>
    isWorldActor(runtime, target.actor) &&
    target.actor.position === target.position &&
    target.actor.activePets === target.pets;
  const targetCurrent = (target) => targetIdentityCurrent(target) && target.current();
  const targeting = execution
    ? {
        actor,
        get actors() {
          execution.assert();
          return runtime.players.list();
        },
        ports: {
          canTargetActor: (target) => isMonsterActorTargetable(runtime, target),
          effects: {
            getRandom: () => {
              execution.assert();
              return runtime.state.game.prng;
            },
          },
        },
      }
    : getLocalMonsterTargetingScope(runtime);
  const nativePlacement = execution ? createNativeThronePlacement(runtime, actor, execution) : null;
  const world = liveWorldFields(runtime, [
    '当前层数',
    '地牢',
    '地牢大小',
    '房间地图',
    '房间列表',
    '所有怪物',
    '所有计时器',
    '怪物动画状态',
    '怪物池',
  ]);
  Object.assign(world, {
    getFinalRoom: () => runtime.state.world.房间列表[runtime.state.world.房间列表.length - 1],
    getCell: (y, x) => runtime.state.world.地牢[y]?.[x],
    removeFirstTimerForItem(uniqueId) {
      const timers = runtime.state.world.所有计时器;
      const index = timers.findIndex((timer) => timer.唯一标识 === uniqueId);
      if (index !== -1) timers.splice(index, 1);
    },
    removeMonster(monster) {
      runtime.state.world.所有怪物 = runtime.state.world.所有怪物.filter((entry) => entry !== monster);
      pruneChaosRiftTimers(runtime.state.world);
    },
  });
  const random = liveSelectors(runtime, {
    prng: (current) => current.state.game.prng,
  });
  random.next = () => runtime.state.game.prng.call(void 0);
  const types = liveSelectors(runtime, {
    挑战石碑: (current) => current.types.挑战石碑,
    皇家守卫: (current) => current.types.皇家守卫,
    墓碑: (current) => current.types.墓碑,
    火焰物品: (current) => current.types.火焰物品,
    毒液物品: (current) => current.types.毒液物品,
    炸弹: (current) => current.types.炸弹,
    移动弹幕: (current) => current.types.移动弹幕,
    远射陷阱: (current) => current.types.远射陷阱,
  });
  Object.assign(types, {
    isWeapon: (source) => source instanceof runtime.types.武器类,
    isPet: (source) => source instanceof runtime.types.宠物,
    createTrophy: () =>
      execution
        ? execution.createTrophy(() => new runtime.types.奖杯物品({}))
        : new runtime.types.奖杯物品({}),
  });
  const placement = liveSelectors(runtime, {
    位置是否可用: (current) => nativePlacement?.available ?? current.rules.placement.位置是否可用,
    怪物位置是否可用: (current) => nativePlacement?.monsterAvailable ?? current.rules.placement.位置是否可用,
    放置怪物到单元格: (current) => nativePlacement?.monsterCell ?? current.rules.placement.放置怪物到单元格,
    重置单元格: (current) => nativePlacement?.reset ?? bindLocalCellReset(current, actor),
    放置怪物到房间: (current) => nativePlacement?.monsterRoom ?? current.rules.placement.放置怪物到房间,
    放置物品到单元格: (current) => nativePlacement?.itemCell ?? current.rules.placement.放置物品到单元格,
  });
  placement.placeTrophy = (trophy, room) =>
    execution
      ? execution.placeTrophy(trophy, room, () => nativePlacement.itemRoom(trophy, room))
      : runtime.rules.placement.放置物品到房间.call(void 0, trophy, room);
  const notifications = liveSelectors(runtime, {
    显示通知: (current) => current.rules.notifications.显示通知,
    添加日志: (current) => current.rules.notifications.添加日志,
  });
  notifications.show = (...args) => runtime.rules.notifications.显示通知.call(void 0, ...args);
  notifications.log = (...args) => runtime.rules.notifications.添加日志.call(void 0, ...args);
  const scheduler = liveSelectors(runtime, {
    setTimeout: (current) =>
      execution
        ? (callback, delay, ...args) => {
            if (typeof callback !== 'function')
              throw new TypeError('Native throne timer requires a callback');
            return execution.schedule(
              function (...callbackArgs) {
                // A skill may target a different body than its acting/damage owner. Retiring
                // that target also retires this continuation without touching the new body.
                if ([...skillTargets].some((target) => !targetCurrent(target))) return undefined;
                execution.assert();
                return Reflect.apply(callback, this, callbackArgs);
              },
              delay,
              ...args,
            );
          }
        : current.platform.setTimeout,
  });
  scheduler.now = () => runtimeDateNow(runtime);

  const ports = {
    actor,
    rifts: {
      arm(rift) {
        requireActor(actor);
        if (
          Object.getPrototypeOf(rift) !== runtime.types.远射陷阱?.prototype ||
          rift.基础生命值 !== 1 ||
          rift.攻击冷却 !== 1 ||
          rift.掉落概率 !== 0
        )
          throw new TypeError('Chaos rift requires the original ranged-trap monster');
        return installChaosRiftCountdown(rift, {
          getWorld: () => runtime.state.world,
          floor: runtime.state.world.当前层数,
          dungeon: runtime.state.world.地牢,
        });
      },
    },
    area: execution
      ? {
          createPorts(selectedActor, sourceMonster) {
            requireActor(selectedActor);
            if (sourceMonster !== monster) throw new TypeError('Throne area source changed');
            return createNativeThroneAreaPorts(
              runtime,
              actor,
              monster,
              execution.captureAreaScope(),
              nativePlacement.available,
            );
          },
        }
      : undefined,
    world,
    random,
    data: liveSelectors(runtime, {
      单元格类型: (current) => current.data.单元格类型,
      怪物状态: (current) => current.data.怪物状态,
    }),
    types,
    pathfinding: liveSelectors(runtime, {
      获取直线路径: (current) => current.rules.pathfinding.获取直线路径,
      广度优先搜索路径: (current) => current.rules.pathfinding.广度优先搜索路径,
      reachable: (current) => (x, y, distance) => getLocalReachableDungeonCells(current, x, y, distance),
    }),
    placement,
    display: liveSelectors(runtime, {
      计划显示格子特效: (current) => current.rules.effects.计划显示格子特效,
    }),
    notifications,
    generation: liveSelectors(runtime, {
      寻找可放置位置: (current) => nativePlacement?.nearby ?? current.rules.generation.寻找可放置位置,
    }),
    rooms: liveSelectors(runtime, {
      生成墙壁: (current) => current.rules.rooms.生成墙壁,
    }),
    camera: liveSelectors(runtime, {
      更新视口: (current) => current.rules.camera.更新视口,
    }),
    renderer: liveSelectors(runtime, {
      绘制: (current) => current.rules.renderer.绘制,
    }),
    movement: liveSelectors(runtime, {
      检查移动可行性: (current) => current.rules.movement.检查移动可行性,
    }),
    scheduler,
    diagnostics: liveSelectors(runtime, {
      console: (current) => nativePlacement?.console ?? current.platform.console,
    }),
    target: {
      captureActor: (target) => captureMonsterActorTarget(runtime, target),
      resolve(selectedActor, targetMonster) {
        requireActor(selectedActor);
        if (execution && targetMonster !== monster)
          throw new TypeError('Native throne target changed its qualified source');
        const target = resolveMonsterSkillTarget(targeting, targetMonster);
        if (!target) return null;
        if (execution) {
          const targetActor = target.actor,
            position = target.position,
            pets = target.pets;
          const captured = {
            actor: targetActor,
            position,
            pets,
            current: captureMonsterActorTarget(runtime, targetActor),
          };
          const checkTarget = () => {
            requireParticipant(targetActor);
            if (!targetIdentityCurrent(captured))
              throw new TypeError('Native throne target body changed during its skill');
          };
          checkTarget();
          skillTargets.add(captured);
          return Object.defineProperties(
            {},
            Object.fromEntries(
              Object.entries({ actor: targetActor, position, pets }).map(([key, value]) => [
                key,
                {
                  enumerable: true,
                  get() {
                    checkTarget();
                    return value;
                  },
                },
              ]),
            ),
          );
        }
        return target;
      },
    },
    skills: {
      pick(selectedActor, candidates) {
        requireActor(selectedActor);
        return pickMonsterSkill(targeting, candidates);
      },
    },
    player: {
      // The target may be another player's body in this world (application/world-actors.js).
      setPosition(selectedActor, targetActor, x, y) {
        requireActor(selectedActor);
        if (targetActor !== selectedActor && !isWorldActor(runtime, targetActor)) {
          throw new TypeError('Throne guardian knockback requires an actor-owned position capability');
        }
        if (!isMonsterActorTargetable(runtime, targetActor)) return false;
        targetActor.position.x = x;
        targetActor.position.y = y;
      },
      /** Every player body except `target` (the local player included when it is not the target). */
      relocateCollapseBody(selectedActor, body, x, y) {
        requireActor(selectedActor);
        if (!isWorldActor(runtime, body) || !isWorldActorPresent(runtime, body)) return false;
        body.position.x = x;
        body.position.y = y;
        return true;
      },
      otherBodies(selectedActor, target) {
        requireActor(selectedActor);
        return (runtime.players?.list() ?? []).filter(
          (body) => body !== target && isWorldActorPresent(runtime, body),
        );
      },
      resolveDamageSource(selectedActor, source) {
        requireActor(selectedActor);
        return execution ? actor : (resolveMonsterSkillSource(targeting, source)?.actor ?? null);
      },
      standsOnActorBody(selectedActor, source) {
        requireActor(selectedActor);
        return standsOnActorBody(targeting, source);
      },
      isActorBodySource(selectedActor, source) {
        requireActor(selectedActor);
        if (source === '玩家' || source === selectedActor.position) return true;
        return Boolean(
          source &&
            typeof source === 'object' &&
            runtime.players
              ?.list()
              .some((body) => isMonsterActorTargetable(runtime, body) && body.position === source),
        );
      },
    },
    effects: {
      getPlayerDamage(selectedActor) {
        requireActor(selectedActor);
        if (execution)
          return function (...args) {
            requireParticipant(args[2]);
            const result = Reflect.apply(runtime.rules.combat.伤害玩家, this, args);
            execution.assert();
            return result;
          };
        return runtime.rules.combat.伤害玩家;
      },
      getPlayerLanding(selectedActor) {
        requireActor(selectedActor);
        if (execution)
          return function (...args) {
            requireParticipant(args[4]);
            const result = Reflect.apply(runtime.rules.turns.处理玩家着陆效果, this, args);
            execution.assert();
            return result;
          };
        return runtime.rules.turns.处理玩家着陆效果;
      },
      getDamagePet(selectedActor, pet) {
        requireParticipant(selectedActor);
        const petScope = resolvePetCombatContext(pet, runtime);
        if (petScope.actor !== selectedActor) {
          throw new TypeError('Throne guardian pet target has no matching actor capability');
        }
        const receiveDamage = petScope.ports.effects.getDamagePet(selectedActor, pet);
        if (execution)
          return function (...args) {
            requireParticipant(selectedActor);
            if (this !== pet || resolvePetCombatContext(pet, runtime).actor !== selectedActor)
              throw new TypeError('Native throne pet target changed owner');
            const result = Reflect.apply(receiveDamage, pet, args);
            execution.assert();
            return result;
          };
        return receiveDamage;
      },
    },
    game: {
      mode: () => runtime.state.game.游戏状态,
    },
  };
  return execution ? guardMonsterDamagePorts(ports, () => execution.assert()) : ports;
}

/** Local compatibility stays cached; native calls require a fresh, qualified living-source scope. */
export function getLocalMonsterThronePorts(runtime, actor, monster = null) {
  if (runtime.players?.localIsObserver === true) {
    if (!isWorldActor(runtime, actor))
      throw new TypeError('Native throne guardian operation requires a current physical actor');
    const execution = getWorldThroneExecutionScope(runtime, actor, monster);
    if (!execution) throw new TypeError('Native throne guardian source is unavailable');
    execution.assert();
    return createThronePorts(runtime, actor, monster, execution);
  }
  if (!localPorts.has(runtime)) localPorts.set(runtime, createThronePorts(runtime, getLocalActor(runtime)));
  const ports = localPorts.get(runtime);
  if (actor !== ports.actor) {
    throw new TypeError('Throne guardian operation requires an explicit local actor');
  }
  return ports;
}
