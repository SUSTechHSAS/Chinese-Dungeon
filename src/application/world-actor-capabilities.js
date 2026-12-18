import { createActorStatusType } from '../features/player/actor-status-effect.js';
import { collectPlayerItem, destroyPlayerItem } from '../features/inventory/actor-items.js';
import { dropPlayerItem } from '../features/inventory/actor-dropping.js';
import { sortPlayerInventory } from '../features/inventory/actor-inventory.js';
import { checkProtection } from '../features/combat/protection-check.js';
import { getLocalStatusEffectPorts } from './player-status-effect.js';
import {
  createActorInventoryCapabilityProvider,
  registerInventoryCapabilityProvider,
} from './player-inventory-selectors.js';
import { runActorInventoryOperation } from './player-items.js';
import {
  createActorLandingCapabilityProvider,
  registerLandingCapabilityProvider,
} from './player-landing-selectors.js';
import {
  createActorVisionCapabilityProvider,
  registerVisionCapabilityProvider,
} from './player-vision-selectors.js';
import {
  createActorDialogueCapabilityProvider,
  registerDialogueCapabilityProvider,
} from './player-dialogue-selectors.js';
import { isWorldActor, registerActorRules } from './actor-rules.js';
import { corrodeMonsterEquipment } from '../features/items/equipment-corrosion.js';
import { deductInventoryGold } from '../features/inventory/currency.js';
import { getActorGoldTotal } from '../features/monsters/thief-steal.js';
import {
  createActorThiefCapabilityProvider,
  registerThiefCapabilityProvider,
} from './player-thief-selectors.js';
import { removeStolenItem } from './monster-thief.js';
import { getLocalActor } from './actor-directory.js';
import { enterWorldActorSpecialRoom } from './special-room-entry.js';
import { getWorldGameEventForRuntime } from './game-events.js';
import { recordActorAudioWithRuntime } from './audio-feedback.js';
import { getWorldActorNotification, getWorldActorLog } from './world-actor-feedback.js';
import { failWorldActorRoomChallenge } from './room-challenges.js';
import { createActorWeaponPorts } from './weapon-domain.js';
import { createWorldActorWeaponDomain } from './world-actor-weapons.js';
import { getWorldActorNavigation } from './world-actor-targeting.js';
import { getWorldActorWeaponEntityMethod, sweepWorldActorAltars } from './world-actor-altars.js';
import { spendEnergy } from '../features/player/actor-resources.js';
import { nativeEnergyItemKind } from './world-actor-energy-items.js';
import { nativeBucketKind } from './world-actor-buckets.js';
import { nativeFishingNetKind } from './world-actor-fishing-net.js';
import { nativeTimeCompassKind } from './world-actor-time-compass.js';
import { nativeRecipeScrollKind } from './world-actor-recipe-scroll.js';
import { getActorPotionWaterEffect } from './potion-water.js';
import { updateWeaponCooldowns } from '../features/player/actor-cooldowns.js';
import { createActorPotionScope } from './potion-context.js';
import { registerPotionOwnerHealingGate } from '../features/items/potion-actions.js';
import { createActorArmorPorts } from './armor-domain.js';
import { bindItemContext, getItemOwner, releaseItemContext } from '../features/items/ownership.js';
import {
  createWorldActorScrollDomain,
  cancelWorldActorScrolls,
  sweepWorldActorScrolls,
} from './world-actor-scrolls.js';
import { burnWoodenScrolls } from '../features/inventory/scroll-burning.js';
import { bindWorldActorPet } from './world-actor-pets.js';
import {
  collectActorPetBundle,
  dropActorPetBundle,
  resumePetBundleMethods,
} from './world-actor-pet-items.js';
import { destroyActorPetBundle } from './world-actor-pet-destruction.js';
import {
  adoptWorldExplorationItem,
  worldExplorationKind,
  sweepWorldExplorationItems,
  detachWorldExplorationItem,
} from './world-actor-exploration.js';
import { beginWorldActorWarpGate } from './world-actor-warp-gate.js';
import { beginWorldActorShop, sweepWorldActorShop } from './world-actor-shop.js';
import { beginWorldActorRepair, isNativeRepairStation, sweepWorldActorRepair } from './world-actor-repair.js';
import { sweepWorldActorWish } from './world-actor-wishing-well.js';
import { beginWorldActorCleansing, sweepWorldActorCleansing } from './world-actor-cleansing-stone.js';
import { sweepWorldActorShrine } from './world-actor-shrine.js';
import { isNativePortableObstacle, sweepActorObstaclePlacement } from './world-actor-obstacles.js';
import { nativeInventoryBombKind } from './world-actor-bombs.js';
import { nativeConsumableKind } from './world-actor-consumables.js';
import { nativePlantingSeedKind } from './world-actor-seeds.js';
import { createWorldActorFusionCapabilities } from './world-actor-fusion.js';
import {
  createActorCraftingCapabilityProvider,
  registerCraftingCapabilityProvider,
} from './player-crafting-selectors.js';
import {
  createActorTradingCapabilityProvider,
  registerTradingCapabilityProvider,
} from './player-trading-selectors.js';
import {
  collectWorldExplorationItem,
  dropWorldExplorationItem,
} from './world-actor-exploration-inventory.js';
import {
  beginWorldActorDialogue,
  hasWorldActorDialogue,
  isNativeDialogueNpc,
  recordWorldActorDialogueItemPlaced,
  recordWorldActorDialogueJarContentPlaced,
  recordWorldActorDialogueSelfDestruct,
  requireWorldActorDialogueActionScope,
  sweepWorldActorDialogue,
} from './world-actor-dialogue.js';
import { createWorldActorDialogueActionProviders } from './world-actor-dialogue-actions.js';
import { deferWorldActorDialogueGrantAdoption } from './world-actor-dialogue-grants.js';
import {
  createActorDialogueSessionCapabilityProvider,
  registerDialogueSessionCapabilityProvider,
} from './player-dialogue-session-selectors.js';
import { registerDialogueActionCapabilityProvider } from './player-dialogue-action-selectors.js';
import { registerDialogueWorldCapabilityProvider } from './player-dialogue-world-selectors.js';
import { requestWorldTeamStairs } from './world-team-floor-transition.js';
import { beginWorldActorFeeNpc, nativeFeeNpcKind } from './world-actor-fee-npc.js';
import { capturePickupCollection, capturePickupStackMethod } from './pickup-animation.js';

