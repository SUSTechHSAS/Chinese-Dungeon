import { ActorDirectory } from '../core/player-directory.js';
import { canStep } from '../core/floor-model.js';
import { isWorldActor, itemDomainsFor } from './actor-rules.js';
import { buildLocalFloorModel } from './floor-model.js';
import { getItemPlacementPorts } from './item-placement.js';
import { isPositionAvailable } from '../features/world/item-placement.js';
import { planTeamRespawnPositions } from '../features/player/team-respawn-position.js';
import {
  prepareRespawningActorRecovery,
  finishRespawningActorRecovery,
  resetRetainedCooldowns,
} from '../features/player/actor-respawn.js';
import {
  captureStatusContainer,
  isCurrentStatusContainer,
  getStatusContext,
  retireActorStatusEffect,
  detachRetiredActorBodyStatus,
  ActorStatusEffect,
  isActorStatusActive,
} from '../features/player/actor-status-effect.js';
import { getItemOwner } from '../features/items/ownership.js';
import {
  captureWorldActorRespawnExploration,
  captureWorldActorRestartExploration,
} from './world-actor-exploration-lifetime.js';
import { captureWorldActorRespawnPets } from './world-actor-pets.js';
import { captureWorldActorRespawnScrolls } from './world-actor-scrolls.js';
import { captureWorldActorRespawnMercenaries } from './world-actor-mercenaries.js';
import { cancelWorldActorWeaponBurst } from './world-actor-weapons.js';
import { getWorldFloorEpoch, advanceWorldFloorEpoch } from './world-floor-lifetime.js';
import { finishWorldSurvivalStoneForActor } from './world-survival-stone.js';
import { createWorldActorProjectileContext } from './world-actor-projectiles.js';
import { failRoomChallenge } from '../features/challenges/lifecycle.js';
import {
  restoreSurvivalChallengeArea,
  awardSurvivalStoneRewards,
} from '../features/challenges/survival-stone.js';
import { refreshEerieRoomContents } from '../features/world/chess-room-session.js';
import { getVisibleRoomIds } from '../features/weather/generation.js';
import { getPlayerVisionRange } from '../features/rendering/lighting.js';
import { runActorInventoryOperation } from './player-items.js';
import { markLocalIlluminationStale } from './lighting.js';
import {
  createActorRespawnCapabilityProvider,
  registerRespawnCapabilityProvider,
} from './player-respawn-selectors.js';
import { isWorldTimerBusy } from './world-timer-context.js';
import { isWorldSwitchBusy } from './world-actor-switches.js';
import { isWorldObstacleBusy, hasActorObstaclePlacement } from './world-actor-obstacles.js';
import { isWorldBombBusy } from './world-actor-bombs.js';
import { isWorldConsumableBusy } from './world-actor-consumables.js';
import { isWorldSeedBusy } from './world-actor-seeds.js';
import { isWorldCleansingBusy, hasWorldActorCleansing } from './world-actor-cleansing-stone.js';
import { isWorldShrineBusy, hasWorldActorShrine } from './world-actor-shrine.js';
import { isWorldAltarBusy, hasWorldActorAltar, peekUnsettledWorldAltars } from './world-actor-altars.js';
import { isWorldSpringWaterBusy, hasUnsettledWorldSpringWater } from './world-actor-spring-water.js';
import { isWorldTradeBusy, hasWorldActorTrade } from './world-party-trade.js';
import { isWorldDialogueBusy, hasWorldActorDialogue } from './world-actor-dialogue.js';
import { isWorldTeamFloorBusy, hasWorldTeamFloorReward } from './world-team-floor-transition.js';
import { hasWorldUpgradePhase } from './world-actor-upgrade.js';
import { isWorldActorShopBusy, hasWorldActorShop } from './world-actor-shop.js';
import { isWorldActorFusionBusy, hasWorldActorFusion } from './world-actor-fusion.js';
import { isWorldActorRepairBusy, hasWorldActorRepair } from './world-actor-repair.js';
import { isWorldActorWishBusy, hasWorldActorWish } from './world-actor-wishing-well.js';
import { rebuildActorAttributes } from '../features/player/actor-attributes.js';
import { CLEANSING_PRICE_SOURCE } from '../features/items/cleansing-permanent-buffs.js';
import { UPGRADE_HISTORY } from '../features/player/bonus-summary.js';
import { captureWorldFishingNetStatusRenewal, isWorldFishingNetBusy } from './world-actor-fishing-net.js';
import { retireWorldActorAbsentInput } from './world-actor-departure.js';
import { recoverWorldActorFusion } from './world-actor-fusion.js';
import { retireWorldActorAltarRecovery } from './world-actor-altars.js';
import { retireWorldActorSpringWaterRecovery } from './world-actor-spring-water.js';

const plans = new WeakMap(),
  failures = new WeakMap(),
  executing = new WeakSet();
const noop = () => undefined;

/** Run on the host queue after unanimous consent. Old saves and interrupted interactions may
 * retain input/UI leases even though nobody can use them while downed. Retire those before
 * capturing the ordinary native respawn plan, preserving the real gear and permanent bonuses.
 */
export function settleWorldTeamRecoveryInputs(runtime, actors) {
  for (const actor of actors) {
    retireWorldActorAbsentInput(runtime, actor);
    recoverWorldActorFusion(runtime, actor);
    if (actor.attributes.当前生命值 <= 0) {
      retireWorldActorAltarRecovery(runtime, actor);
      retireWorldActorSpringWaterRecovery(runtime, actor);
    }
    if (actor.grappleTimer != null) runtime.platform.clearInterval(actor.grappleTimer);
    actor.grappleTimer = null;
    actor.isGrappling = false;
    actor.isTeleporting = false;
    actor.isPlacingObstacle = false;
    actor.itemTargetHandler = null;
    actor.isResting = false;
    actor.attributes.允许移动 = 0;
    const animation = actor.playerAnimation;
    animation.正在动画 = false;
    animation.视觉X = animation.目标逻辑X = actor.position.x;
    animation.视觉Y = animation.目标逻辑Y = actor.position.y;
  }
}
const directions = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];
const rejectedPhases = new Set(['地图编辑器', '胜利', '图鉴选择', '图鉴']);
const persistentRoots = [
  'position',
  'spawnPosition',
  'playerAnimation',
  'inventory',
  'equipment',
  'initialAttributes',
  'permanentBuffs',
  'visitedRooms',
  'revealedCells',
  'petStatuses',
  'activePets',
  'activeScrolls',
  'summons',
];
const pointInside = (point, size) =>
  Number.isSafeInteger(point?.x) &&
  Number.isSafeInteger(point?.y) &&
  point.x >= 0 &&
  point.y >= 0 &&
  point.x < size &&
  point.y < size;
const sameArray = (left, right) =>
  left.length === right.length && left.every((value, index) => value === right[index]);
const plainData = (value) =>
  value &&
  Object.getPrototypeOf(value) === Object.prototype &&
  Object.values(Object.getOwnPropertyDescriptors(value)).every((field) => Object.hasOwn(field, 'value'));
const fail = (code) => Object.assign(new Error(code), { code });
function reject(runtime, code) {
  failures.set(runtime, code);
  return null;
}

