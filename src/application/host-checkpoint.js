import { createGameSave } from '../persistence/game-save.js';
import { isTimedMonsterReferenceList } from '../features/persistence/timed-monsters.js';
import { getLocalGameSavePorts } from './game-save.js';
import {
  HOST_CHECKPOINT_FORMAT,
  HOST_CHECKPOINT_VERSION,
  checkpointActorRecords,
  checkpointOtherActors,
  checkpointPlayerFields,
  checkpointSetFields,
  checkpointItemRecords,
  checkpointRecordKey,
  readHostCheckpoint,
} from '../persistence/host-checkpoint.js';
import { createPlayerState } from '../features/player/context.js';
import { getLocalActor } from './actor-directory.js';
import {
  getStatusContext,
  restoreCheckpointStatusEffect,
  presentCheckpointStatusEffect,
  retireActorStatusEffect,
  isActorStatusActive,
  restoreActorArmorCharge,
  restoreLegacyActorArmorCharge,
} from '../features/player/actor-status-effect.js';
import { armorChargeEntries } from '../features/player/armor-charge.js';
import { encodeArmorCharges, decodeArmorCharges } from '../features/player/armor-charge-data.js';
import { getItemOwner, bindItemContext } from '../features/items/ownership.js';
import { getLocalPotionDomain } from './potion-context.js';
import { itemDomainsFor, statusTypeFor } from './actor-rules.js';
import { adoptWorldActorItem } from './world-actor-capabilities.js';
import { adoptLocalInventoryItem } from './owned-local-items.js';
import { getWorldActorPet, isSupportedWorldActorPet } from './world-actor-pets.js';
import { isPetInventoryOperationBusy, isPetInventoryMutationBusy } from './world-actor-pet-items.js';
import { isWorldActorWeaponBusy } from './world-actor-weapons.js';
import { snapshotWorldActorScrolls, restoreWorldActorCheckpointScrolls } from './world-actor-scrolls.js';
import {
  bindSkeletonMinion,
  createSkeletonMinionLifetime,
  getSkeletonMinion,
} from './world-actor-minions.js';
import {
  getChargedWandPlant,
  snapshotChargedWandPlants,
  prepareRestoredChargedWandPlants,
  commitRestoredChargedWandPlants,
} from './world-actor-charged-plants.js';
import {
  getWorldTrackingWind,
  snapshotWorldTrackingWind,
  prepareRestoredWorldTrackingWind,
} from './world-actor-tracking-wind.js';
import {
  getWorldActorProjectileContext,
  createWorldActorProjectileContext,
} from './world-actor-projectiles.js';
import { prepareHostCheckpointWorld } from './host-checkpoint-world.js';
import { resolveSurvivalCompoundRef } from './world-survival-compounds.js';
import { collectNetworkWorldItems } from '../features/network/state-world.js';
import { refreshNetworkConveyors } from './conveyors.js';
import { getLocalMainMenuPorts } from './main-menu.js';
import { hideMainMenuContainer, markGameInProgress } from '../ui/menu/main-menu-view.js';
import { getDeathOverlayElement } from '../ui/player/death-panels.js';
import { presentCheckpointDeathPanel } from './player-death.js';
import {
  checkpointPrivateTorches,
  omitCheckpointPrivateTorchTimers,
  snapshotCheckpointPrivateWaterTimers,
  omitCheckpointPrivateWaterTimers,
  restoreCheckpointLocalTorches,
} from './host-checkpoint-exploration.js';
import { worldExplorationBusy } from './world-actor-exploration.js';
import { hasWorldActorShop } from './world-actor-shop.js';
import { hasWorldActorFusion } from './world-actor-fusion.js';
import { peekWorldFusionPetBundle } from './world-actor-fusion-pets.js';
import { hasWorldUpgrade } from './world-actor-upgrade.js';
import { hasWorldActorRepair } from './world-actor-repair.js';
import { hasWorldActorWish } from './world-actor-wishing-well.js';
import { isWorldSwitchBusy } from './world-actor-switches.js';
import { isWorldTimerBusy } from './world-timer-context.js';
import { isWorldObstacleBusy, hasActorObstaclePlacement } from './world-actor-obstacles.js';
import { isWorldBombBusy, isCollectibleRetiredInventoryBomb } from './world-actor-bombs.js';
import { isWorldConsumableBusy } from './world-actor-consumables.js';
import { isWorldSeedBusy } from './world-actor-seeds.js';
import { isWorldEnergyItemBusy } from './world-actor-energy-items.js';
import { isWorldTimeCompassBusy } from './world-actor-time-compass.js';
import { isWorldRecipeScrollBusy } from './world-actor-recipe-scroll.js';
import { isWorldBucketBusy, prepareNativeBucketLiquids } from './world-actor-buckets.js';
import {
  isWorldFishingNetBusy,
  prepareNativeFishingNets,
  snapshotWorldFishingNetStatus,
  restoreWorldFishingNetStatus,
} from './world-actor-fishing-net.js';
import {
  snapshotNativeSeedPlants,
  getNativeSeedPlantLocalDomains,
  prepareRestoredNativeSeedPlants,
  restoreNativeSeedPlantStatus,
  commitRestoredNativeSeedPlants,
} from './world-actor-seed-plants.js';
import { isWorldActorInteractionBusy } from './world-actor-interaction.js';
import { isWorldDoorInteractionBusy } from './world-actor-door-interaction.js';
import { isWorldObsidianBusy } from './world-actor-obsidian.js';
import { isWorldFenceBusy } from './world-actor-fences.js';
import { hasWorldActorCleansing, isWorldCleansingBusy } from './world-actor-cleansing-stone.js';
import { hasWorldActorShrine, isWorldShrineBusy } from './world-actor-shrine.js';
import { hasWorldActorAltar, isWorldAltarBusy, hasUnsettledWorldAltars } from './world-actor-altars.js';
import { isWorldSpringWaterBusy, hasUnsettledWorldSpringWater } from './world-actor-spring-water.js';
import { hasWorldDialogues, isWorldDialogueBusy } from './world-actor-dialogue.js';
import { hasWorldUpgradePhase } from './world-actor-upgrade.js';
import { isWorldTeamFloorBusy, hasWorldTeamFloorReward } from './world-team-floor-transition.js';
import { hasWorldTrades, isWorldTradeBusy, hasWorldActorTrade } from './world-party-trade.js';
import { hasWorldTeamRecovery, isWorldTeamRecoveryBusy } from './world-team-recovery.js';
import { isWorldPortalBusy } from './item-portal.js';
import { copyTeleportPoints } from '../features/network/teleport-state.js';
import { isWorldTeleportPointBusy } from './world-teleport-points.js';
import { isWorldSpecialFloorObjectivesBusy } from './world-special-floor-objectives.js';
import { isWorldBossExitsBusy } from './world-boss-exits.js';
import { isWorldEndingBusy } from './world-final-ending.js';
import {
  isWorldSurvivalStoneBusy,
  shouldTickWorldSurvivalSource,
  shouldTickWorldSurvivalMonster,
  prepareRestoredWorldSurvivalStoneStash,
} from './world-survival-stone.js';
import { snapshotWorldActorMercenaries, bindRestoredWorldActorMercenary } from './world-actor-mercenaries.js';
import { createWorldTeamFloorPorts } from './world-team-floor-ports.js';
import {
  snapshotHostInteractions,
  restoreHostInteractionOwners,
  stageHostInteractions,
} from './host-interactions.js';

