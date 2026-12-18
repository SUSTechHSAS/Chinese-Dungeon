import { equipPlayerItem, unequipPlayerItem } from '../features/inventory/equipment-state.js';
import { useInventoryPlayerItem } from '../features/inventory/actor-item-use.js';
import {
  assertItemOwner,
  getItemOwner,
  releaseItemContext,
  resolveItemDomain,
} from '../features/items/ownership.js';
import { getLocalActor } from './actor-directory.js';
import { getWorldActorNotification } from './world-actor-feedback.js';
import { itemDomainsFor } from './actor-rules.js';
import { adoptLocalInventoryItem } from './owned-local-items.js';
import { runActorInventoryOperation } from './player-items.js';
import { adoptWorldActorItem } from './world-actor-capabilities.js';
import { getActiveEquipment } from '../features/player/equipment-query.js';
import { getLocalPlayerItemUse } from './player-item-use.js';
import { beginWorldActorRepair, isNativeRepairStation } from './world-actor-repair.js';
import { beginActorObstaclePlacement, isNativePortableObstacle } from './world-actor-obstacles.js';
import { nativeInventoryBombKind, useActorInventoryBomb } from './world-actor-bombs.js';
import { nativeConsumableKind, useActorConsumable } from './world-actor-consumables.js';
import { nativePlantingSeedKind, useActorPlantingSeed } from './world-actor-seeds.js';
import { nativeEnergyItemKind, useActorEnergyItem } from './world-actor-energy-items.js';
import { nativeBucketKind, useActorBucket } from './world-actor-buckets.js';
import { nativeFishingNetKind, useActorFishingNet } from './world-actor-fishing-net.js';
import { nativeTimeCompassKind, useActorTimeCompass } from './world-actor-time-compass.js';
import { nativeRecipeScrollKind, useActorRecipeScroll } from './world-actor-recipe-scroll.js';
import { executeWorldDeveloperAction } from './world-developer.js';
import { nativeObsidianKind, useWorldActorObsidian } from './world-actor-obsidian.js';
import {
  burstWorldActorWeapon,
  cancelWorldActorWeaponBurst,
  isWorldActorWeaponBusy,
  observeWorldActorWeaponUse,
} from './world-actor-weapons.js';
import { getWorldActorNavigation } from './world-actor-targeting.js';
import { withMultiplayerPresentationBatch } from './presentation-batch.js';
import { cancelWorldActorGrapple } from './world-actor-grapple.js';
import { createWorldActorMobilityTraversal } from './world-actor-mobility-traversal.js';
import { cancelWorldActorSniper, fireWorldActorSniper } from './world-actor-sniper.js';
import { resolveWeaponScope } from './weapon-domain.js';
import {
  isSupportedWorldActorScroll,
  toggleWorldActorScroll,
  cancelWorldActorScrolls,
} from './world-actor-scrolls.js';
import { isSupportedWorldActorPet, notifyWorldActorAttackingPets } from './world-actor-pets.js';
import { useWorldActorPet } from './world-actor-pet-interactions.js';
import { giveActorPetBundle } from './world-actor-pet-items.js';
import {
  worldExplorationKind,
  worldExplorationBusy,
  detachWorldExplorationItem,
} from './world-actor-exploration.js';

/**
 * What another player (application/world-actors.js) does with the items in their backpack, as
 * decided by whoever runs the rules: drink a potion, put equipment on or take it off, drop an
 * item on their cell, or hand one to another player (the local player included). Equipping is
 * state only, as it is for plain items in v1535; armor then defends that player, since its domain
 * is theirs. Items whose use, equip or drop is written for the local player (some weapons, scrolls,
 * pets, torches, the treasure ring…) are refused with `unsupported` rather than run on the wrong
 * player.
 */
const noop = () => undefined;

/** An item in `actor`'s backpack by its 唯一标识, or that identifier's string form. */
export function findActorItem(actor, itemId) {
  if (typeof itemId === 'symbol') return actor.inventory.get(itemId) ?? null;
  for (const item of actor.inventory.values()) if (item.唯一标识?.toString() === itemId) return item;
  return null;
}

/**
 * Weapons whose use runs on the wielder's own weapon domain, checked by tools/coop-items.browser.mjs.
 * Remaining classes are tracked in migration/multiplayer-capabilities.json, not silently enabled.
 */