/**
 * Everything the rules need to act on another player's body (application/world-actors.js) as on
 * the local player: their own status effects, backpack, landing on a cell, cave vision. Effects
 * settle on that player. Panels and progress bars are projected from their private state;
 * original sounds, notifications and logs produce owner-only receipts for that player's client.
 */
const noop = () => undefined;

/** Status progress bars belong to the local HUD; another player's statuses have none. */
class NoProgress {
  更新() {}
  销毁() {}
}

function damageFor(runtime, actor) {
  return (amount, source) => runtime.rules.combat.伤害玩家.call(void 0, amount, source, actor);
}

function destroyFor(runtime, actor) {
  return (id, direct) => runActorInventoryOperation(runtime, actor, 'destroyItem', id, direct);
}

/**
 * What a status's source does each turn, acting on this player. A potion acts on the player
 * passed to it (its domain is this player's, see itemDomains); a corrosion monster wears this
 * player's gear. Other sources are written for the local player (rune circles) and would act on
 * the local player instead, so they do nothing on another player's body.
 */
function sourceEffect(runtime, actor, source, name) {
  if (source instanceof runtime.types.药水类)
    return (...args) => Reflect.apply(source[name], source, [actor, ...args]);
  if (source instanceof runtime.types.腐蚀怪物) {
    if (name === '移除效果') return () => true;
    const ports = {
      data: {
        get materials() {
          return runtime.data.材质;
        },
      },
      effects: {
        getLog: () => getWorldActorLog(runtime, actor),
        getDestroy: () => destroyFor(runtime, actor),
        getRefreshEquipment: () => noop,
      },
    };
    return () => corrodeMonsterEquipment(actor, source, ports);
  }
  return noop;
}