const sharedActivityChecks = [
  ['TEAM_RESPAWN_WORLD_TIMER_BUSY', isWorldTimerBusy],
  ['TEAM_RESPAWN_SWITCH_BUSY', isWorldSwitchBusy],
  ['TEAM_RESPAWN_OBSTACLE_BUSY', (runtime) => isWorldObstacleBusy(runtime)],
  ['TEAM_RESPAWN_BOMB_BUSY', (runtime) => isWorldBombBusy(runtime)],
  ['TEAM_RESPAWN_CONSUMABLE_BUSY', (runtime) => isWorldConsumableBusy(runtime)],
  ['TEAM_RESPAWN_SEED_BUSY', (runtime) => isWorldSeedBusy(runtime)],
  ['TEAM_RESPAWN_FISHING_NET_BUSY', isWorldFishingNetBusy],
  ['TEAM_RESPAWN_CLEANSING_BUSY', isWorldCleansingBusy],
  ['TEAM_RESPAWN_SHRINE_BUSY', isWorldShrineBusy],
  ['TEAM_RESPAWN_ALTAR_BUSY', isWorldAltarBusy],
  ['TEAM_RESPAWN_UNSETTLED_ALTAR', peekUnsettledWorldAltars],
  ['TEAM_RESPAWN_SPRING_WATER_BUSY', isWorldSpringWaterBusy],
  ['TEAM_RESPAWN_UNSETTLED_SPRING_WATER', hasUnsettledWorldSpringWater],
  ['TEAM_RESPAWN_TRADE_BUSY', (runtime) => isWorldTradeBusy(runtime)],
  ['TEAM_RESPAWN_DIALOGUE_BUSY', isWorldDialogueBusy],
  ['TEAM_RESPAWN_FLOOR_BUSY', isWorldTeamFloorBusy],
  ['TEAM_RESPAWN_FLOOR_REWARD_PENDING', hasWorldTeamFloorReward],
  ['TEAM_RESPAWN_UPGRADE_PENDING', hasWorldUpgradePhase],
];
const actorActivityChecks = [
  [
    'TEAM_RESPAWN_ACTIVE_SHOP',
    (runtime, actor) => isWorldActorShopBusy(runtime, actor) || hasWorldActorShop(runtime, actor),
  ],
  [
    'TEAM_RESPAWN_ACTIVE_FUSION',
    (runtime, actor) => isWorldActorFusionBusy(runtime, actor) || hasWorldActorFusion(runtime, actor),
  ],
  [
    'TEAM_RESPAWN_ACTIVE_REPAIR',
    (runtime, actor) => isWorldActorRepairBusy(runtime, actor) || hasWorldActorRepair(runtime, actor),
  ],
  [
    'TEAM_RESPAWN_ACTIVE_WISH',
    (runtime, actor) => isWorldActorWishBusy(runtime, actor) || hasWorldActorWish(runtime, actor),
  ],
  ['TEAM_RESPAWN_ACTIVE_PLACEMENT', (runtime, actor) => hasActorObstaclePlacement(runtime, actor)],
  ['TEAM_RESPAWN_ACTIVE_CLEANSING', hasWorldActorCleansing],
  ['TEAM_RESPAWN_ACTIVE_SHRINE', hasWorldActorShrine],
  ['TEAM_RESPAWN_ACTIVE_ALTAR', hasWorldActorAltar],
  ['TEAM_RESPAWN_ACTIVE_TRADE', (runtime, actor) => hasWorldActorTrade(runtime, actor)],
  ['TEAM_RESPAWN_ACTIVE_DIALOGUE', hasWorldActorDialogue],
];

function actorActivityFailure(actor) {
  const attributes = actor.attributes;
  const movement =
    attributes && typeof attributes === 'object' && Object.getOwnPropertyDescriptor(attributes, '允许移动');
  if (!movement || !Object.hasOwn(movement, 'value') || !movement.writable || movement.value !== 0)
    return 'TEAM_RESPAWN_UNSUPPORTED_MOVEMENT_LOCK';
  if (actor.isGrappling !== false || actor.grappleTimer !== null) return 'TEAM_RESPAWN_ACTIVE_GRAPPLE';
  if (actor.isTeleporting !== false) return 'TEAM_RESPAWN_ACTIVE_TELEPORT';
  if (actor.isPlacingObstacle !== false) return 'TEAM_RESPAWN_ACTIVE_PLACEMENT';
  if (actor.itemTargetHandler !== null) return 'TEAM_RESPAWN_ACTIVE_TARGETING';
  const animation =
    actor.playerAnimation && Object.getOwnPropertyDescriptor(actor.playerAnimation, '正在动画');
  if (!animation || !Object.hasOwn(animation, 'value') || animation.value !== false)
    return 'TEAM_RESPAWN_ACTIVE_ANIMATION';
  return null;
}

/** Pure peeks only: never sweep an old session, release its lock, or cancel an unrelated transaction. */
function unrelatedActivityFailure(runtime, actors) {
  for (const [code, active] of sharedActivityChecks) if (active(runtime)) return code;
  for (const actor of actors) {
    const flags = actorActivityFailure(actor);
    if (flags) return flags;
    for (const [code, active] of actorActivityChecks) if (active(runtime, actor)) return code;
  }
  return null;
}

function monsterStatus(table, monster) {
  const prototype = Object.getPrototypeOf(table);
  if (prototype === Map.prototype) return Map.prototype.get.call(table, monster);
  if (prototype === WeakMap.prototype) return WeakMap.prototype.get.call(table, monster);
  throw fail('TEAM_RESPAWN_UNSUPPORTED_WORLD_STATUS_TABLE');
}

function publishMonsterStatus(table, monster, status) {
  const prototype = Object.getPrototypeOf(table);
  if (prototype === Map.prototype) Map.prototype.set.call(table, monster, status);
  else if (prototype === WeakMap.prototype) WeakMap.prototype.set.call(table, monster, status);
  else throw fail('TEAM_RESPAWN_UNSUPPORTED_WORLD_STATUS_TABLE');
}

const statusFields = new Set([
  '类型',
  '颜色',
  '图标',
  '持续时间',
  '剩余回合',
  '强度',
  '来源',
  '关联怪物',
  '进度条实例',
]);

function nativeWorldStatusPorts(runtime, actor, ports) {
  const base = itemDomainsFor(runtime, actor)?.weapon?.status;
  if (!base) return false;
  if (ports === base) return true;
  let types = ports?.types,
    inheritedTypes = false;
  for (let depth = 0; types && depth < 4; depth++, types = Object.getPrototypeOf(types))
    if (types === base.types) {
      inheritedTypes = true;
      break;
    }
  return (
    inheritedTypes &&
    ports.data === base.data &&
    ports.world?.monsterStatuses === runtime.state.world.怪物状态表
  );
}