const operations = new WeakMap();
function checkpointRuleFailureCode() {
  const caller = new Error().stack?.split('\n')[3] ?? '',
    line = Number(caller.match(/host-checkpoint\.js:(\d+):\d+/)?.[1]);
  return Number.isSafeInteger(line) ? `CHECKPOINT_RULES_STATE_L${line}` : 'CHECKPOINT_RULES_STATE';
}
const requireValue = (value, message, code = 'CHECKPOINT_RULES_STATE') => {
  if (!value)
    throw Object.assign(new TypeError(`Host checkpoint: ${message}`), {
      code: code === 'CHECKPOINT_RULES_STATE' ? checkpointRuleFailureCode() : code,
    });
  return value;
};
function exclusive(runtime, run, { capturePending = false } = {}) {
  requireValue(
    !runtime.state.network?.联机模式 && runtime.session?.transport?.connected !== true,
    'only an offline rules host may save or restore',
  );
  requireValue(!operations.has(runtime), 'another checkpoint operation is in progress');
  requireValue(!isWorldFenceBusy(runtime), 'a native fence interaction is running');
  requireValue(
    !isWorldActorInteractionBusy(runtime) &&
      !isWorldDoorInteractionBusy(runtime) &&
      !isWorldObsidianBusy(runtime),
    'a native regular interaction is executing',
  );
  requireValue(
    !isWorldTeamRecoveryBusy(runtime) && (capturePending || !hasWorldTeamRecovery(runtime)),
    'a native team recovery is unfinished or executing',
  );
  requireValue(
    !isWorldTradeBusy(runtime) && (capturePending || !hasWorldTrades(runtime)),
    'a player trade is unfinished',
  );
  requireValue(!isWorldTeamFloorBusy(runtime), 'a native team floor transition is in progress');
  requireValue(!isWorldPortalBusy(runtime), 'a native portal teleport is pending');
  requireValue(!isWorldTeleportPointBusy(runtime), 'a native saved-point teleport is pending');
  requireValue(
    !isWorldSpecialFloorObjectivesBusy(runtime),
    'a native special-floor source mutation is in progress',
  );
  requireValue(!isWorldBossExitsBusy(runtime), 'a native boss exit mutation is executing or invalid');
  requireValue(
    capturePending || !hasWorldTeamFloorReward(runtime),
    'a native floor upgrade reward is pending',
  );
  requireValue(capturePending || !hasWorldUpgradePhase(runtime), 'a party upgrade phase is unfinished');
  requireValue(
    !isWorldDialogueBusy(runtime) && (capturePending || !hasWorldDialogues(runtime)),
    'an NPC dialogue is unfinished',
  );
  // Active and waiting paid units are explicit checkpoint state. Synchronous
  // creation/departure/relocation transitions remain unsafe capture boundaries.
  snapshotWorldActorMercenaries(runtime);
  requireValue(!isWorldSwitchBusy(runtime), 'a native switch action is in progress');
  requireValue(!isWorldTimerBusy(runtime), 'a shared world timer is in progress');
  requireValue(!isWorldObstacleBusy(runtime), 'an obstacle transaction is in progress');
  requireValue(!isWorldBombBusy(runtime), 'a bomb transaction is in progress');
  requireValue(!isWorldConsumableBusy(runtime), 'a consumable transaction is in progress');
  requireValue(!isWorldSeedBusy(runtime), 'a seed transaction is in progress');
  requireValue(!isWorldEnergyItemBusy(runtime), 'an energy-item transaction is in progress');
  requireValue(!isWorldBucketBusy(runtime), 'a bucket-liquid transaction is in progress');
  requireValue(!isWorldFishingNetBusy(runtime), 'a fishing-net transaction is in progress');
  requireValue(!isWorldTimeCompassBusy(runtime), 'a time-compass transaction is in progress');
  requireValue(!isWorldRecipeScrollBusy(runtime), 'a recipe-scroll transaction is in progress');
  requireValue(!isWorldCleansingBusy(runtime), 'a cleansing-stone transaction is in progress');
  requireValue(!isWorldShrineBusy(runtime), 'a shrine transaction is in progress');
  requireValue(!isWorldAltarBusy(runtime), 'an altar transaction is in progress');
  requireValue(!isWorldEndingBusy(runtime), 'a native final-source callback or continuation is pending');
  requireValue(!isWorldSurvivalStoneBusy(runtime), 'a native survival source callback is executing');
  requireValue(!isWorldSpringWaterBusy(runtime), 'a spring-water transaction is in progress');
  requireValue(
    !hasUnsettledWorldSpringWater(runtime),
    'a spring-water transaction has an unsettled irreversible write',
  );
  requireValue(
    !hasUnsettledWorldAltars(runtime),
    'an altar has an unsettled irreversible payment or weapon wear',
  );
  operations.set(runtime, true);
  try {
    return run();
  } finally {
    operations.delete(runtime);
  }
}