function createStatusPorts(runtime, actor) {
  const local = getLocalStatusEffectPorts(runtime);
  return {
    ...local,
    effects: {
      ...local.effects,
      getDamage: () => damageFor(runtime, actor),
      getLog: () => getWorldActorLog(runtime, actor),
      getNotify: () => getWorldActorNotification(runtime, actor),
      getDestroyItem: () => destroyFor(runtime, actor),
      getBurnWoodenScrolls: () => () =>
        burnWoodenScrolls(actor, {
          getScrollType: () => runtime.types.卷轴类,
          getWoodMaterial: () => runtime.data.材质.木质,
          getItemName: (_selected, item) => item.获取名称,
          getDestroy: () => destroyFor(runtime, actor),
          getNotify: () => getWorldActorNotification(runtime, actor),
          getRefreshInventory: () => noop,
          getRefreshEquipment: () => noop,
        }),
      getRefreshEquipment: () => noop,
      getProgressType: () => NoProgress,
      getApplySource: (_actor, source) => sourceEffect(runtime, actor, source, '应用效果'),
      getRemoveSource: (_actor, source) => sourceEffect(runtime, actor, source, '移除效果'),
    },
    monsterMovement: {
      ...local.monsterMovement,
      effects: {
        ...local.monsterMovement.effects,
        // A monster this player frightened runs from this player; navigating is a world rule.
        getEscapeTarget: (_actor, monster) => (x, y, range) =>
          Reflect.apply(monster.选择逃离目标, monster, [x, y, range, getLocalActor(runtime)]),
        getPath: (_actor, monster) => (x, y) => {
          const path = Reflect.apply(monster.计算路径, monster, [x, y]);
          // A fear route is the active route, not a detour along the shorter chase path.
          // Keep separate arrays because the turn coordinator advances both of them.
          monster.通向目标路径 = path?.slice() ?? path;
          return path;
        },
      },
    },
  };
}

/**
 * The domains this player's own items run with (application/owned-local-items.js does the same
 * for the local player): a potion drunk, and the armor worn, act on this player.
 */
function itemDomains(runtime, actor, statusPorts, statusType) {
  const destroy = destroyFor(runtime, actor);
  const inventory = {
    world: {
      get dungeon() {
        return runtime.state.world.地牢;
      },
      get timers() {
        return runtime.state.world.所有计时器;
      },
      set timers(value) {
        runtime.state.world.所有计时器 = value;
      },
    },
    types: {
      get weapon() {
        return runtime.types.武器类;
      },
    },
    effects: {
      getItemName: (_actor, item) => item.获取名称,
      getLog: () => getWorldActorLog(runtime, actor),
      getRefreshInventory: () => noop,
      getRefreshEquipment: () => noop,
    },
  };
  const potionScope = createActorPotionScope(
    runtime,
    actor,
    {
      getNotify: () => getWorldActorNotification(runtime, actor),
      getLog: () => getWorldActorLog(runtime, actor),
      getDraw: () => runtime.rules.renderer.绘制,
      getRandom: () => runtime.state.game.prng,
      getDestroy: () => destroy,
      getCollect: () => (item, direct) =>
        runActorInventoryOperation(runtime, actor, 'collectItem', item, direct),
      getPlaceItem: () => runtime.rules.placement.放置物品到单元格,
      getPlaceMonster: () => runtime.rules.placement.放置怪物到单元格,
      getCellEffect: () => runtime.rules.effects.计划显示格子特效,
      getRefreshInventory: () => noop,
      getRefreshEquipment: () => noop,
      getEntityDamage: (_actor, entity) => entity.受伤,
      getRefreshPet: (_actor, pet) => pet.更新宠物管理窗口,
      getRestoreBackground: (_actor, entity) => entity.恢复背景类型,
      getItemName: (_actor, item) => item.获取名称,
    },
    statusPorts,
  );
  const armor = createActorArmorPorts(
    runtime,
    {
      getRandom: () => runtime.state.game.prng,
      getLog: () => getWorldActorLog(runtime, actor),
      getNotify: () => getWorldActorNotification(runtime, actor),
      getShowHUD: () => noop,
      getInitialEnergy: () => runtime.state.game.自定义全局设置.初始能量值,
      getDestroyItem: () => destroy,
      getRefreshEquipment: () => noop,
      getItemName: (_actor, item) => item.获取名称,
      getTargetDamage: (_actor, target) => target.受伤,
      getDamageActor: () => damageFor(runtime, actor),
      getRender: () => runtime.rules.renderer.绘制,
    },
    statusPorts,
  );
  const weapon = worldWeaponPorts(runtime, actor, statusPorts, statusType);
  return { potionScope, domains: { inventory, potion: potionScope.ports, armor, weapon } };
}