export const supportedWorldActorWeapons = Object.freeze([
  '武器类',
  '钢制长剑',
  '嗜血战斧',
  '橡木法杖',
  '吸血剑',
  '剧毒匕首',
  '荆棘鞭',
  '穿云箭',
  '喷火枪',
  '重力锤',
  '恐惧魔杖',
  '斜方刀',
  '大地猛击锤',
  '回旋镖',
  '扫帚',
  '冰霜法杖',
  '闪电链法杖',
  '雷电法杖',
  '陨石法杖',
  '火箭筒',
  '金币手枪',
  '神偷手',
  '磁铁',
  '魔法师法杖',
  '冲撞牛角',
  '钩索',
  '狙击金币枪',
  '追踪风弹',
  '充能魔杖',
  '死灵法杖',
]);

/** These native spells/utility weapons acquire their own area, NPC or ground-item targets. */
function selfCastingWeapon(runtime, item) {
  return [
    '冰霜法杖',
    '雷电法杖',
    '金币手枪',
    '神偷手',
    '磁铁',
    '魔法师法杖',
    '冲撞牛角',
    '钩索',
    '狙击金币枪',
    '追踪风弹',
    '充能魔杖',
    '死灵法杖',
  ].some((name) => Object.getPrototypeOf(item) === runtime.types[name]?.prototype);
}

function supportedWeapon(runtime, item) {
  return supportedWorldActorWeapons.some(
    (name) => Object.getPrototypeOf(item) === runtime.types[name]?.prototype,
  );
}

/** Equipment whose equip, unequip or drop callbacks act on the local player. */
function localOnlyEquipment(runtime, item) {
  return (
    (!worldExplorationKind(runtime, item) &&
      ['火把', '寻宝戒指'].some((name) => item instanceof runtime.types[name])) ||
    (item instanceof runtime.types.宠物 && !isSupportedWorldActorPet(runtime, item))
  );
}

export function useActorItem(runtime, actor, item, mode) {
  if (mode !== undefined && mode !== 'inventory' && mode !== 'equipment')
    return { used: false, code: 'INVALID_USE_MODE' };
  // An equipment intent chooses semantics, not an item/slot/page the client may authorize.
  // Old clients omitted the mode and retain the existing backpack-use path.
  if (
    mode === 'equipment' &&
    (!item.已装备 ||
      actor.inventory.get(item.唯一标识) !== item ||
      actor.equipment.get(item.装备槽位) !== item ||
      !getActiveEquipment(actor).includes(item))
  )
    return { used: false, code: 'STALE_EQUIPMENT' };
  if (item.是否隐藏) return { used: false };
  if (typeof runtime.types.调试工具 === 'function' && item instanceof runtime.types.调试工具)
    return executeWorldDeveloperAction(runtime, actor, { command: 'open' });
  if (nativeObsidianKind(runtime, item)) return useWorldActorObsidian(runtime, actor, item);
  if (nativeInventoryBombKind(runtime, item)) return useActorInventoryBomb(runtime, actor, item);
  if (nativeConsumableKind(runtime, item)) return useActorConsumable(runtime, actor, item);
  if (nativePlantingSeedKind(runtime, item)) return useActorPlantingSeed(runtime, actor, item);
  if (nativeEnergyItemKind(runtime, item)) return useActorEnergyItem(runtime, actor, item);
  if (nativeBucketKind(runtime, item)) return useActorBucket(runtime, actor, item);
  if (nativeFishingNetKind(runtime, item)) return useActorFishingNet(runtime, actor, item);
  if (nativeTimeCompassKind(runtime, item)) return useActorTimeCompass(runtime, actor, item);
  if (nativeRecipeScrollKind(runtime, item)) return useActorRecipeScroll(runtime, actor, item);
  if (isNativePortableObstacle(runtime, item)) return beginActorObstaclePlacement(runtime, actor, item);
  if (isNativeRepairStation(runtime, item)) return { used: beginWorldActorRepair(runtime, actor, item) };
  if (worldExplorationKind(runtime, item)) {
    if (worldExplorationBusy(runtime, item)) return { used: false, busy: true };
    adoptWorldActorItem(runtime, actor, item, itemDomainsFor(runtime, actor));
    return { used: item.使用() === true };
  }
  if (typeof runtime.types.宠物 === 'function' && item instanceof runtime.types.宠物) {
    if (!isSupportedWorldActorPet(runtime, item)) return { used: false, unsupported: true };
    adoptWorldActorItem(runtime, actor, item, itemDomainsFor(runtime, actor));
    return useWorldActorPet(runtime, actor, item);
  }
  if (typeof runtime.types.卷轴类 === 'function' && item instanceof runtime.types.卷轴类) {
    if (!isSupportedWorldActorScroll(runtime, item)) return { used: false, unsupported: true };
    adoptWorldActorItem(runtime, actor, item, itemDomainsFor(runtime, actor));
    return toggleWorldActorScroll(runtime, actor, item);
  }
  if (item instanceof runtime.types.武器类) {
    if (!supportedWeapon(runtime, item)) return { used: false, unsupported: true };
    if (!(actor.attributes.当前生命值 > 0) || !readyWeapon(runtime, actor, item)) return { used: false };
    adoptWorldActorItem(runtime, actor, item, itemDomainsFor(runtime, actor));
    if (mode === 'equipment') return useEquippedActorWeapon(runtime, actor, item);
    // Backpack and old clients deliberately do not invoke equipment burst enchantments.
    return {
      used: useWeaponTargets(runtime, actor, item, queryWeaponTargets(runtime, actor, item)).used,
    };
  }
  if (!(item instanceof runtime.types.药水类)) return { used: false, unsupported: true };
  // A potion put straight into the backpack (not picked up) is bound here, before it acts.
  adoptWorldActorItem(runtime, actor, item, itemDomainsFor(runtime, actor));
  const world = {
    get weather() {
      return runtime.state.world.当前天气效果;
    },
    get monsters() {
      return runtime.state.world.所有怪物;
    },
  };
  const effects = {
    getNotify: () => getWorldActorNotification(runtime, actor),
    getItemName: (_actor, selected) => selected.获取名称,
    getUseItem: (selectedActor, selected) => () => Reflect.apply(selected.使用, selected, [selectedActor]),
    getRefreshInventory: () => noop,
    getRefreshEquipment: () => noop,
    getRender: () => runtime.rules.renderer.绘制,
    hideTooltip: noop,
  };
  return { used: useInventoryPlayerItem(actor, item.唯一标识, world, effects) === true };
}