function assertIdle(runtime, actor, interactions) {
  const lock = interactions.locks.get(actor.id),
    fusion = interactions.fusionRoots.get(actor),
    retiredUpgrade = interactions.data.upgrade.phase?.records.some(
      (record) =>
        record.actorId === actor.id && record.boundToCurrentBody && record.retired && !record.locked,
    );
  requireValue(
    !hasWorldActorTrade(runtime, actor) || lock === 'trade',
    `player ${actor.id} has an unfinished trade`,
  );
  const deathLock =
    actor === getLocalActor(runtime) &&
    runtime.state.game.游戏状态 === '死亡界面' &&
    actor.attributes.允许移动 === 1;
  requireValue(
    !actor.isGrappling &&
      !actor.isTeleporting &&
      !actor.isPlacingObstacle &&
      !actor.itemTargetHandler &&
      !actor.grappleTimer &&
      !actor.playerAnimation?.正在动画 &&
      actor.attributes.允许移动 === (lock || deathLock ? 1 : 0),
    `player ${actor.id} has an unfinished action`,
    'CHECKPOINT_ACTOR_ACTION_BUSY',
  );
  if (actor === getLocalActor(runtime))
    requireValue(!actor.activeScrolls.size, 'local active scrolls have no checkpoint host binding');
  requireValue(!hasWorldActorShop(runtime, actor), `player ${actor.id} has an unfinished shop interaction`);
  requireValue(
    !hasWorldActorFusion(runtime, actor) || fusion,
    `player ${actor.id} has unproven fusion materials`,
  );
  requireValue(
    !hasWorldUpgrade(runtime, actor) || lock === 'upgrade' || retiredUpgrade,
    `player ${actor.id} has an unfinished upgrade choice`,
  );
  requireValue(
    !hasActorObstaclePlacement(runtime, actor),
    `player ${actor.id} has unfinished obstacle placement`,
  );
  requireValue(
    !hasWorldActorRepair(runtime, actor),
    `player ${actor.id} has an unfinished repair interaction`,
  );
  requireValue(
    !hasWorldActorWish(runtime, actor),
    `player ${actor.id} has an unfinished wishing-well interaction`,
  );
  requireValue(
    !hasWorldActorCleansing(runtime, actor),
    `player ${actor.id} has an unfinished cleansing-stone interaction`,
  );
  requireValue(
    !hasWorldActorShrine(runtime, actor),
    `player ${actor.id} has an unfinished shrine interaction`,
  );
  requireValue(!hasWorldActorAltar(runtime, actor), `player ${actor.id} has an unfinished altar interaction`);
  for (const item of new Set([
    ...actor.inventory.values(),
    ...actor.activePets,
    ...(fusion?.items ?? []),
    ...(fusion?.result ? [fusion.result] : []),
  ])) {
    const heldPet =
      fusion?.items.includes(item) && item instanceof runtime.types.宠物
        ? peekWorldFusionPetBundle(runtime, actor, item)
        : null;
    requireValue(
      !getItemOwner(item) || getItemOwner(item) === actor,
      'private item has another execution owner',
    );
    requireValue(
      !isWorldActorWeaponBusy(item) &&
        (!isPetInventoryOperationBusy(item) || (heldPet && !isPetInventoryMutationBusy(item))) &&
        !worldExplorationBusy(runtime, item),
      `item ${item.名称} has an unfinished action`,
    );
    if (!(item instanceof runtime.types.宠物)) continue;
    requireValue(isSupportedWorldActorPet(runtime, item), 'unsupported pet');
    const record = getWorldActorPet(runtime, item);
    requireValue(
      !record || (record.current() && !record.frame && !record.pending.size && !record.relocation.active),
      'pet has an unfinished or retired lifetime',
    );
    requireValue(
      actor.activePets.includes(item) === (item.是否已放置 === true) &&
        !(actor.activePets.includes(item) && actor.inventory.get(item.唯一标识) === item),
      'inconsistent pet membership',
    );
    requireValue(
      actor === getLocalActor(runtime) || !actor.activePets.includes(item) || record,
      'deployed pet has no rules-host lifetime',
    );
  }
}

function snapshotState(actor) {
  const defaults = createPlayerState(),
    state = {};
  for (const key of checkpointPlayerFields) state[key] = actor[key] ?? defaults[key];
  for (const key of checkpointSetFields) state[key] = [...state[key]];
  state.permanentBuffs = { ...state.permanentBuffs, 已获得效果: [...state.permanentBuffs.已获得效果] };
  return state;
}

/** Captures the original engine data, real bodies and their executable graph.
 * A headless engine observer retains its own record but is never counted as a body.
 */