function captureWorldStatuses(runtime, actors) {
  const world = runtime.state.world,
    records = [],
    managed = new Set(actors.flatMap((actor) => actor.summons));
  for (const monster of new Set(world.所有怪物)) {
    const status = monsterStatus(world.怪物状态表, monster);
    // Paid units preserve their own manager/status/target generation through the dedicated lease.
    if (status == null || managed.has(monster)) continue;
    const context = getStatusContext(status),
      fields = Object.getOwnPropertyDescriptors(status);
    const worldSnare =
      context?.worldSnare === true ? captureWorldFishingNetStatusRenewal(runtime, monster, status) : null;
    if (
      !(status instanceof ActorStatusEffect) ||
      !context ||
      context.authoritative ||
      (worldSnare
        ? context.actor !== null || !worldSnare.current()
        : !actors.includes(context.actor) ||
          !isWorldActor(runtime, context.actor) ||
          !nativeWorldStatusPorts(runtime, context.actor, context.ports)) ||
      typeof runtime.types.怪物 !== 'function' ||
      !(monster instanceof runtime.types.怪物) ||
      !isActorStatusActive(status) ||
      status.关联怪物 !== monster ||
      !pointInside(monster, world.地牢大小) ||
      world.地牢[monster.y]?.[monster.x]?.关联怪物 !== monster ||
      Reflect.ownKeys(fields).some((key) => !statusFields.has(key) || !Object.hasOwn(fields[key], 'value')) ||
      !['类型', '颜色', '图标'].every((key) => typeof fields[key]?.value === 'string') ||
      !['持续时间', '剩余回合', '强度'].every((key) => Number.isFinite(fields[key]?.value)) ||
      status.持续时间 < 0 ||
      status.剩余回合 < 0 ||
      status.强度 <= 0 ||
      status.进度条实例 != null
    )
      throw fail('TEAM_RESPAWN_UNSUPPORTED_WORLD_STATUS_SOURCE');
    records.push({
      monster,
      status,
      context,
      actor: context.actor,
      prototype: Object.getPrototypeOf(status),
      fields,
      worldSnare,
    });
  }
  return records;
}

function survivingWorldStatus(record, source) {
  return (
    record.world.所有怪物.includes(source.monster) &&
    record.world.地牢[source.monster.y]?.[source.monster.x]?.关联怪物 === source.monster &&
    monsterStatus(record.world.怪物状态表, source.monster) === source.status
  );
}

function worldStatusSourceCurrent(source) {
  const { status, context, prototype, fields } = source;
  return (
    getStatusContext(status) === context &&
    Object.getPrototypeOf(status) === prototype &&
    (source.worldSnare ? source.worldSnare.current() : isActorStatusActive(status)) &&
    Reflect.ownKeys(fields).length === Reflect.ownKeys(status).length &&
    Reflect.ownKeys(fields).every((key) => {
      const field = Object.getOwnPropertyDescriptor(status, key);
      return field && Object.hasOwn(field, 'value') && Object.is(field.value, fields[key].value);
    })
  );
}

function renewWorldStatuses(record, check) {
  for (const source of record.worldStatuses) {
    if (!survivingWorldStatus(record, source)) {
      retireActorStatusEffect(source.status);
      continue;
    }
    check();
    if (
      !worldStatusSourceCurrent(source) ||
      (!source.worldSnare && !isWorldActor(record.runtime, source.actor))
    )
      throw fail('TEAM_RESPAWN_WORLD_STATUS_SOURCE_CHANGED');
    const fresh = source.worldSnare
      ? source.worldSnare.renew(record.epoch)
      : createWorldActorProjectileContext(record.runtime, source.actor)
          .createStatusType()
          .restoreLive(source.monster, source.status);
    if (
      getStatusContext(fresh)?.actor !== source.actor ||
      fresh.关联怪物 !== source.monster ||
      fresh.来源 !== source.status.来源 ||
      fresh.剩余回合 !== source.status.剩余回合 ||
      fresh.持续时间 !== source.status.持续时间 ||
      fresh.强度 !== source.status.强度
    )
      throw fail('TEAM_RESPAWN_WORLD_STATUS_RENEWAL_FAILED');
    publishMonsterStatus(record.world.怪物状态表, source.monster, fresh);
    retireActorStatusEffect(source.status);
    if (!isActorStatusActive(fresh)) throw fail('TEAM_RESPAWN_WORLD_STATUS_RENEWAL_FAILED');
    check();
  }
}

/** A null preparation is accompanied by a specific refusal; it never cleans up unsupported sources. */
export function getWorldTeamRespawnFailureCode(runtime) {
  return failures.get(runtime) ?? 'TEAM_RESPAWN_NOT_READY';
}

function positionPorts(runtime, actors, random = null) {
  const world = runtime.state.world,
    size = world.地牢大小,
    base = getItemPlacementPorts(runtime),
    model = buildLocalFloorModel(runtime);
  const switches = { redBlue: world.红蓝开关状态, greenPurple: world.绿紫开关状态 };
  const pets = new Set(actors.flatMap((actor) => actor.activePets.map((pet) => `${pet.x},${pet.y}`)));
  let finalReachable = null;
  const canReachFinal = (x, y) => {
    if (!finalReachable) {
      finalReachable = new Uint8Array(size * size);
      const Type = runtime.types.王座守护者;
      const boss =
        typeof Type === 'function' ? world.所有怪物.find((monster) => monster instanceof Type) : null;
      if (pointInside(boss, size)) {
        const queue = new Uint32Array(size * size);
        queue[0] = boss.y * size + boss.x;
        finalReachable[queue[0]] = 1;
        let length = 1;
        for (let head = 0; head < length; head++) {
          const index = queue[head],
            tx = index % size,
            ty = Math.floor(index / size);
          for (const [dx, dy] of directions) {
            const sx = tx + dx,
              sy = ty + dy,
              next = sy * size + sx;
            if (
              sx < 0 ||
              sy < 0 ||
              sx >= size ||
              sy >= size ||
              finalReachable[next] ||
              !canStep(model, switches, sx, sy, tx, ty)
            )
              continue;
            finalReachable[next] = 1;
            queue[length++] = next;
          }
        }
      }
    }
    return finalReachable[y * size + x] === 1;
  };
  return {
    world: {
      size,
      cells: world.地牢,
      rooms: world.房间列表,
      roomMap: world.房间地图,
      floor: world.当前层数,
      generator: world.地牢生成方式,
    },
    data: {
      cellTypes: runtime.data.单元格类型,
      randomCaveRespawn: runtime.state.game.自定义游戏设置.洞穴随机重生,
    },
    available(actor, x, y) {
      const cell = world.地牢[y]?.[x];
      return (
        Boolean(cell) &&
        !pets.has(`${x},${y}`) &&
        cell.环境 !== runtime.data.环境类型?.岩浆 &&
        !model.blocked[y * size + x] &&
        canStep(model, switches, x, y, x, y) &&
        isPositionAvailable(actor, base, x, y, false, false)
      );
    },
    canReachFinal,
    random,
  };
}

function eerieRooms(runtime, actors) {
  const world = runtime.state.world;
  if (!world.当前天气效果.includes('诡魅')) return [];
  const visible = new Map(),
    protectedRooms = new Set();
  for (const actor of actors) {
    const range = getPlayerVisionRange(actor, {
      world,
      game: runtime.state.game,
      platform: runtime.platform,
      types: runtime.types,
    });
    if (!Number.isFinite(range) || range < 0) throw fail('TEAM_RESPAWN_INVALID_VISION');
    const ports = {
      world: { getDungeonSize: () => world.地牢大小, getRoomMap: () => world.房间地图 },
      rules: { getVisionRange: () => () => Math.min(world.地牢大小, range) },
    };
    visible.set(actor, getVisibleRoomIds(ports, actor.position.x, actor.position.y));
    for (const id of getVisibleRoomIds(ports, actor.spawnPosition.x, actor.spawnPosition.y))
      protectedRooms.add(id);
    // A deployed pet may occupy coordinates without being the cell's item.
    // Away owners also retain their pets across team recovery.
    for (const pet of actor.activePets)
      if (pet?.是否已放置 === true && pet.层数 === world.当前层数)
        protectedRooms.add(world.房间地图[pet.y]?.[pet.x]);
    for (const summon of actor.summons)
      if (world.地牢[summon.y]?.[summon.x]?.关联怪物 === summon)
        protectedRooms.add(world.房间地图[summon.y]?.[summon.x]);
  }
  const selected = [];
  for (const room of world.房间列表) {
    if (!room || room.类型?.slice(0, 2) === '隐藏' || room.id === 0 || protectedRooms.has(room.id)) continue;
    const owners = actors.filter(
      (actor) => actor.visitedRooms.has(room.id) && visible.get(actor).has(room.id),
    );
    if (owners.length && !selected.some((entry) => entry.room.id === room.id))
      selected.push({ room, actors: owners });
  }
  return selected;
}