/** The original slot action has a volley branch; using the same item from the backpack does not.
 * Every shot is still a native weapon use: its own energy, durability, damage and cooldown settle
 * on the authenticated actor. The existing owned volley retains slot/page/floor and 200ms cadence.
 */
function useEquippedActorWeapon(runtime, actor, weapon) {
  const targets = queryEquippedWeaponTargets(runtime, actor, weapon);
  const level = weapon.自定义数据.get('附魔')?.find((entry) => entry.种类 === '连发附魔')?.等级;
  const count = Number.isSafeInteger(level) && level > 0 ? Math.min(level + 1, 32) : 1;
  if (count === 1 || targets.怪物 === null)
    return { used: useWeaponTargets(runtime, actor, weapon, targets).used };
  return {
    used: burstWorldActorWeapon(runtime, actor, weapon, count, () => {
      if (!readyWeapon(runtime, actor, weapon, true)) return false;
      const nextTargets = queryEquippedWeaponTargets(runtime, actor, weapon);
      // As in the original equipment volley, targetless utility use is not repeated after
      // the original targets disappear. A new page/item may never be substituted here.
      return nextTargets.怪物 !== null && useWeaponTargets(runtime, actor, weapon, nextTargets).used;
    }),
  };
}

export function equipActorItem(runtime, actor, item) {
  if (item.是否隐藏) return { equipped: false };
  if (worldExplorationBusy(runtime, item)) return { equipped: false, busy: true };
  if (localOnlyEquipment(runtime, item)) return { equipped: false, unsupported: true };
  // Rules hosts may insert an item directly instead of picking it up from a cell.
  adoptWorldActorItem(runtime, actor, item, itemDomainsFor(runtime, actor));
  if (worldExplorationKind(runtime, item)) return { equipped: item.装备() === true };
  return { equipped: equipPlayerItem(actor, item) };
}

/** A complete useSniper intent is one validated native shot, independent of any client UI. */
export function useActorSniper(runtime, actor, item, x, y) {
  if (
    Object.getPrototypeOf(item) !== runtime.types.狙击金币枪?.prototype ||
    !(actor.attributes.当前生命值 > 0) ||
    actor.inventory.get(item.唯一标识) !== item ||
    isWorldActorWeaponBusy(item)
  )
    return { used: false, killed: false };
  assertItemOwner(actor, item);
  adoptWorldActorItem(runtime, actor, item, itemDomainsFor(runtime, actor));
  return fireWorldActorSniper(runtime, resolveWeaponScope(item, runtime), x, y);
}