function worldWeaponPorts(runtime, actor, statusPorts, statusType) {
  const navigation = getWorldActorNavigation(runtime, actor);
  return createActorWeaponPorts(
    runtime,
    actor,
    {
      getLog: () => getWorldActorLog(runtime, actor),
      getNotify: () => getWorldActorNotification(runtime, actor),
      getShowHUD: () => noop,
      getDestroyItem: () => destroyFor(runtime, actor),
      getRefreshInventory: () => noop,
      getRefreshEquipment: () => noop,
      getSpendEnergy: (selected) => (amount) =>
        spendEnergy(selected, amount, false, {
          getInfiniteEnergy: () =>
            selected.attributes.开发者模式 === true && selected.attributes.调试无限能量 === true,
          getInitialEnergy: () => runtime.state.game.自定义全局设置.初始能量值,
          getRefreshEquipment: () => noop,
          getNotify: () => getWorldActorNotification(runtime, actor),
        }),
      getWeaponName: (_selected, item) => Reflect.apply(item.获取名称, item, []),
      getStatusType: () => statusType,
      getCanStep: () => navigation.canMove,
      getLineOfSight: () => navigation.lineOfSight,
      getGridPath: () => navigation.gridPath,
      getStraightPath: () => navigation.straightPath,
      getQuickLine: () => navigation.quickLine,
      getEntityMethod: (selected, entity, name) =>
        getWorldActorWeaponEntityMethod(runtime, selected, entity, name),
    },
    statusPorts,
  );
}

/** Potions, armor and weapons this player takes into their backpack are bound to their domains. */
export function adoptWorldActorItem(runtime, actor, item, domains) {
  if (deferWorldActorDialogueGrantAdoption(runtime, actor, item)) return;
  if (worldExplorationKind(runtime, item)) return adoptWorldExplorationItem(runtime, actor, item, domains);
  if (!item || getItemOwner(item)) return;
  resumePetBundleMethods(item);
  if (
    isNativePortableObstacle(runtime, item) ||
    nativeInventoryBombKind(runtime, item) ||
    nativeConsumableKind(runtime, item) ||
    nativePlantingSeedKind(runtime, item) ||
    nativeEnergyItemKind(runtime, item) ||
    nativeBucketKind(runtime, item) ||
    nativeFishingNetKind(runtime, item) ||
    nativeTimeCompassKind(runtime, item) ||
    nativeRecipeScrollKind(runtime, item)
  )
    bindItemContext(item, actor, { inventory: domains.inventory });
  else if (typeof runtime.types.宠物 === 'function' && item instanceof runtime.types.宠物)
    bindWorldActorPet(runtime, actor, item, domains);
  else if (typeof runtime.types.卷轴类 === 'function' && item instanceof runtime.types.卷轴类)
    bindItemContext(item, actor, {
      inventory: domains.inventory,
      scroll: createWorldActorScrollDomain(runtime, actor, item, domains),
    });
  else if (item instanceof runtime.types.药水类)
    bindItemContext(item, actor, { inventory: domains.inventory, potion: domains.potion });
  else if (item instanceof runtime.types.防御装备类)
    bindItemContext(item, actor, { inventory: domains.inventory, armor: domains.armor });
  else if (item instanceof runtime.types.武器类)
    bindItemContext(item, actor, {
      inventory: domains.inventory,
      weapon: createWorldActorWeaponDomain(runtime, actor, item, domains.weapon),
    });
}

/** This player's weapons cool down on the world turn (features/world/turn-cycle.js). */
export function coolWorldActorWeapons(runtime, actor) {
  sweepWorldActorDialogue(runtime, actor);
  sweepActorObstaclePlacement(runtime, actor);
  sweepWorldActorShop(runtime, actor);
  sweepWorldActorRepair(runtime, actor);
  sweepWorldActorWish(runtime, actor);
  sweepWorldActorCleansing(runtime, actor);
  sweepWorldActorShrine(runtime, actor);
  sweepWorldActorAltars(runtime, actor);
  sweepWorldExplorationItems(runtime, actor);
  sweepWorldActorScrolls(runtime, actor);
  updateWeaponCooldowns(actor, {
    getTimeScrollType: () => runtime.types.时间卷轴,
    getGrapplingHookType: () => runtime.types.钩索,
    getRefreshEquipment: () => noop,
  });
}