function bodyShape(runtime, actor, size) {
  if (
    actorActivityFailure(actor) ||
    !pointInside(actor.position, size) ||
    !plainData(actor.initialAttributes) ||
    !plainData(actor.permanentBuffs) ||
    !(actor.permanentBuffs.已获得效果 instanceof Set) ||
    !Number.isSafeInteger(actor.deathCount) ||
    actor.deathCount < 0 ||
    actor.deathCount >= Number.MAX_SAFE_INTEGER ||
    !Array.isArray(actor.statuses) ||
    !(actor.inventory instanceof Map) ||
    !(actor.equipment instanceof Map) ||
    !(actor.activeScrolls instanceof Set) ||
    !(actor.visitedRooms instanceof Set) ||
    !(actor.revealedCells instanceof Set) ||
    !(actor.petStatuses instanceof Map) ||
    actor.revealedCells.size > size * size ||
    actor.visitedRooms.size > size * size ||
    !Array.isArray(actor.activePets) ||
    !Array.isArray(actor.summons)
  )
    return false;
  const health = actor.initialAttributes.当前生命值,
    energy = actor.initialAttributes.当前能量值;
  const healthBuff = actor.permanentBuffs.当前生命值 ?? 0,
    energyBuff = actor.permanentBuffs.当前能量值 ?? 0;
  if (
    ![health, energy, healthBuff, energyBuff].every(Number.isFinite) ||
    health + healthBuff <= 0 ||
    !Number.isFinite(health + healthBuff) ||
    !Number.isFinite(energy + energyBuff)
  )
    return false;
  const Item = runtime.types.物品;
  if (
    typeof Item !== 'function' ||
    [...actor.inventory.entries()].some(
      ([id, item]) =>
        !item ||
        !(item instanceof Item) ||
        item.唯一标识 !== id ||
        (item.类型 === '武器' && (getItemOwner(item) !== actor || !(item.自定义数据 instanceof Map))),
    )
  )
    return false;
  return (
    actor.statuses.every((status) => {
      const context = getStatusContext(status);
      return (
        context?.actor === actor &&
        !context.authoritative &&
        status.关联怪物 == null &&
        typeof status.移除状态 === 'function'
      );
    }) &&
    [...actor.inventory.values(), ...actor.equipment.values()].every(
      (item) => item == null || getItemOwner(item) === undefined || getItemOwner(item) === actor,
    )
  );
}

function sharedPortsFailure(runtime, shared, actors) {
  const { world, game } = runtime.state;
  const hasChallenge = actors.some((actor) => {
    const id = world.房间地图[actor.position.y]?.[actor.position.x];
    return world.房间列表.find((room) => room?.id === id)?.挑战状态?.进行中 === true;
  });
  if ((hasChallenge || game.生存挑战激活) && typeof runtime.rules.rooms.生成墙壁 !== 'function')
    return 'TEAM_RESPAWN_MISSING_SHARED_RULE';
  if (
    game.生存挑战激活 &&
    (!Array.isArray(game.生存挑战备份单元格) ||
      typeof runtime.types.挑战石碑 !== 'function' ||
      typeof runtime.rules.placement.放置物品到房间 !== 'function')
  )
    return 'TEAM_RESPAWN_UNSUPPORTED_SURVIVAL_SOURCE';
  if (game.生存挑战激活) {
    const stones = new Set(world.地牢.flatMap((row) => row.map((cell) => cell?.关联物品)));
    for (const backup of game.生存挑战备份单元格) {
      if (!pointInside(backup, world.地牢大小)) return 'TEAM_RESPAWN_UNSUPPORTED_SURVIVAL_SOURCE';
      stones.add(backup.关联物品);
    }
    for (const stone of stones) {
      if (!(stone instanceof runtime.types.挑战石碑) || !stone.自定义数据.get('已激活')) continue;
      const rewards = stone.自定义数据.get('自定义奖励');
      if (
        rewards != null &&
        (!Array.isArray(rewards) ||
          rewards.some(
            (reward) =>
              !reward || typeof reward.类名 !== 'string' || typeof runtime.types[reward.类名] !== 'function',
          ))
      )
        return 'TEAM_RESPAWN_UNSUPPORTED_SURVIVAL_REWARD';
      const id = world.房间地图[stone.y]?.[stone.x],
        room = world.房间列表.find((entry) => entry?.id === id);
      if (room && (!Number.isSafeInteger(room.survivalWave) || room.survivalWave < 0))
        return 'TEAM_RESPAWN_UNSUPPORTED_SURVIVAL_SOURCE';
    }
  }
  if (
    shared.length &&
    (typeof runtime.types.钥匙 !== 'function' ||
      typeof runtime.types.金币 !== 'function' ||
      typeof runtime.rules.placement.放置怪物到单元格 !== 'function' ||
      typeof runtime.rules.placement.放置物品到房间 !== 'function' ||
      typeof runtime.rules.spawning.生成物品 !== 'function')
  )
    return 'TEAM_RESPAWN_MISSING_SHARED_RULE';
  // A downed party cannot move owned entities to unblock a retry. Keep the room
  // and its exploration intact, without weakening validation of room geometry.
  for (const entry of shared) {
    const { room } = entry;
    if (
      ![room.x, room.y, room.w, room.h].every(Number.isSafeInteger) ||
      room.w < 1 ||
      room.h < 1 ||
      room.w > world.地牢大小 ||
      room.h > world.地牢大小 ||
      room.x < 0 ||
      room.y < 0 ||
      room.x + room.w > world.地牢大小 ||
      room.y + room.h > world.地牢大小
    )
      return 'TEAM_RESPAWN_UNSUPPORTED_EERIE_ROOM';
    for (let y = room.y; !entry.protected && y < room.y + room.h; y++)
      for (let x = room.x; x < room.x + room.w; x++) {
        const cell = world.地牢[y]?.[x];
        if (
          cell &&
          actors.some(
            (actor) =>
              actor.activePets.includes(cell.关联物品) ||
              actor.activePets.includes(cell.关联怪物) ||
              actor.summons.includes(cell.关联怪物) ||
              (cell.关联物品 && actor.inventory.has(cell.关联物品.唯一标识)),
          )
        ) {
          entry.protected = true;
          break;
        }
      }
  }
  return null;
}