export function unequipActorItem(runtime, actor, item) {
  if (worldExplorationBusy(runtime, item)) return { unequipped: false, busy: true };
  if (localOnlyEquipment(runtime, item)) return { unequipped: false, unsupported: true };
  if (worldExplorationKind(runtime, item)) {
    adoptWorldActorItem(runtime, actor, item, itemDomainsFor(runtime, actor));
    return { unequipped: item.取消装备() === true };
  }
  if (typeof runtime.types.卷轴类 === 'function' && item instanceof runtime.types.卷轴类) {
    adoptWorldActorItem(runtime, actor, item, itemDomainsFor(runtime, actor));
    return { unequipped: item.取消装备() === true };
  }
  const unequipped = unequipPlayerItem(actor, item);
  if (unequipped) {
    cancelWorldActorWeaponBurst(item);
    cancelWorldActorGrapple(runtime, actor, item);
    cancelWorldActorSniper(runtime, actor, item);
  }
  return { unequipped };
}

export function dropActorItem(runtime, actor, item) {
  if (item.是否隐藏) return { dropped: false };
  if (localOnlyEquipment(runtime, item)) return { dropped: false, unsupported: true };
  if (isWorldActorWeaponBusy(item) || worldExplorationBusy(runtime, item))
    return { dropped: false, busy: true };
  if (worldExplorationKind(runtime, item))
    adoptWorldActorItem(runtime, actor, item, itemDomainsFor(runtime, actor));
  const dropped = runActorInventoryOperation(runtime, actor, 'dropItem', item.唯一标识) === true;
  if (dropped) cancelWorldActorSniper(runtime, actor, item);
  return { dropped };
}

/**
 * Pick up the item lying on this player's own cell, as the interact key does for the local player:
 * what was dropped there (walking onto a cell only collects items nobody dropped). Traps, NPCs,
 * stairs and other fixtures are not picked up.
 */
export function pickupActorItem(runtime, actor) {
  const cell = runtime.state.world.地牢[actor.position.y]?.[actor.position.x];
  const item = cell?.关联物品;
  if (
    !item ||
    !item.能否拾起 ||
    item.是否正常物品 === false ||
    item instanceof runtime.types.陷阱基类 ||
    ['NPC', '棋子', '楼梯'].includes(item.类型)
  )
    return { picked: false };
  const picked = runActorInventoryOperation(runtime, actor, 'collectItem', item) === true;
  if (picked && cell.关联物品 === item) {
    cell.类型 = null;
    cell.关联物品 = null;
    runtime.rules.renderer.绘制.call(void 0);
  }
  return { picked };
}

function readyWeapon(runtime, actor, weapon, insideBurst = false) {
  assertItemOwner(actor, weapon);
  return (
    actor.inventory.get(weapon.唯一标识) === weapon &&
    (insideBurst || !isWorldActorWeaponBusy(weapon)) &&
    weapon.堆叠数量 > 0 &&
    weapon.自定义数据.get('冷却剩余') == 0 &&
    (weapon.自定义数据.get('攻击目标数') > 0 || selfCastingWeapon(runtime, weapon))
  );
}

function queryWeaponTargets(runtime, actor, weapon) {
  if (selfCastingWeapon(runtime, weapon)) return { 怪物: null, 路径: null };
  return queryEquippedWeaponTargets(runtime, actor, weapon);
}

function queryEquippedWeaponTargets(runtime, actor, weapon) {
  const { ports } = resolveItemDomain(weapon, 'weapon');
  const range = ports.getFinalWeaponAttackRange(weapon);
  assertItemOwner(actor, weapon);
  return getWorldActorNavigation(runtime, actor).targets(weapon.自定义数据.get('攻击目标数'), range);
}

function useWeaponTargets(runtime, actor, weapon, targets) {
  if (!targets.怪物?.length && !selfCastingWeapon(runtime, weapon)) return { used: false, killed: false };
  assertItemOwner(actor, weapon);
  const world = runtime.state.world,
    dungeon = world.地牢;
  const keys = ['attributes', 'inventory', 'equipment', 'position', 'activePets', 'petStatuses'];
  const values = keys.map((key) => actor[key]);
  const result = observeWorldActorWeaponUse(weapon, () =>
    withMultiplayerPresentationBatch(runtime, () =>
      Reflect.apply(getLocalPlayerItemUse(runtime, actor, weapon), weapon, [
        targets.怪物,
        targets.路径,
        actor.position,
      ]),
    ),
  );
  if (
    result.used &&
    runtime.state.world === world &&
    world.地牢 === dungeon &&
    keys.every((key, index) => actor[key] === values[index])
  )
    notifyWorldActorAttackingPets(runtime, actor, targets.怪物);
  return result;
}

/** Without a direction, acquire targets independently for each ready weapon (the interact action).
 * A direction retains the adjacent-cell entry point. Every shot uses the wielder's full rules.
 */