export function saveHostCheckpoint(runtime, entries) {
  return exclusive(
    runtime,
    () => {
      const local = getLocalActor(runtime),
        world = runtime.state.world;
      const roster = [
        { actor: local, state: { downed: runtime.state.game.游戏状态 === '死亡界面' } },
        ...entries,
      ];
      const observer = runtime.players.localIsObserver === true;
      requireValue(
        ['游戏中', '死亡界面'].includes(runtime.state.game.游戏状态) &&
          !runtime.state.game.NPC互动中 &&
          !runtime.state.game.融合区物品.some(Boolean) &&
          !runtime.state.game.融合结果 &&
          !runtime.state.game.moveQueue?.length,
        'finish the current world interaction before saving',
      );
      requireValue(
        runtime.players.list().length <= 64 &&
          runtime.players.list().length === roster.length - (observer ? 1 : 0) &&
          new Set(roster.map(({ actor }) => actor)).size === roster.length &&
          roster.every(
            ({ actor }) => runtime.players.has(actor.id) && runtime.players.require(actor.id) === actor,
          ),
        'host roster is not the actor directory',
      );
      // Pending state is proven by pure adapters before any lock/gate is admitted.
      // Unsupported workflows are not cancelled or silently omitted to make a save succeed.
      const interactions = snapshotHostInteractions(runtime);
      const passiveScrolls = new Map();
      for (const { actor } of roster) {
        assertIdle(runtime, actor, interactions);
        if (actor !== local) passiveScrolls.set(actor, snapshotWorldActorScrolls(runtime, actor));
      }
      const seedPlants = snapshotNativeSeedPlants(runtime),
        seedSources = new Set(seedPlants.sources);
      const chargedPlants = snapshotChargedWandPlants(runtime),
        chargedSources = new Set(chargedPlants.sources);
      const trackingWind = snapshotWorldTrackingWind(runtime),
        windSources = new Set(trackingWind.sources);
      const mercenarySnapshots = snapshotWorldActorMercenaries(runtime),
        mercenaryIds = new Map(mercenarySnapshots.map(({ unit }, index) => [unit, `mercenary:${index}`]));
      requireValue(
        mercenarySnapshots.every(({ actor }) => roster.some((entry) => entry.actor === actor)),
        'mercenary owner is not in the host roster',
      );
      let privateTorches;
      try {
        privateTorches = checkpointPrivateTorches(runtime, roster);
      } catch (error) {
        if (typeof error.code !== 'string') error.code = 'CHECKPOINT_TORCH_STATE';
        throw error;
      }
      const timerLists = new Map([...world.所有地牢层].map(([floor, data]) => [floor, data.所有计时器]));
      timerLists.set(world.当前层数, world.所有计时器);
      const privateTorchIndexes = new Map(
        [...timerLists].map(([floor, timers]) => [
          floor,
          [...privateTorches].map((item) => timers.indexOf(item)).filter((index) => index >= 0),
        ]),
      );
      const privateWaterTimers = roster.map(({ actor }) => ({
          ownerId: actor.id,
          items:
            actor === local
              ? []
              : snapshotCheckpointPrivateWaterTimers(runtime, actor).map((entry) => ({
                  ...entry,
                  index:
                    entry.index -
                    (privateTorchIndexes.get(entry.floor) ?? []).filter((index) => index < entry.index)
                      .length,
                })),
        })),
        privateWaterTimerItems = new Set(
          privateWaterTimers.flatMap(({ ownerId, items }) => {
            const actor = roster.find((entry) => entry.actor.id === ownerId)?.actor;
            return items.map(({ id }) =>
              requireValue(
                [...actor.inventory.values()].find((item) => String(item.唯一标识) === id),
                'private water timer is missing from its owner inventory',
                'CHECKPOINT_WATER_TIMER_STATE',
              ),
            );
          }),
        );
      const floors = new Map(world.所有地牢层);
      floors.set(world.当前层数, {
        所有怪物: world.所有怪物,
        所有计时器: world.所有计时器,
        怪物状态表: world.怪物状态表,
        怪物动画状态: world.怪物动画状态,
        地牢数组: world.地牢,
      });
      const monsterIds = new Map();
      for (const [floor, data] of floors)
        for (const [index, monster] of data.所有怪物.entries()) {
          monsterIds.set(monster, { kind: 'monster', floor, index });
          if (Object.getPrototypeOf(monster) !== runtime.types.巨人怪物?.prototype) continue;
          requireValue(
            Array.isArray(monster.部位列表) && monster.部位列表.length === 3,
            'giant checkpoint needs its three original child roots',
          );
          for (const partIndex of [0, 1, 2]) {
            const child = resolveSurvivalCompoundRef(runtime, data, {
              monsterIndex: null,
              giantPart: { headIndex: index, partIndex },
            });
            requireValue(
              !monsterIds.has(child) && !data.所有怪物.includes(child),
              'giant child aliases a real roster root',
            );
            monsterIds.set(child, { kind: 'monster', floor, index, partIndex });
          }
        }
      for (const data of floors.values()) {
        for (const entity of [...data.所有怪物, ...data.所有计时器]) {
          requireValue(
            (!getWorldTrackingWind(runtime, entity) && !(entity instanceof runtime.types.追踪风弹弹头)) ||
              windSources.has(entity),
            'wind has no complete stable native execution graph',
          );
          requireValue(
            (!getChargedWandPlant(runtime, entity) && !(entity instanceof runtime.types.魔力远射植物)) ||
              chargedSources.has(entity),
            'charged plant has no complete stable native checkpoint graph',
          );
        }
        const roots = [
          ...data.所有计时器,
          ...data.地牢数组.flatMap((row) => row.map((cell) => cell.关联物品)).filter(Boolean),
        ];
        requireValue(
          !data.地牢数组.some((row) => row.some((cell) => privateTorches.has(cell.关联物品))),
          'private torch also occupies a ground cell',
        );
        requireValue(
          !roots.some(
            (item) =>
              (getWorldActorProjectileContext(runtime, item) &&
                !isCollectibleRetiredInventoryBomb(runtime, item) &&
                !seedSources.has(item) &&
                !chargedSources.has(item) &&
                !privateWaterTimerItems.has(item)) ||
              (getItemOwner(item) &&
                !privateTorches.has(item) &&
                !seedSources.has(item) &&
                !chargedSources.has(item) &&
                !privateWaterTimerItems.has(item) &&
                !interactions.survivalRoots.backupItems.includes(item) &&
                !(
                  interactions.ownedGround.has(item) &&
                  data.地牢数组 === world.地牢 &&
                  interactions.ownedGround.get(item).source.floor === world.当前层数 &&
                  data.地牢数组[interactions.ownedGround.get(item).source.y]?.[
                    interactions.ownedGround.get(item).source.x
                  ]?.关联物品 === item &&
                  getItemOwner(item).id === interactions.ownedGround.get(item).actorId
                )),
          ),
          'pending owned world effects cannot yet be checkpointed',
          'CHECKPOINT_OWNED_WORLD_EFFECT_STATE',
        );
      }
      const game = createGameSave(getLocalGameSavePorts(runtime));
      const arena = interactions.data.survival.arena;
      game.生存挑战激活 = arena !== null;
      game.序列化生存挑战备份单元格 = [...(arena?.backups ?? []), ...(arena?.extraBackups ?? [])].map(
        (backup) => ({
          x: backup.x,
          y: backup.y,
          类型: backup.类型,
          背景类型: backup.背景类型,
          墙壁: { ...backup.墙壁 },
          关联物品标识: backup.itemId,
          关联怪物索引: backup.monsterIndex,
          颜色索引: backup.颜色索引,
          标识: backup.标识,
          ...(interactions.data.survival.version === 2 ? { giantPart: backup.giantPart } : {}),
        }),
      );
      omitCheckpointPrivateTorchTimers(game, privateTorches);
      omitCheckpointPrivateWaterTimers(
        game,
        privateWaterTimers.flatMap(({ items }) => items),
      );
      for (const [floor, data] of floors) {
        const record = game.所有地牢层数据[floor];
        requireValue(
          record &&
            record.序列化怪物列表.length === data.所有怪物.length &&
            isTimedMonsterReferenceList(
              record.计时怪物引用,
              record.序列化怪物列表,
              record.序列化物品列表.length,
            ) &&
            record.序列化物品列表.length + (record.计时怪物引用?.length ?? 0) ===
              data.所有计时器.filter((item) => !privateTorches.has(item) && !privateWaterTimerItems.has(item))
                .length &&
            record.序列化地牢格子.length === data.地牢数组.length,
          'native world serialization omitted an entity',
          'CHECKPOINT_WORLD_ENTITY_STATE',
        );
      }
      const serialize = (item) =>
        requireValue(runtime.rules.persistence.序列化物品(item), 'native item serialization failed');
      const arrivalUnits = new Map(
        mercenarySnapshots
          .filter(({ phase }) => phase === 'arrival')
          .map(({ unit }) => [
            unit,
            requireValue(
              runtime.rules.persistence.序列化怪物(unit, 0, []),
              'native mercenary serialization failed',
            ),
          ]),
      );
      const actors = roster.map(({ actor, state }) => ({
        id: actor.id,
        downed: state.downed === true,
        state: snapshotState(actor),
        lastMoveDirection: actor.lastMoveDirection ?? null,
        activeScrolls: passiveScrolls.get(actor) ?? [],
        timedItems: privateWaterTimers.find(({ ownerId }) => ownerId === actor.id)?.items ?? [],
        teleportPoints: copyTeleportPoints(actor.teleportPoints ?? []),
        items: [
          ...new Set([
            ...actor.inventory.values(),
            ...actor.activePets,
            ...(interactions.fusionRoots.get(actor)?.items ?? []),
            ...(interactions.fusionRoots.get(actor)?.result
              ? [interactions.fusionRoots.get(actor).result]
              : []),
          ]),
        ].map(serialize),
        inventory: [...actor.inventory.values()].map((item) => String(item.唯一标识)),
        equipment: [...actor.equipment]
          .filter(([, item]) => item)
          .map(([slot, item]) => ({ slot, id: String(item.唯一标识) })),
        pets: actor.activePets.map((pet) => String(pet.唯一标识)),
        statuses: [],
        petStatuses: [],
        petState: [],
      }));
      const records = checkpointItemRecords(
        JSON.parse(
          JSON.stringify([game.所有地牢层数据, actors.map((a) => a.items), [...arrivalUnits.values()]]),
        ),
      );
      const sources = [],
        corrosionSources = new Map();
      function reference(value) {
        if (value == null) return null;
        const actor = roster.find(({ actor }) => actor === value || actor.position === value)?.actor;
        if (actor) return { kind: 'actor', id: actor.id };
        if (mercenaryIds.has(value)) return { kind: 'mercenary', id: mercenaryIds.get(value) };
        if (monsterIds.has(value)) return monsterIds.get(value);
        if (value instanceof runtime.types.物品) {
          const id = String(value.唯一标识),
            record = JSON.parse(JSON.stringify(serialize(value)));
          if (!records.has(id)) {
            const owner = getItemOwner(value);
            requireValue(
              !owner || roster.some((entry) => entry.actor === owner),
              'retained item source has an unknown owner',
            );
            requireValue(
              !(value instanceof runtime.types.宠物) && !isWorldActorWeaponBusy(value),
              'unsupported detached pet or busy source',
            );
            records.set(id, record);
            sources.push({ ownerId: owner?.id ?? null, record });
          } else
            requireValue(
              checkpointRecordKey(records.get(id)) === checkpointRecordKey(record),
              'source item identity conflicts with the saved graph',
            );
          return { kind: 'item', id, ...(typeof value.激活中 === 'boolean' ? { active: value.激活中 } : {}) };
        }
        if (['string', 'number', 'boolean'].includes(typeof value)) return { kind: 'value', value };
        requireValue(
          Number.isSafeInteger(value.x) &&
            Number.isSafeInteger(value.y) &&
            Object.keys(value).every((key) => ['x', 'y'].includes(key)),
          'unsupported live source/target reference',
        );
        return { kind: 'point', x: value.x, y: value.y };
      }
      function statusRecord(status, expectedActor = null) {
        const context = getStatusContext(status);
        const snare = snapshotWorldFishingNetStatus(runtime, status);
        if (snare) {
          requireValue(
            !expectedActor && context?.actor === null && status.来源 === null,
            'world snare is not a player effect',
          );
          const trap = reference(snare.trap);
          requireValue(
            trap?.kind === 'item' && !getItemOwner(snare.trap),
            'world snare source is not an unowned native trap',
          );
          return Object.fromEntries(
            ['类型', '颜色', '图标', '持续时间', '剩余回合', '强度']
              .map((key) => [key, status[key]])
              .concat([
                ['source', null],
                ['worldSnare', { version: 1, sourceId: trap.id, floor: snare.floor, x: snare.x, y: snare.y }],
              ]),
          );
        }
        requireValue(
          context &&
            !context.authoritative &&
            roster.some(({ actor }) => actor === context.actor) &&
            (!expectedActor || context.actor === expectedActor),
          'status is not owned live host state',
        );
        const charges = armorChargeEntries(status);
        const source =
          charges === null
            ? status.来源
            : (charges.find((entry) => entry.source?.唯一标识 != null)?.source ?? null);
        requireValue(
          context.actor === local ||
            !(source instanceof runtime.types.硫酸药水) ||
            getItemOwner(source) === context.actor,
          'remote acid-potion status source has no matching native owner',
        );
        const armorCharges = encodeArmorCharges(status, (item) => reference(item).id);
        let sourceReference;
        if (
          source &&
          !monsterIds.has(source) &&
          Object.getPrototypeOf(source) === runtime.types.腐蚀怪物?.prototype
        ) {
          requireValue(
            status.类型 === '腐蚀' &&
              (!status.关联怪物 || status.关联怪物 instanceof runtime.types.宠物) &&
              source.应用效果 === runtime.types.腐蚀怪物.prototype.应用效果 &&
              source.移除效果 === runtime.types.腐蚀怪物.prototype.移除效果 &&
              source.x === null &&
              source.y === null &&
              typeof source.强化 === 'boolean' &&
              Number.isFinite(source.腐蚀强度) &&
              source.腐蚀强度 > 0 &&
              Number.isSafeInteger(source.腐蚀持续) &&
              source.腐蚀持续 > 0 &&
              (getItemOwner(source) === context.actor || (context.actor === local && !getItemOwner(source))),
            'detached corrosion source has no original recipient and effect methods',
          );
          sourceReference = corrosionSources.get(source);
          const next = {
            kind: 'corrosion-source',
            version: 1,
            id: sourceReference?.id ?? corrosionSources.size,
            ownerId: context.actor.id,
            enhanced: source.强化,
            strength: source.腐蚀强度,
            duration: source.腐蚀持续,
          };
          requireValue(
            !sourceReference || checkpointRecordKey(next) === checkpointRecordKey(sourceReference),
            'corrosion source changed between retained statuses',
          );
          if (!sourceReference) {
            sourceReference = next;
            corrosionSources.set(source, next);
          }
        } else sourceReference = reference(source);
        return Object.fromEntries(
          ['类型', '颜色', '图标', '持续时间', '剩余回合', '强度']
            .map((key) => [key, status[key]])
            .concat(
              [['source', sourceReference]],
              armorCharges === undefined ? [] : [['armorCharges', armorCharges]],
            ),
        );
      }
      // Detached dialogue NPCs/occupants retain the original item identity without
      // being placed again. Existing private or exact-ground aliases are deduplicated.
      for (const source of interactions.sources) reference(source);
      for (const item of interactions.survivalRoots.backupItems) {
        requireValue(
          shouldTickWorldSurvivalSource(runtime, item) === false,
          'survival backup item is not a paused real source',
        );
        requireValue(reference(item)?.kind === 'item', 'survival backup is not a real item root');
      }
      for (const monster of interactions.survivalRoots.backupMonsters)
        requireValue(
          monsterIds.get(monster)?.floor === world.当前层数,
          'survival backup monster has no exact native world index',
        );
      for (const [index, { actor }] of roster.entries()) {
        const record = actors[index];
        record.statuses = actor.statuses.map((status) => statusRecord(status, actor));
        for (const pet of new Set([
          ...actor.inventory.values(),
          ...actor.activePets,
          ...(interactions.fusionRoots.get(actor)?.items ?? []),
          ...(interactions.fusionRoots.get(actor)?.result
            ? [interactions.fusionRoots.get(actor).result]
            : []),
        ]))
          if (pet instanceof runtime.types.宠物) {
            const status = actor.petStatuses.get(pet),
              id = String(pet.唯一标识);
            if (status) record.petStatuses.push({ ...statusRecord(status, actor), pet: id });
            record.petState.push({
              id,
              returning: pet.回到玩家 === true,
              damageSource: reference(pet.伤害来源缓存),
            });
          }
      }
      const summons = [];
      for (const { actor } of roster)
        for (const minion of actor.summons) {
          if (mercenaryIds.has(minion)) {
            requireValue(
              mercenarySnapshots.some(
                (entry) => entry.unit === minion && entry.actor === actor && entry.phase === 'active',
              ),
              'mercenary has inconsistent summons membership',
            );
            continue;
          }
          const ref = monsterIds.get(minion),
            record = getSkeletonMinion(runtime, minion);
          requireValue(
            ref &&
              record?.actor === actor &&
              record.current() &&
              record.committed &&
              !record.busy &&
              ref.floor === world.当前层数 &&
              minion.主人 === actor.position &&
              minion.生命周期 > 0,
            'summon has no stable supported execution lifetime',
          );
          summons.push({ ownerId: actor.id, floor: ref.floor, index: ref.index });
        }
      const seedOriginByTarget = new Map();
      for (const origin of seedPlants.statusOrigins) {
        requireValue(
          !seedOriginByTarget.has(origin.target) && isActorStatusActive(origin.status),
          'seed status origin has a duplicate target or retired native effect',
        );
        seedOriginByTarget.set(origin.target, origin);
      }
      const monsterState = (monster, status) => {
        return {
          ownerId: status ? (getStatusContext(status)?.actor?.id ?? null) : null,
          status: status ? statusRecord(status) : null,
          target: reference(monster.目标),
          hatred: reference(monster.仇恨),
          actions: monster.本回合行动次数 ?? 1,
        };
      };
      const monsters = [...monsterIds].map(([monster, { floor, index, partIndex }]) => ({
        floor,
        index,
        ...(partIndex === undefined ? {} : { partIndex }),
        ...monsterState(
          monster,
          seedOriginByTarget.get(monster)?.status ??
            (floors.get(floor).怪物状态表 ?? world.怪物状态表).get(monster),
        ),
      }));
      const seedPlantData = {
        ...seedPlants.data,
        statusOrigins: seedPlants.statusOrigins.map((origin) => {
          const target = requireValue(
              monsterIds.get(origin.target),
              'seed status origin has no genuine monster execution reference',
            ),
            plantId = String(origin.plant.唯一标识),
            source = seedPlants.data.plants.find((entry) => entry.id === plantId);
          requireValue(
            source &&
              source.kind === '荆棘丛' &&
              source.floor === target.floor &&
              origin.floor === target.floor &&
              (origin.statuses ?? world.怪物状态表).get(origin.target) === origin.status &&
              getStatusContext(origin.status)?.actor?.id === source.actorId &&
              origin.status.来源 === null,
            'seed status origin is not its exact native source-owned effect',
          );
          return { plantId, target: { ...target } };
        }),
      };
      const mercenaries = mercenarySnapshots.map(({ actor, unit, phase, status, travel }) => {
        const common = { id: mercenaryIds.get(unit), ownerId: actor.id, phase };
        if (phase === 'active') {
          const { floor, index } = requireValue(
            monsterIds.get(unit),
            'active mercenary is missing from the world',
          );
          return { ...common, ref: { floor, index } };
        }
        return { ...common, unit: arrivalUnits.get(unit), state: monsterState(unit, status), travel };
      });
      const saved = {
        format: HOST_CHECKPOINT_FORMAT,
        version: HOST_CHECKPOINT_VERSION,
        localId: local.id,
        engine: { role: observer ? 'observer' : 'player', actor: actors[0] },
        game,
        actors: actors.slice(1),
        sources,
        summons,
        monsters,
        mercenaries,
        interactions: interactions.data,
        execution: {
          randomState: runtime.state.game.随机数状态,
          gameState: runtime.state.game.游戏状态,
          customLevel: runtime.state.game.是否是自定义关卡,
          skipMonsterTurns: world.跳过怪物回合剩余次数 ?? 0,
          seedPlants: seedPlantData,
          chargedPlants: chargedPlants.data,
          trackingWind: { version: trackingWind.version, missiles: trackingWind.missiles },
        },
      };
      const serialized = JSON.stringify(saved);
      readHostCheckpoint(serialized);
      return serialized;
    },
    { capturePending: true },
  );
}