/** No gameplay writes, RNG draws, cleanup, events or host hooks happen during preparation. */
export function prepareWorldTeamRespawn(runtime, actors, { isDowned, current } = {}) {
  if (!runtime || typeof runtime !== 'object') return null;
  if (
    runtime.disposed ||
    executing.has(runtime) ||
    runtime.state?.network?.联机模式 ||
    runtime.session?.protocol?.enabled === true ||
    !(runtime.players instanceof ActorDirectory) ||
    runtime.players.localIsObserver !== true ||
    !Array.isArray(actors) ||
    actors.length < 1 ||
    actors.length > 64 ||
    new Set(actors).size !== actors.length ||
    typeof isDowned !== 'function' ||
    typeof current !== 'function'
  )
    return reject(runtime, 'TEAM_RESPAWN_INVALID_AUTHORITY');
  try {
    const state = runtime.state,
      world = state.world,
      game = state.game,
      directory = runtime.players,
      types = runtime.types,
      data = runtime.data,
      platform = runtime.platform;
    const roster = directory.list();
    if (
      roster.length !== actors.length ||
      roster.some((actor) => !actors.includes(actor)) ||
      actors.some((actor) => !isWorldActor(runtime, actor)) ||
      current() !== true ||
      actors.some((actor) => isDowned(actor) !== true)
    )
      return reject(runtime, 'TEAM_RESPAWN_NOT_ALL_DOWN');
    if (game.自定义游戏设置?.极限模式) return reject(runtime, 'TEAM_RESPAWN_HARDCORE');
    if (rejectedPhases.has(game.游戏状态)) return reject(runtime, 'TEAM_RESPAWN_INVALID_PHASE');
    const activity = unrelatedActivityFailure(runtime, actors);
    if (activity) return reject(runtime, activity);
    const size = world.地牢大小;
    if (
      !Number.isSafeInteger(size) ||
      size < 1 ||
      size > 512 ||
      !Array.isArray(world.地牢) ||
      world.地牢.length !== size ||
      world.地牢.some((row) => !Array.isArray(row) || row.length !== size) ||
      !Array.isArray(world.房间列表) ||
      world.房间列表.length > size * size ||
      !Array.isArray(world.所有怪物) ||
      !Array.isArray(world.所有计时器) ||
      !Array.isArray(world.当前天气效果) ||
      !(world.所有地牢层 instanceof Map) ||
      ![game.自定义全局设置?.初始生命值, game.自定义全局设置?.初始能量值].every(Number.isFinite) ||
      typeof game.prng !== 'function' ||
      actors.some((actor) => !bodyShape(runtime, actor, size))
    )
      return reject(runtime, 'TEAM_RESPAWN_UNSUPPORTED_BODY');
    const bodies = [],
      claimedItems = new Set();
    for (const actor of actors) {
      for (const item of new Set([
        ...actor.inventory.values(),
        ...actor.equipment.values(),
        ...actor.activePets,
      ])) {
        if (!item) continue;
        if (claimedItems.has(item)) return reject(runtime, 'TEAM_RESPAWN_SHARED_INVENTORY_ITEM');
        claimedItems.add(item);
      }
      const exploration = captureWorldActorRespawnExploration(runtime, actor);
      if (!exploration) return reject(runtime, 'TEAM_RESPAWN_UNSUPPORTED_EXPLORATION_SOURCE');
      const pets = captureWorldActorRespawnPets(runtime, actor);
      if (!pets) return reject(runtime, 'TEAM_RESPAWN_UNSUPPORTED_PET_SOURCE');
      const scrolls = captureWorldActorRespawnScrolls(runtime, actor);
      if (!scrolls) return reject(runtime, 'TEAM_RESPAWN_UNSUPPORTED_SCROLL_SOURCE');
      const mercenaries = captureWorldActorRespawnMercenaries(runtime, actor);
      if (!mercenaries) return reject(runtime, 'TEAM_RESPAWN_UNSUPPORTED_SUMMON_SOURCE');
      bodies.push({
        actor,
        recordDeath: actor.attributes.当前生命值 <= 0,
        exploration,
        pets,
        scrolls,
        mercenaries,
        attributes: actor.attributes,
        inventoryEntries: [...actor.inventory],
        equipmentEntries: [...actor.equipment],
        roots: persistentRoots.map((key) => [key, actor[key]]),
        domains: itemDomainsFor(runtime, actor),
        statusArray: actor.statuses,
        statusToken: captureStatusContainer(actor.statuses),
      });
    }
    const shared = eerieRooms(runtime, actors);
    const sharedFailure = sharedPortsFailure(runtime, shared, actors);
    if (sharedFailure) return reject(runtime, sharedFailure);
    const worldStatuses = captureWorldStatuses(runtime, actors);
    const positions = planTeamRespawnPositions(actors, positionPorts(runtime, actors));
    if (!positions) return reject(runtime, 'TEAM_RESPAWN_NO_POSITION');
    const roots = [
      '地牢',
      '地牢大小',
      '房间地图',
      '房间列表',
      '所有地牢层',
      '怪物状态表',
      '怪物动画状态',
    ].map((key) => [key, world[key]]);
    const record = {
      runtime,
      state,
      world,
      game,
      directory,
      types,
      data,
      platform,
      actors: [...actors],
      roster,
      bodies,
      shared,
      worldStatuses,
      roots,
      phase: game.游戏状态,
      floor: world.当前层数,
      epoch: getWorldFloorEpoch(runtime),
      settings: game.自定义游戏设置,
      globalSettings: game.自定义全局设置,
      positions,
      current,
      isDowned,
      consumed: false,
    };
    if (
      !planCurrent(record) ||
      !sourcesCurrent(record) ||
      worldStatuses.some((source) => !worldStatusSourceCurrent(source))
    )
      return reject(runtime, 'TEAM_RESPAWN_STALE_PLAN');
    const token = Object.freeze({});
    plans.set(token, record);
    failures.delete(runtime);
    return token;
  } catch (error) {
    return reject(runtime, error?.code ?? 'TEAM_RESPAWN_UNSUPPORTED_SOURCE');
  }
}

function planCurrent(record) {
  const { runtime, state, world, game, directory, actors } = record;
  return (
    !runtime.disposed &&
    runtime.state === state &&
    state.world === world &&
    state.game === game &&
    runtime.players === directory &&
    runtime.types === record.types &&
    runtime.data === record.data &&
    runtime.platform === record.platform &&
    !state.network?.联机模式 &&
    directory.localIsObserver === true &&
    sameArray(directory.list(), record.roster) &&
    record.current() === true &&
    unrelatedActivityFailure(runtime, actors) === null &&
    game.游戏状态 === record.phase &&
    game.自定义游戏设置 === record.settings &&
    game.自定义全局设置 === record.globalSettings &&
    world.当前层数 === record.floor &&
    getWorldFloorEpoch(runtime) === record.epoch &&
    record.roots.every(([key, value]) => world[key] === value) &&
    record.bodies.every(
      (body) =>
        isWorldActor(runtime, body.actor) &&
        itemDomainsFor(runtime, body.actor) === body.domains &&
        body.actor.attributes === body.attributes &&
        body.roots.every(([key, value]) => body.actor[key] === value) &&
        body.actor.inventory.size === body.inventoryEntries.length &&
        body.inventoryEntries.every(([id, item]) => body.actor.inventory.get(id) === item) &&
        body.actor.equipment.size === body.equipmentEntries.length &&
        body.equipmentEntries.every(([id, item]) => body.actor.equipment.get(id) === item) &&
        isCurrentStatusContainer(body.statusToken, body.statusArray, body.actor.statuses),
    )
  );
}

const sourcesCurrent = (record) =>
  record.bodies.every(
    (body) =>
      body.exploration.current() &&
      body.pets.current() &&
      body.scrolls.current() &&
      body.mercenaries.current(),
  );