export function attackWithActorWeapons(runtime, actor, dx, dy) {
  const automatic = dx === undefined && dy === undefined;
  const unit = (d) => d === -1 || d === 0 || d === 1;
  if (!automatic && (!unit(dx) || !unit(dy) || (dx === 0 && dy === 0))) return null;
  if (!(actor.attributes.当前生命值 > 0)) return null;
  const { x: fromX, y: fromY } = actor.position;
  const x = fromX + dx;
  const y = fromY + dy;
  const monster = automatic ? null : runtime.state.world.地牢[y]?.[x]?.关联怪物;
  if (
    !automatic &&
    (!monster ||
      !(monster.当前生命值 > 0) ||
      monster instanceof runtime.types.宠物 ||
      !createWorldActorMobilityTraversal(runtime, actor).edge(fromX, fromY, x, y, false, true))
  )
    return { attacked: false };
  const equipped = getActiveEquipment(actor).filter((item) => item?.类型 === '武器');
  const usable = equipped.filter((item) => supportedWeapon(runtime, item));
  if (equipped.length > 0 && usable.length === 0) return { attacked: false, unsupported: true };
  const domains = itemDomainsFor(runtime, actor);
  let attacked = false;
  let killed = false;
  for (const weapon of usable) {
    if ((!automatic && !(monster.当前生命值 > 0)) || !(actor.attributes.当前生命值 > 0)) break;
    if (!readyWeapon(runtime, actor, weapon) || !getActiveEquipment(actor).includes(weapon)) continue;
    adoptWorldActorItem(runtime, actor, weapon, domains);
    let shots = 0;
    const shoot = () => {
      if (!readyWeapon(runtime, actor, weapon, true)) return false;
      const targets =
        automatic || shots++ > 0
          ? queryWeaponTargets(runtime, actor, weapon)
          : monster.当前生命值 > 0
            ? { 怪物: [monster], 路径: [[{ x, y }]] }
            : { 怪物: null };
      const result = useWeaponTargets(runtime, actor, weapon, targets);
      if (result.used)
        killed =
          result.killed || (targets.怪物?.some((target) => !(target.当前生命值 > 0)) ?? false) || killed;
      return result.used;
    };
    const level = weapon.自定义数据.get('附魔')?.find((entry) => entry.种类 === '连发附魔')?.等级;
    // Normal enchantments are far below this bound; malformed/custom state cannot queue forever.
    const count = Number.isSafeInteger(level) && level > 0 ? Math.min(level + 1, 32) : 1;
    const used = count > 1 ? burstWorldActorWeapon(runtime, actor, weapon, count, shoot) : shoot();
    attacked = Boolean(used) || attacked;
  }
  return { attacked, killed: attacked && killed };
}

/** Back into a backpack, bound to that player's domains again. */
function keep(runtime, actor, item) {
  actor.inventory.set(item.唯一标识, item);
  if (actor === getLocalActor(runtime)) adoptLocalInventoryItem(runtime, actor, item);
  else adoptWorldActorItem(runtime, actor, item, itemDomainsFor(runtime, actor));
}

/**
 * Hand `item` from one player's backpack to another's. Equipped, active (a potion whose effect is
 * running) or local-only items are refused. When the recipient's backpack is full, whatever did
 * not fit stays with the giver. The local player's panels are refreshed on either side.
 */
export function giveActorItem(runtime, from, to, item) {
  if (from === to) return { given: false };
  if (item.是否隐藏) return { given: false };
  if (isSupportedWorldActorPet(runtime, item)) {
    const given = giveActorPetBundle(runtime, from, to, item);
    if (from === getLocalActor(runtime)) {
      runtime.rules.inventory.更新背包显示.call(void 0);
      runtime.rules.equipment.更新装备显示.call(void 0);
    }
    return { given };
  }
  if (isWorldActorWeaponBusy(item) || worldExplorationBusy(runtime, item))
    return { given: false, busy: true };
  if (item.已装备 || item.激活中 || localOnlyEquipment(runtime, item))
    return { given: false, unsupported: true };
  const owner = getItemOwner(item);
  if (owner && owner !== from) return { given: false };
  from.inventory.delete(item.唯一标识);
  cancelWorldActorScrolls(runtime, from, item);
  detachWorldExplorationItem(runtime, from, item);
  releaseItemContext(item, from);
  cancelWorldActorSniper(runtime, from, item);
  const given = runActorInventoryOperation(runtime, to, 'collectItem', item, true) === true;
  if (!given && item.堆叠数量 > 0) keep(runtime, from, item);
  if (from === getLocalActor(runtime)) {
    runtime.rules.inventory.更新背包显示.call(void 0);
    runtime.rules.equipment.更新装备显示.call(void 0);
  }
  return { given };
}