/** A thief's hit on this player steals this player's gold and equipment (no longer theirs). */
function thiefProvider(runtime, actor) {
  return createActorThiefCapabilityProvider(actor, {
    countGold: (owner, Gold) => getActorGoldTotal(owner, Gold),
    deductGold: (owner, amount, Gold) => deductInventoryGold(owner, amount, () => Gold),
    stealItem: (owner, item) => {
      removeStolenItem(owner, item);
      cancelWorldActorScrolls(runtime, owner, item);
      releaseItemContext(item, owner);
    },
    notify: (selected, ...args) => getWorldActorNotification(runtime, selected)(...args),
    log: (selected, ...args) => getWorldActorLog(runtime, selected)(...args),
    refreshEquipment: noop,
    refreshInventory: noop,
  });
}

function inventoryEffects(runtime, actor, domains) {
  return {
    adoptCollectedItem: (selected, item) => adoptWorldActorItem(runtime, selected, item, domains),
    getOnCollect: (_actor, item) => item.当被收集,
    collectTarget: () => '玩家',
    getCanStack: (selected, item) => capturePickupStackMethod(runtime, selected, item, item.可堆叠于),
    getItemName: (_actor, item) => item.获取名称,
    getDestroyItem: (_actor, item) => item.安全销毁,
    getOnDrop: (_actor, item) => item.当被丢弃,
    // dropPlayerItem has already removed the inventory entry. Clean the captured scroll
    // generation here; it clears equipment flags itself immediately after this callback.
    getUnequip: (_selected, item) => () => cancelWorldActorScrolls(runtime, actor, item),
    getRefreshPet: (_actor, item) => item.更新宠物管理窗口,
    getPetType: () => runtime.types.宠物,
    getDeployedPets: (selected) => selected.activePets,
    // A full stack spills into the same player's backpack, not the local one.
    getCollect: () => (item, direct) =>
      runActorInventoryOperation(runtime, actor, 'collectItem', item, direct),
    getCollectionEffect: () => noop,
    getEvent: (selected) => getWorldGameEventForRuntime(runtime, selected),
    getRefreshInventory: () => noop,
    getRefreshEquipment: () => noop,
    getLog: () => getWorldActorLog(runtime, actor),
    getNotify: () => getWorldActorNotification(runtime, actor),
    getPositionAvailable: () => runtime.rules.placement.位置是否可用,
    getCanMove: () => runtime.rules.movement.检查移动可行性,
    getPlaceItem: () => runtime.rules.placement.放置物品到单元格,
    getCheckEasterEgg: () => noop,
    getRender: () => runtime.rules.renderer.绘制,
    getConfirm: () => () => true,
    getDisplayElement: () => null,
    textMode: () => false,
    terminalMode: () => false,
    easterEggTriggered: () => true,
    playCollectSound: (selected) => recordActorAudioWithRuntime(runtime, selected, '收集物品'),
    hideTooltip: noop,
    animateRemoval: noop,
  };
}

function inventoryProvider(runtime, actor, domains) {
  const effects = inventoryEffects(runtime, actor, domains);
  const world = {
    get size() {
      return runtime.state.world.地牢大小;
    },
    get dungeon() {
      return runtime.state.world.地牢;
    },
  };
  return createActorInventoryCapabilityProvider(actor, {
    collectItem: (selected, item, direct) => {
      // Another player's own item (bound to them) is theirs to pick up, not this player's.
      const owner = getItemOwner(item);
      if (owner && owner !== selected) return false;
      return capturePickupCollection(runtime, selected, item, () => {
        if (worldExplorationKind(runtime, item))
          return collectWorldExplorationItem(runtime, selected, item, direct, effects);
        return collectActorPetBundle(runtime, selected, item, direct, effects);
      });
    },
    destroyItem: (selected, id, direct) => destroyActorPetBundle(runtime, selected, id, direct, effects),
    // What this player drops becomes a world item again, free for anyone to pick up.
    dropItem: (selected, id) => {
      const item = selected.inventory.get(id);
      const dropped = worldExplorationKind(runtime, item)
        ? dropWorldExplorationItem(runtime, selected, id, world, effects)
        : dropActorPetBundle(runtime, selected, id, world, effects);
      if (dropped && item) {
        cancelWorldActorScrolls(runtime, selected, item);
        detachWorldExplorationItem(runtime, selected, item, true);
        releaseItemContext(item, selected);
      }
      return dropped;
    },
    sortInventory: (selected, silent) =>
      sortPlayerInventory(selected, silent, {
        refreshInventory: noop,
        notify: getWorldActorNotification(runtime, selected),
      }),
  });
}