function executeSharedRecovery(record, check) {
  const { runtime, world, game } = record;
  const petPositions = new Set(
    record.actors.flatMap((actor) => actor.activePets.map((pet) => `${pet.x},${pet.y}`)),
  );
  const invoke = (method, args = []) => {
    check();
    const result = Reflect.apply(method, undefined, args);
    check();
    return result;
  };
  for (const entry of record.shared) {
    if (entry.protected) continue;
    const actor = entry.actors[0];
    const ports = {
      assignment: { world },
      world: {
        getDungeon: () => world.地牢,
        getVisitedRooms: () => actor.visitedRooms,
        getMonsterStatuses: () => world.怪物状态表,
        getCurrentFloor: () => world.当前层数,
        getMonsterPlan: () => world.怪物引入计划,
        getRoomMap: () => world.房间地图,
        getRooms: () => world.房间列表,
      },
      game: {
        getMode: () => game.游戏状态,
        getIsCustomLevel: () => game.是否是自定义关卡,
        getCustomSettings: () => game.自定义全局设置,
        getRandom: () => invoke(game.prng),
      },
      data: { getColors: () => runtime.data.颜色表, getCellTypes: () => runtime.data.单元格类型 },
      types: { getKey: () => runtime.types.钥匙, getGold: () => runtime.types.金币 },
      rules: {
        getAddLog: () => noop,
        getDestroyItem: () => (id, direct) => {
          check();
          const result = runActorInventoryOperation(runtime, actor, 'destroyItem', id, direct);
          check();
          return result;
        },
        getPositionAvailable: () => (x, y) =>
          !petPositions.has(`${x},${y}`) &&
          isPositionAvailable(actor, getItemPlacementPorts(runtime), x, y, false, false),
        getPlaceMonster:
          () =>
          (...args) =>
            invoke(runtime.rules.placement.放置怪物到单元格, args),
        getPlaceItem:
          () =>
          (...args) =>
            invoke(runtime.rules.placement.放置物品到房间, args),
        getGenerateItems:
          () =>
          (...args) =>
            invoke(runtime.rules.spawning.生成物品, args),
      },
    };
    check();
    refreshEerieRoomContents(actor, ports, entry.room);
    for (const owner of entry.actors) owner.visitedRooms.delete(entry.room.id);
    check();
  }
  const failed = new Set();
  for (const actor of record.actors) {
    const id = world.房间地图[actor.position.y]?.[actor.position.x];
    const room = world.房间列表.find((entry) => entry?.id === id);
    if (!room || failed.has(room) || room.类型 !== '挑战房间' || !room.挑战状态?.进行中) continue;
    failed.add(room);
    failRoomChallenge(
      {
        actor,
        world,
        data: runtime.data,
        effects: {
          getNotify: () => noop,
          getRender: () => noop,
          getGenerateWalls: () => () => invoke(runtime.rules.rooms.生成墙壁),
        },
      },
      room,
    );
    check();
  }
  if (runtime.nativeHost) {
    for (const actor of record.actors) finishWorldSurvivalStoneForActor(runtime, actor, 'respawn');
    check();
    return;
  }
  if (!game.生存挑战激活) return;
  const survival = {
    game: {
      get survivalBackups() {
        return game.生存挑战备份单元格;
      },
      set survivalBackups(value) {
        game.生存挑战备份单元格 = value;
      },
    },
    world: {
      dungeon: world.地牢,
      dungeonSize: world.地牢大小,
      roomMap: world.房间地图,
      rooms: world.房间列表,
      currentFloor: world.当前层数,
      itemPool: world.物品池,
    },
    data: { cellTypes: runtime.data.单元格类型 },
    globalObjects: runtime.types,
    effects: {
      getNotify: () => noop,
      getRender: () => noop,
      getGenerateWalls: () => () => invoke(runtime.rules.rooms.生成墙壁),
      getRandom: () => () => invoke(game.prng),
      getPlaceItemInRoom:
        () =>
        (...args) =>
          invoke(runtime.rules.placement.放置物品到房间, args),
    },
  };
  restoreSurvivalChallengeArea(survival);
  game.生存挑战激活 = false;
  let stone = null,
    room = null;
  for (const row of world.地牢) {
    for (const cell of row)
      if (cell.关联物品 instanceof runtime.types.挑战石碑 && cell.关联物品.自定义数据.get('已激活')) {
        stone = cell.关联物品;
        const id = world.房间地图[cell.y]?.[cell.x];
        if (id !== undefined && id !== -1) room = world.房间列表.find((entry) => entry?.id === id);
        break;
      }
    if (stone) break;
  }
  if (stone && room) {
    awardSurvivalStoneRewards(stone, room.survivalWave, survival);
    stone.自定义数据.set('已激活', false);
  }
  for (const candidate of world.房间列表)
    if (candidate?.isSurvivalChallenge) candidate.isSurvivalChallenge = false;
  check();
}

function recoveryPorts(record, body, check) {
  return {
    recordDeath: body.recordDeath,
    world: { isTutorial: record.game.是否为教程层, floor: record.floor },
    data: {
      initialHealth: record.globalSettings.初始生命值,
      initialEnergy: record.globalSettings.初始能量值,
    },
    effects: {
      getUpdateVictory: () => noop,
      getRefreshEquipment: () => noop,
      getRemoveStatus: (actor, status) =>
        function () {
          check();
          const context = getStatusContext(status);
          if (context?.actor !== actor || context.authoritative || status.关联怪物 != null)
            throw fail('TEAM_RESPAWN_STATUS_OWNER_CHANGED');
          try {
            Reflect.apply(status.移除状态, status, []);
          } finally {
            if (actor.statuses.includes(status)) detachRetiredActorBodyStatus(actor, status);
            retireActorStatusEffect(status);
          }
          check();
        },
      getUnequipScroll: (_actor, scroll) =>
        function () {
          check();
          const result = Reflect.apply(scroll.卸下, scroll, []);
          check();
          return result;
        },
      getApplyPermanentBuffs: () => () => {
        check();
        body.exploration.rebuild();
        body.attributes = body.actor.attributes;
        check();
      },
      finishStatusCleanup(actor) {
        // Removing a status publishes a native replacement lineage. Do not destroy a renewed torch's lineage.
        for (const status of [...actor.statuses]) {
          if (!detachRetiredActorBodyStatus(actor, status)) throw fail('TEAM_RESPAWN_STATUS_CLEANUP_FAILED');
        }
        if (actor.statuses.length) throw fail('TEAM_RESPAWN_STATUS_CLEANUP_FAILED');
        check();
      },
    },
  };
}

function captureRestartInputs(actor) {
  const initial = actor.initialAttributes,
    permanent = actor.permanentBuffs,
    effects = permanent.已获得效果,
    initialFields = Object.getOwnPropertyDescriptors(initial),
    permanentFields = Object.getOwnPropertyDescriptors(permanent),
    valuesMethod = Set.prototype.values,
    iteratorMethod = Set.prototype[Symbol.iterator];
  if (
    [initialFields, permanentFields].some((fields) =>
      Reflect.ownKeys(fields).some(
        (key) => typeof key !== 'string' || ['__proto__', 'constructor', 'prototype'].includes(key),
      ),
    ) ||
    !(effects instanceof Set) ||
    Object.getPrototypeOf(effects) !== Set.prototype ||
    Reflect.ownKeys(effects).length !== 0 ||
    iteratorMethod !== valuesMethod
  )
    throw fail('TEAM_RESTART_UNSUPPORTED_PERMANENT_SOURCE');
  const values = [...valuesMethod.call(effects)];
  if (values.some((value) => typeof value !== 'string'))
    throw fail('TEAM_RESTART_UNSUPPORTED_PERMANENT_SOURCE');
  const unchanged = (source, fields) =>
    Reflect.ownKeys(source).length === Reflect.ownKeys(fields).length &&
    Reflect.ownKeys(fields).every((key) => {
      const field = Object.getOwnPropertyDescriptor(source, key),
        before = fields[key];
      return (
        field &&
        Object.hasOwn(field, 'value') &&
        ['value', 'writable', 'enumerable', 'configurable'].every((name) =>
          Object.is(field[name], before[name]),
        )
      );
    });
  return () =>
    actor.initialAttributes === initial &&
    actor.permanentBuffs === permanent &&
    Object.getPrototypeOf(effects) === Set.prototype &&
    Reflect.ownKeys(effects).length === 0 &&
    Set.prototype.values === valuesMethod &&
    Set.prototype[Symbol.iterator] === iteratorMethod &&
    unchanged(initial, initialFields) &&
    unchanged(permanent, permanentFields) &&
    sameArray([...valuesMethod.call(effects)], values);
}