function leaseStatusType(runtime, actor, Base) {
  const world = runtime.state.world,
    dungeon = world.地牢,
    statuses = world.怪物状态表,
    attributes = actor.attributes,
    position = actor.position;
  const current = () =>
    runtime.state.world === world &&
    world.地牢 === dungeon &&
    world.怪物状态表 === statuses &&
    actor.attributes === attributes &&
    actor.position === position &&
    runtime.players.has(actor.id) &&
    runtime.players.require(actor.id) === actor;
  return class extends Base {
    更新状态() {
      if (current()) return super.更新状态();
    }
    移除状态() {
      if (current()) return super.移除状态();
    }
  };
}

/** Explicit validated checkpoint authority; no network event calls this entry point. */
export function restoreHostCheckpoint(runtime, serialized, register) {
  return exclusive(runtime, () => {
    requireValue(typeof register === 'function', 'restore requires a trusted actor registration port');
    const saved = readHostCheckpoint(serialized),
      prepared = prepareHostCheckpointWorld(runtime, saved);
    requireValue(runtime.state === prepared.previous, 'world changed while preparing checkpoint');
    const local = getLocalActor(runtime);
    // Data decoding/reference validation precede reset. Binding remains fallible:
    // server loaders hydrate a disposable candidate before publishing any authority.
    // Never apply this to a live room and then reuse its retired HostProtocol.
    for (const status of local.statuses) {
      status.进度条实例?.销毁?.();
      status.进度条实例 = null;
      retireActorStatusEffect(status);
    }
    for (const monster of runtime.state.world.所有怪物)
      for (const member of [monster, ...(monster.部位列表 ?? [])])
        retireActorStatusEffect(runtime.state.world.怪物状态表.get(member));
    runtime.rules.lifecycle.重置所有游戏状态();
    prepared.publish();
    const actors = new Map([[local.id, local]]);
    for (const record of checkpointOtherActors(saved))
      actors.set(record.id, register(record.id, prepared.states.get(record.id)));
    const resolve = (ref) => {
      if (!ref) return null;
      if (ref.kind === 'actor') return actors.get(ref.id).position;
      if (ref.kind === 'monster')
        return resolveSurvivalCompoundRef(
          runtime,
          runtime.state.world.所有地牢层.get(ref.floor),
          ref.partIndex === undefined
            ? { monsterIndex: ref.index, giantPart: null }
            : { monsterIndex: null, giantPart: { headIndex: ref.index, partIndex: ref.partIndex } },
        );
      if (ref.kind === 'mercenary') return prepared.mercenaries.get(ref.id);
      if (ref.kind === 'item') return prepared.items.get(ref.id);
      if (ref.kind === 'corrosion-source') return prepared.corrosionSources.get(ref.id);
      if (ref.kind === 'value') return ref.value;
      return { x: ref.x, y: ref.y };
    };
    const restoreStatus = (Type, actor, target, data) => {
      const charges = decodeArmorCharges(data, (id) => prepared.items.get(id));
      if (charges !== null && target !== actor)
        throw new TypeError('Only player statuses can restore armor charges');
      const source = resolve(data.source);
      const status = restoreCheckpointStatusEffect(Type, actor, target, data, source);
      if (charges !== null) restoreActorArmorCharge(status, charges);
      else if (data.类型 === '充能' && target === actor) restoreLegacyActorArmorCharge(status, source);
      if (data.source?.kind === 'item' && typeof data.source.active === 'boolean') {
        source.激活中 = data.source.active;
        if (data.source.active) source.状态效果 = status;
      }
      return status;
    };
    for (const [id, items] of prepared.privateItems)
      for (const item of items.values()) {
        // A saved preview is a display-only root, not an inventory member or executable item.
        // The fusion installer later binds only its temporary view domains, after pure checks.
        if (prepared.fusionRoots.get(id)?.preview === String(item.唯一标识)) continue;
        const actor = actors.get(id);
        if (actor === local) adoptLocalInventoryItem(runtime, actor, item);
        else adoptWorldActorItem(runtime, actor, item, itemDomainsFor(runtime, actor));
      }
    restoreCheckpointLocalTorches(runtime, local);
    for (const record of checkpointOtherActors(saved))
      restoreWorldActorCheckpointScrolls(runtime, actors.get(record.id), record.activeScrolls ?? []);
    for (const [id, source] of prepared.corrosionSources) {
      const ownerId = prepared.corrosionOwners.get(id),
        actor = actors.get(ownerId);
      requireValue(
        actor && (actor !== local || !runtime.players.localIsObserver),
        'corrosion source has no restored real body',
      );
      bindItemContext(source, actor, {
        potion: actor === local ? getLocalPotionDomain(runtime).ports : itemDomainsFor(runtime, actor).potion,
      });
    }
    for (const { ownerId, record } of saved.sources)
      if (ownerId && ownerId !== local.id) {
        const actor = actors.get(ownerId);
        adoptWorldActorItem(
          runtime,
          actor,
          prepared.items.get(record.唯一标识符串),
          itemDomainsFor(runtime, actor),
        );
      }
    restoreHostInteractionOwners(runtime, saved, { actors, items: prepared.items });
    if ([3, 4, 5, 6, 7, 8].includes(saved.version) && saved.interactions.version === 8)
      prepareRestoredWorldSurvivalStoneStash(runtime, saved.interactions.survival);
    const seedPlantData = saved.execution.seedPlants ?? { version: 1, plants: [], statusOrigins: [] };
    const chargedPlantData = saved.execution.chargedPlants ?? { version: 1, plants: [] };
    for (const entry of seedPlantData.plants) {
      if (entry.itemOwnerId === null) continue;
      const actor = requireValue(actors.get(entry.itemOwnerId), 'seed item owner body is missing'),
        plant = requireValue(prepared.items.get(entry.id), 'seed item owner root is missing');
      if (getItemOwner(plant) === undefined)
        bindItemContext(
          plant,
          actor,
          actor === local ? getNativeSeedPlantLocalDomains(runtime) : itemDomainsFor(runtime, actor),
        );
      requireValue(getItemOwner(plant) === actor, 'seed plant item acquired another execution owner');
    }
    for (const entry of chargedPlantData.plants) {
      if (entry.itemOwnerId === null) continue;
      const actor = requireValue(actors.get(entry.itemOwnerId), 'charged plant item owner body is missing'),
        plant = requireValue(prepared.items.get(entry.id), 'charged plant item owner root is missing');
      if (getItemOwner(plant) === undefined)
        bindItemContext(
          plant,
          actor,
          actor === local ? getNativeSeedPlantLocalDomains(runtime) : itemDomainsFor(runtime, actor),
        );
      requireValue(getItemOwner(plant) === actor, 'charged plant acquired another execution owner');
    }
    const chargedPlantRestore = prepareRestoredChargedWandPlants(runtime, chargedPlantData, {
      actors,
      items: prepared.items,
    });
    const trackingWindRestore = prepareRestoredWorldTrackingWind(
      runtime,
      saved.execution.trackingWind ?? { version: 1, missiles: [] },
      {
        actors,
        monster: (floor, index) => runtime.state.world.所有地牢层.get(floor)?.所有怪物[index],
      },
    );
    try {
      const seedPlantRestore = prepareRestoredNativeSeedPlants(runtime, seedPlantData, {
          actors,
          items: prepared.items,
        }),
        seedOriginKey = (ref) =>
          `${ref.floor}:${ref.index}:${ref.partIndex === undefined ? 'head' : ref.partIndex}`,
        seedStatusOrigins = new Map(
          seedPlantData.statusOrigins.map((origin) => [seedOriginKey(origin.target), origin]),
        );
      for (const entry of saved.summons) {
        const actor = actors.get(entry.ownerId),
          minion = runtime.state.world.所有地牢层.get(entry.floor).所有怪物[entry.index];
        const lease = bindSkeletonMinion(runtime, minion, createSkeletonMinionLifetime(runtime, actor));
        if (shouldTickWorldSurvivalMonster(runtime, minion) === false) lease.commitRestoredStash();
        else lease.commit();
      }
      for (const entry of saved.mercenaries ?? [])
        if (entry.phase === 'active')
          bindRestoredWorldActorMercenary(
            runtime,
            actors.get(entry.ownerId),
            prepared.mercenaries.get(entry.id),
          );
      for (const record of checkpointActorRecords(saved)) {
        const actor = actors.get(record.id),
          Type = leaseStatusType(runtime, actor, statusTypeFor(runtime, actor));
        for (const data of record.statuses) actor.statuses.push(restoreStatus(Type, actor, actor, data));
        for (const data of record.petStatuses) {
          const pet = prepared.items.get(data.pet);
          const PetType = actor === local ? Type : getWorldActorPet(runtime, pet).statusType();
          actor.petStatuses.set(pet, restoreStatus(PetType, actor, pet, data));
        }
        for (const data of record.petState)
          Object.assign(prepared.items.get(data.id), {
            回到玩家: data.returning,
            伤害来源缓存: resolve(data.damageSource),
          });
      }
      const restoreMonsterState = (
        monster,
        entry,
        targetScope = { targetFloor: entry.floor, detached: false },
      ) => {
        Object.assign(monster, {
          目标: resolve(entry.target),
          仇恨: resolve(entry.hatred),
          本回合行动次数: entry.actions,
        });
        if (!entry.status) return null;
        // Older checkpoints hydrate effects without invoking the monster's receive hook.
        if (entry.status.类型 === '恐惧' && monster.类型 === '恐惧怪物') return null;
        if (entry.status.类型 === '冻结' && monster.类型 === '炸弹怪物') {
          monster.携带炸弹 = false;
          monster.图标 = runtime.state.render.图标映射.怪物;
          monster.基础移动距离 = 1;
        }
        const seedOrigin = seedStatusOrigins.get(seedOriginKey(entry));
        if (seedOrigin)
          return restoreNativeSeedPlantStatus(
            runtime,
            seedPlantRestore,
            seedOrigin,
            monster,
            entry.status,
            resolve(entry.status.source),
          );
        if (entry.status.worldSnare) {
          requireValue(entry.ownerId === null, 'world snare cannot inherit a player owner');
          return restoreWorldFishingNetStatus(
            runtime,
            monster,
            entry.status,
            prepared.items.get(entry.status.worldSnare.sourceId),
            targetScope,
          );
        }
        const actor = actors.get(entry.ownerId);
        const Base =
          actor === local || entry.partIndex !== undefined
            ? statusTypeFor(runtime, actor)
            : createWorldActorProjectileContext(runtime, actor).createStatusType();
        const Type = leaseStatusType(runtime, actor, Base);
        return restoreStatus(Type, actor, monster, entry.status);
      };
      for (const entry of saved.monsters) {
        const floor = runtime.state.world.所有地牢层.get(entry.floor);
        const monster = resolveSurvivalCompoundRef(
            runtime,
            floor,
            entry.partIndex === undefined
              ? { monsterIndex: entry.index, giantPart: null }
              : { monsterIndex: null, giantPart: { headIndex: entry.index, partIndex: entry.partIndex } },
          ),
          status = restoreMonsterState(monster, entry);
        if (status) floor.怪物状态表.set(monster, status);
      }
      commitRestoredNativeSeedPlants(runtime, seedPlantRestore);
      commitRestoredChargedWandPlants(runtime, chargedPlantRestore);
      trackingWindRestore.commit();
      const armArrivals = [],
        directory = runtime.players,
        restoredWorld = runtime.state.world,
        restoredDungeon = restoredWorld.地牢;
      for (const entry of saved.mercenaries ?? []) {
        if (entry.phase !== 'arrival') continue;
        const actor = actors.get(entry.ownerId),
          unit = prepared.mercenaries.get(entry.id),
          status = restoreMonsterState(unit, entry.state, {
            targetFloor: entry.travel.toFloor,
            fromFloor: entry.travel.fromFloor,
            detached: true,
          }),
          ports = createWorldTeamFloorPorts(
            runtime,
            actor,
            () =>
              !runtime.disposed &&
              runtime.players === directory &&
              runtime.state.world === restoredWorld &&
              restoredWorld.地牢 === restoredDungeon,
          );
        armArrivals.push(ports.mercenary.owned.restoreArrival(unit, entry.travel, status));
      }
      // No timer is armed until the complete private/source/status graph exists.
      prepareNativeBucketLiquids(runtime);
      prepareNativeFishingNets(runtime);
      for (const arm of armArrivals) arm();
      stageHostInteractions(runtime, saved, { actors, items: prepared.items });
      // Interface failures cannot trigger a second state application or a second resource payment.
      try {
        refreshNetworkConveyors(runtime, collectNetworkWorldItems(runtime.state.world).values());
        const menu = getLocalMainMenuPorts(runtime);
        hideMainMenuContainer(menu.dom);
        markGameInProgress(menu.dom);
        getDeathOverlayElement(runtime.platform.document)?.remove();
        for (const status of local.statuses) presentCheckpointStatusEffect(status);
        runtime.rules.canvas.初始化canvas();
        runtime.rules.inventory.更新背包显示();
        runtime.rules.equipment.更新装备显示();
        runtime.rules.camera.更新视口();
        runtime.rules.canvas.更新界面状态();
        runtime.rules.renderer.绘制();
        if (saved.execution.gameState === '死亡界面') presentCheckpointDeathPanel(runtime);
      } catch (error) {
        runtime.platform.console?.warn?.('宿主检查点已恢复，界面刷新失败', error);
      }
      runtime.state.game.随机数状态 = saved.execution.randomState;
      return { restored: true, floor: runtime.state.world.当前层数, actorIds: [...actors.keys()] };
    } catch (error) {
      try {
        trackingWindRestore.discard();
      } finally {
        throw error;
      }
    }
  });
}