function landingProvider(runtime, actor, statusType) {
  return createActorLandingCapabilityProvider(actor, {
    getDamage: (selected) => damageFor(runtime, selected),
    getStatusEffect: () => statusType,
    getLog: () => getWorldActorLog(runtime, actor),
    getNotify: () => getWorldActorNotification(runtime, actor),
    getRandom: () => runtime.state.game.prng,
    getDestroyItem: (selected) => destroyFor(runtime, selected),
    getRefreshEquipment: () => noop,
    getPotionArea: (selected) => getActorPotionWaterEffect(runtime, selected),
    getFailChallenge: (selected) => (room) => failWorldActorRoomChallenge(runtime, selected, room),
    getResetPlayer: () => noop,
    getSwitchFloor:
      (selected) =>
      (...args) => {
        const [floor, respawn, target, stairs] = args;
        if (runtime.players?.localIsObserver === true && stairs === true && !respawn && target == null) {
          const result = requestWorldTeamStairs(runtime, selected, floor);
          return result ?? { used: false, code: 'NO_FLOOR_AUTHORITY' };
        }
        return Reflect.apply(runtime.rules.floors.切换楼层, undefined, args);
      },
    getCollectItem: (selected) => (item) =>
      runActorInventoryOperation(runtime, selected, 'collectItem', item),
    getOneWayRoom: () => runtime.rules.turns.处理单向房间,
    getStartChallenge: () => runtime.rules.challenges.开始挑战,
    getEnterSpecialRoom: (selected) => (x, y) => enterWorldActorSpecialRoom(runtime, selected, x, y),
    getRemoveStatus: (_selected, status) => status.移除状态,
    getShowSign: () => noop,
    getUseItem: (selected, item) => {
      const cell = runtime.state.world.地牢[selected.position.y]?.[selected.position.x];
      const tags = runtime.data.单元格类型;
      if (
        runtime.players?.localIsObserver === true &&
        cell &&
        cell.关联物品 === item &&
        ((tags.楼梯下楼 != null && cell.类型 === tags.楼梯下楼) ||
          (tags.楼梯上楼 != null && cell.类型 === tags.楼梯上楼))
      )
        // Generated stairs already have 使用. Bind them here as well as the no-item floor fallback.
        return () => requestWorldTeamStairs(runtime, selected) ?? { used: false, code: 'NO_FLOOR_AUTHORITY' };
      return isNativeDialogueNpc(runtime, item) || nativeFeeNpcKind(runtime, item)
        ? () => Reflect.apply(item.使用, item, [selected])
        : item && Object.getPrototypeOf(item) === runtime.types.洗身砚?.prototype
          ? () => beginWorldActorCleansing(runtime, selected, item)
          : isNativeRepairStation(runtime, item)
            ? () => beginWorldActorRepair(runtime, selected, item)
            : item && Object.getPrototypeOf(item) === runtime.types.折跃门?.prototype
              ? () => beginWorldActorWarpGate(runtime, selected, item)
              : item?.使用;
    },
    getItemName: (_selected, item) => item.获取名称,
    getMonsterHealthBar: (_selected, monster) => monster.绘制血条,
    isDialogueOpen: (selected) => hasWorldActorDialogue(runtime, selected),
    hideTutorialSkip: noop,
    stopAutoMove: noop,
    enterTutorialRoom: noop,
  });
}

function protectFor(runtime, actor) {
  const ports = {
    getProtectionType: () => runtime.types.防化服,
    getPetType: () => runtime.types.宠物,
    getDestroyItem: (selected) => destroyFor(runtime, selected),
    getNotify: () => getWorldActorNotification(runtime, actor),
    getLog: () => getWorldActorLog(runtime, actor),
    getRefreshEquipment: () => noop,
    getRefreshPet: (_selected, pet) => pet.更新宠物管理窗口,
  };
  return (entity) => checkProtection(actor, entity, ports);
}