/** The restart sibling shares the original prefix, never the keep-items
 * cooldown, placement, RNG or retained-item renewal. Its mutable record remains private. */
export function captureWorldTeamRestartRecovery(runtime, actors, { isDowned, current } = {}) {
  if (
    !runtime ||
    runtime.disposed ||
    executing.has(runtime) ||
    runtime.state?.network?.联机模式 ||
    runtime.session?.protocol?.enabled === true ||
    !(runtime.players instanceof ActorDirectory) ||
    runtime.players.localIsObserver !== true ||
    !Array.isArray(actors) ||
    actors.length < 1 ||
    actors.length > 64 ||
    new Set(actors).size !== actors.length ||
    typeof isDowned !== 'function' ||
    typeof current !== 'function'
  )
    throw fail('TEAM_RESTART_INVALID_AUTHORITY');
  const state = runtime.state,
    world = state.world,
    game = state.game,
    directory = runtime.players,
    size = world.地牢大小,
    roster = directory.list();
  if (
    current() !== true ||
    roster.length !== actors.length ||
    roster.some((actor) => !actors.includes(actor)) ||
    actors.some((actor) => !isWorldActor(runtime, actor) || isDowned(actor) !== true)
  )
    throw fail('TEAM_RESTART_NOT_ALL_DOWN');
  if (game.自定义游戏设置?.极限模式) throw fail('TEAM_RESTART_HARDCORE');
  if (
    rejectedPhases.has(game.游戏状态) ||
    game.游戏状态 === '编辑器游玩' ||
    game.是否是自定义关卡 === true ||
    game.是否为教程层 === true ||
    !Number.isSafeInteger(world.当前层数) ||
    world.当前层数 < 0
  )
    throw fail('TEAM_RESTART_RESTRICTED_RUN');
  const activity = unrelatedActivityFailure(runtime, actors);
  if (activity) throw fail(activity.replace('TEAM_RESPAWN_', 'TEAM_RESTART_'));
  if (
    !Number.isSafeInteger(size) ||
    size < 1 ||
    size > 512 ||
    !Array.isArray(world.地牢) ||
    world.地牢.length !== size ||
    world.地牢.some((row) => !Array.isArray(row) || row.length !== size) ||
    !Array.isArray(world.房间列表) ||
    world.房间列表.length > size * size ||
    !Array.isArray(world.所有怪物) ||
    !Array.isArray(world.所有计时器) ||
    !Array.isArray(world.当前天气效果) ||
    !(world.所有地牢层 instanceof Map) ||
    ![game.自定义全局设置?.初始生命值, game.自定义全局设置?.初始能量值].every(Number.isFinite) ||
    typeof game.prng !== 'function' ||
    actors.some((actor) => !bodyShape(runtime, actor, size))
  )
    throw fail('TEAM_RESTART_UNSUPPORTED_BODY');
  const bodies = [],
    claimed = new Set();
  for (const actor of actors) {
    for (const item of new Set([
      ...actor.inventory.values(),
      ...actor.equipment.values(),
      ...actor.activePets,
    ])) {
      if (!item) continue;
      if (claimed.has(item)) throw fail('TEAM_RESTART_SHARED_INVENTORY_ITEM');
      claimed.add(item);
    }
    const inputs = captureRestartInputs(actor);
    const expected = { ...actor.initialAttributes };
    for (const key of Object.keys(actor.permanentBuffs)) {
      if (key === '已获得效果' || key === CLEANSING_PRICE_SOURCE || key === UPGRADE_HISTORY) continue;
      const value = actor.permanentBuffs[key];
      expected[key] =
        typeof expected[key] === 'number' && typeof value === 'number' ? (expected[key] || 0) + value : value;
    }
    if (
      !(expected.当前生命值 > 0) ||
      !Number.isFinite(expected.当前生命值) ||
      !Number.isFinite(expected.当前能量值) ||
      expected.允许移动 !== 0 ||
      (expected.初始能量加成 > 0 &&
        (!(game.自定义全局设置.初始能量值 > 0) ||
          !Number.isFinite(
            expected.当前能量值 + (expected.初始能量加成 / game.自定义全局设置.初始能量值) * 100,
          )))
    )
      throw fail('TEAM_RESTART_UNSUPPORTED_REBUILD');
    const exploration = captureWorldActorRestartExploration(runtime, actor),
      pets = captureWorldActorRespawnPets(runtime, actor),
      scrolls = captureWorldActorRespawnScrolls(runtime, actor),
      mercenaries = captureWorldActorRespawnMercenaries(runtime, actor);
    if (!exploration) throw fail('TEAM_RESTART_UNSUPPORTED_EXPLORATION_SOURCE');
    if (!pets) throw fail('TEAM_RESTART_UNSUPPORTED_PET_SOURCE');
    if (!scrolls) throw fail('TEAM_RESTART_UNSUPPORTED_SCROLL_SOURCE');
    if (!mercenaries) throw fail('TEAM_RESTART_UNSUPPORTED_SUMMON_SOURCE');
    bodies.push({
      actor,
      recordDeath: actor.attributes.当前生命值 <= 0,
      exploration,
      pets,
      scrolls,
      mercenaries,
      attributes: actor.attributes,
      inventoryEntries: [...actor.inventory],
      equipmentEntries: [...actor.equipment],
      roots: persistentRoots.map((key) => [key, actor[key]]),
      domains: itemDomainsFor(runtime, actor),
      statusArray: actor.statuses,
      statusToken: captureStatusContainer(actor.statuses),
      inputs,
    });
  }
  const shared = eerieRooms(runtime, actors),
    sharedFailure = sharedPortsFailure(runtime, shared, actors);
  if (sharedFailure) throw fail(sharedFailure.replace('TEAM_RESPAWN_', 'TEAM_RESTART_'));
  const record = {
    runtime,
    state,
    world,
    game,
    directory,
    types: runtime.types,
    data: runtime.data,
    platform: runtime.platform,
    actors: [...actors],
    roster,
    bodies,
    shared,
    worldStatuses: captureWorldStatuses(runtime, actors),
    roots: ['地牢', '地牢大小', '房间地图', '房间列表', '所有地牢层', '怪物状态表', '怪物动画状态'].map(
      (key) => [key, world[key]],
    ),
    phase: game.游戏状态,
    floor: world.当前层数,
    epoch: getWorldFloorEpoch(runtime),
    settings: game.自定义游戏设置,
    globalSettings: game.自定义全局设置,
    current,
    isDowned,
  };
  let started = false,
    released = false;
  const admitted = () =>
    !started &&
    !released &&
    !executing.has(runtime) &&
    planCurrent(record) &&
    bodies.every((body) => body.inputs()) &&
    actors.every((actor) => isDowned(actor) === true) &&
    sourcesCurrent(record) &&
    record.worldStatuses.every(
      (source) => survivingWorldStatus(record, source) && worldStatusSourceCurrent(source),
    );
  if (!admitted()) throw fail('TEAM_RESTART_STALE_PLAN');
  const check = () => {
    if (!planCurrent(record) || !bodies.every((body) => body.inputs()))
      throw fail('TEAM_RESTART_LIFETIME_CHANGED');
  };
  return Object.freeze({
    current: admitted,
    inputsCurrent: () => bodies.every((body) => body.inputs()),
    commitPrefix() {
      if (!admitted()) throw fail('TEAM_RESTART_STALE_PLAN');
      started = true;
      executing.add(runtime);
      executeSharedRecovery(record, check);
      for (const source of record.worldStatuses) {
        if (!survivingWorldStatus(record, source)) retireActorStatusEffect(source.status);
        else if (!worldStatusSourceCurrent(source)) throw fail('TEAM_RESTART_WORLD_STATUS_SOURCE_CHANGED');
      }
      if (!sourcesCurrent(record)) throw fail('TEAM_RESTART_SOURCE_CHANGED');
      const ports = new Map(bodies.map((body) => [body, recoveryPorts(record, body, check)]));
      for (const body of bodies) {
        prepareRespawningActorRecovery(body.actor, ports.get(body));
        for (const item of new Set([...body.actor.inventory.values(), ...body.actor.equipment.values()]))
          if (item) cancelWorldActorWeaponBurst(item);
        check();
      }
      for (const body of bodies) {
        body.scrolls.retire();
        body.pets.retire();
        body.exploration.retire();
        body.mercenaries.retire();
        check();
      }
      // No platform reset: old guarded callbacks retain their own finalizers.
      record.epoch = advanceWorldFloorEpoch(runtime);
      for (const body of bodies) {
        const selected = ports.get(body);
        selected.effects.getApplyPermanentBuffs = () => () => {
          check();
          body.attributes = rebuildActorAttributes(body.actor);
          check();
        };
        finishRespawningActorRecovery(body.actor, selected, true);
        if (!(body.attributes.当前生命值 > 0) || !Number.isFinite(body.attributes.当前能量值))
          throw fail('TEAM_RESTART_REBUILD_FAILED');
        check();
      }
      // Renew only a paid unit's execution on the still-intact old floor, so
      // the actual native travel path can detach it under its fresh owner roots.
      for (const body of bodies) {
        body.mercenaries.renew();
        check();
      }
      for (const source of record.worldStatuses) retireActorStatusEffect(source.status);
      return Object.freeze({
        epoch: record.epoch,
        bodies: bodies.map((body) => Object.freeze({ actor: body.actor, attributes: body.attributes })),
      });
    },
    release() {
      if (released) return;
      released = true;
      if (started) executing.delete(runtime);
    },
  });
}

/** FIFO host only. A post-write failure is terminal for the caller; this is not a world/RNG rollback. */
export function commitWorldTeamRespawn(runtime, token) {
  const record = token && plans.get(token);
  if (!record || record.runtime !== runtime || record.consumed || executing.has(runtime))
    return { respawned: false, committed: false, code: 'TEAM_RESPAWN_INVALID_PLAN' };
  record.consumed = true;
  plans.delete(token);
  const activity = unrelatedActivityFailure(runtime, record.actors);
  if (activity) return { respawned: false, committed: false, code: activity };
  if (
    !planCurrent(record) ||
    record.actors.some((actor) => record.isDowned(actor) !== true) ||
    !sourcesCurrent(record) ||
    record.worldStatuses.some(
      (source) => !survivingWorldStatus(record, source) || !worldStatusSourceCurrent(source),
    )
  )
    return { respawned: false, committed: false, code: 'TEAM_RESPAWN_STALE_PLAN' };
  executing.add(runtime);
  const check = () => {
    const active = unrelatedActivityFailure(runtime, record.actors);
    if (active) throw fail(active);
    if (!planCurrent(record)) throw fail('TEAM_RESPAWN_LIFETIME_CHANGED');
  };
  try {
    executeSharedRecovery(record, check);
    for (const source of record.worldStatuses)
      if (!survivingWorldStatus(record, source)) retireActorStatusEffect(source.status);
    if (!sourcesCurrent(record)) throw fail('TEAM_RESPAWN_SOURCE_CHANGED');
    const ports = new Map(record.bodies.map((body) => [body, recoveryPorts(record, body, check)]));
    for (const body of record.bodies) {
      check();
      prepareRespawningActorRecovery(body.actor, ports.get(body));
      for (const item of new Set([...body.actor.inventory.values(), ...body.actor.equipment.values()]))
        if (item) cancelWorldActorWeaponBurst(item);
      check();
    }
    for (const body of record.bodies) {
      body.scrolls.retire();
      body.pets.retire();
      body.mercenaries.retire();
      check();
    }
    // One team generation boundary: old weapon/projectile timers cannot become live after recovery.
    record.epoch = advanceWorldFloorEpoch(runtime);
    for (const body of record.bodies) finishRespawningActorRecovery(body.actor, ports.get(body), true);
    // Rebuild every recipient first; an entity status may belong to a different real body.
    for (const body of record.bodies) {
      body.scrolls.renew();
      body.pets.renew();
      body.mercenaries.renew();
      resetRetainedCooldowns(body.actor, ports.get(body).effects);
      if (!(body.actor.attributes.当前生命值 > 0) || !Number.isFinite(body.actor.attributes.当前能量值))
        throw fail('TEAM_RESPAWN_REBUILD_FAILED');
      check();
    }
    renewWorldStatuses(record, check);
    // Shared original cleanup can change occupancy; choose the actual bounded positions afterwards.
    const placement = positionPorts(runtime, record.actors, () => {
      check();
      const value = Reflect.apply(record.game.prng, undefined, []);
      check();
      return value;
    });
    // Overlapping pools may be exhausted by the first random choice, even
    // though the deterministic preflight found a complete assignment.
    const positions = planTeamRespawnPositions(record.actors, placement) ??
      planTeamRespawnPositions(record.actors, { ...placement, random: null });
    if (!positions) throw fail('TEAM_RESPAWN_NO_POSITION');
    for (const actor of record.actors) Object.assign(actor.position, positions.get(actor));
    check();
    markLocalIlluminationStale(runtime);
    return {
      respawned: true,
      floor: record.floor,
      actorIds: record.actors.map((actor) => actor.id),
      positions: record.actors.map((actor) => ({ id: actor.id, ...positions.get(actor) })),
    };
  } finally {
    executing.delete(runtime);
  }
}

/** Public actor capability only nominates a team request; it cannot directly rebuild one body. */
export function registerWorldActorRespawn(runtime, actor, ports) {
  if (!isWorldActor(runtime, actor) || typeof ports?.request !== 'function') return false;
  const directory = runtime.players;
  const provider = createActorRespawnCapabilityProvider(actor, {
    respawn(selected, keepItems) {
      if (
        selected !== actor ||
        keepItems !== true ||
        runtime.players !== directory ||
        !isWorldActor(runtime, actor) ||
        runtime.disposed
      )
        return false;
      return ports.request(actor);
    },
  });
  registerRespawnCapabilityProvider(runtime, actor, provider);
  return true;
}