/** Register every per-player capability the rules use; called once per added body. */
export function registerWorldActorCapabilities(runtime, actor, { canHealOwner = () => true } = {}) {
  registerPotionOwnerHealingGate(
    actor,
    (selected) =>
      selected === actor &&
      isWorldActor(runtime, actor) &&
      actor.attributes.当前生命值 > 0 &&
      canHealOwner(selected) === true,
  );
  const statusPorts = createStatusPorts(runtime, actor);
  const statusType = createActorStatusType(actor, statusPorts);
  const { potionScope, domains } = itemDomains(runtime, actor, statusPorts, statusType);
  registerInventoryCapabilityProvider(runtime, actor, inventoryProvider(runtime, actor, domains));
  registerCraftingCapabilityProvider(
    runtime,
    actor,
    createActorCraftingCapabilityProvider(actor, createWorldActorFusionCapabilities(runtime, actor)),
  );
  registerTradingCapabilityProvider(
    runtime,
    actor,
    createActorTradingCapabilityProvider(
      actor,
      {
        openMerchantWindow: (selected, npc) => beginWorldActorShop(runtime, selected, npc),
        openAcquisitionWindow: (selected, npc) => beginWorldActorShop(runtime, selected, npc),
        runGamblerInteraction: (selected, npc) =>
          nativeFeeNpcKind(runtime, npc) === 'gambler' && beginWorldActorFeeNpc(runtime, selected, npc),
        runMercenaryInteraction: (selected, npc) =>
          nativeFeeNpcKind(runtime, npc) === 'mercenary' && beginWorldActorFeeNpc(runtime, selected, npc),
      },
      ['openMerchantWindow', 'openAcquisitionWindow', 'runGamblerInteraction', 'runMercenaryInteraction'],
    ),
  );
  registerLandingCapabilityProvider(runtime, actor, landingProvider(runtime, actor, statusType));
  registerVisionCapabilityProvider(
    runtime,
    actor,
    createActorVisionCapabilityProvider(actor, {
      getPath: () => runtime.rules.pathfinding.广度优先搜索路径,
      // Exploration is kept on the actor (revealedCells); the shared cell flag is the local view's.
      onReveal: noop,
    }),
  );
  registerThiefCapabilityProvider(runtime, actor, thiefProvider(runtime, actor));
  registerActorRules(runtime, actor, {
    statusType,
    protect: protectFor(runtime, actor),
    destroyItem: destroyFor(runtime, actor),
    potionScope,
    itemDomains: domains,
  });
  const Item = runtime.types?.物品;
  const Npc = runtime.types?.自定义NPC;
  if (
    typeof Item !== 'function' ||
    !Item.prototype ||
    typeof Npc !== 'function' ||
    !Npc.prototype ||
    !Object.prototype.isPrototypeOf.call(Item.prototype, Npc.prototype)
  ) {
    // Partial rules runtimes have no native NPC domain. Keep their old presence
    // adapter so landing skips NPC instanceof checks instead of fabricating types.
    registerDialogueCapabilityProvider(
      runtime,
      actor,
      createActorDialogueCapabilityProvider(actor, {
        isDialogueOpen: () => true,
        getNpcInteraction: () => noop,
      }),
    );
    return { statusType, domains };
  }
  const { actionProvider, worldProvider } = createWorldActorDialogueActionProviders(runtime, actor, {
    requireActionScope: (selected) => requireWorldActorDialogueActionScope(runtime, selected),
    onNpcSelfDestruct: (scope, receipt) =>
      recordWorldActorDialogueSelfDestruct(runtime, actor, scope, receipt),
    onItemPlaced: (scope, receipt) => recordWorldActorDialogueItemPlaced(runtime, actor, scope, receipt),
    onJarContentPlaced: (scope, receipt) =>
      recordWorldActorDialogueJarContentPlaced(runtime, actor, scope, receipt),
  });
  registerDialogueActionCapabilityProvider(runtime, actor, actionProvider);
  registerDialogueWorldCapabilityProvider(runtime, actor, worldProvider);
  registerDialogueSessionCapabilityProvider(
    runtime,
    actor,
    createActorDialogueSessionCapabilityProvider(actor, {
      openDialogue: (selected, configuration, npc) =>
        beginWorldActorDialogue(runtime, selected, npc, configuration),
    }),
  );
  registerDialogueCapabilityProvider(
    runtime,
    actor,
    createActorDialogueCapabilityProvider(actor, {
      isDialogueOpen: (selected) => hasWorldActorDialogue(runtime, selected),
      getNpcInteraction: (selected, npc) =>
        isNativeDialogueNpc(runtime, npc) || nativeFeeNpcKind(runtime, npc)
          ? () => Reflect.apply(npc.尝试互动, npc, [selected])
          : () => false,
    }),
  );
  return { statusType, domains };
}
