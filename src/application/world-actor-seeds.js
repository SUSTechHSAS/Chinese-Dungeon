import { ActorDirectory } from '../core/player-directory.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor, itemDomainsFor, playerBodies } from './actor-rules.js';
import { bindItemContext, getItemOwner, releaseItemContext } from '../features/items/ownership.js';
import { getLocalItemLifecycleDomain } from './item-lifecycle.js';
import { getLocalStatusEffectPorts } from './player-status-effect.js';
import { destroyActorInventoryItem, collectActorInventoryItem } from './player-items.js';
import { findNearbyPlacement } from '../world/nearby-placement.js';
import { canMoveInStraightLine } from '../features/world/straight-line.js';
import { getWorldActorNavigation } from './world-actor-targeting.js';
import { usePlantingSeed } from '../features/items/planting-seeds.js';
import { useThornSeed } from '../features/items/thorn.js';
import {
  prepareNativeSeedPlant,
  getNativeSeedPlant,
  discardNativeSeedPlant,
  isNativeSeedPlantBusy,
} from './world-actor-seed-plants.js';

const names = ['护卫种子', '远射种子', '荆棘种子'];
const plantNames = ['护卫植物', '远射植物', '荆棘丛'];
const active = new WeakSet(),
  lives = new WeakMap();
const integer = (value, minimum = 0) => Number.isSafeInteger(value) && value >= minimum;
const finite = (value, minimum = 0) => Number.isFinite(value) && value >= minimum;
export const isWorldSeedBusy = (runtime) => active.has(runtime) || isNativeSeedPlantBusy(runtime);

/** Recognition is distinct from permission, so an altered native seed never falls back locally. */
export function nativePlantingSeedKind(runtime, item) {
  return item
    ? (names.find(
        (name) => runtime.types[name] && Object.getPrototypeOf(item) === runtime.types[name].prototype,
      ) ?? null)
    : null;
}
export const routesNativePlantingSeed = (runtime, item) =>
  runtime.players instanceof ActorDirectory && nativePlantingSeedKind(runtime, item) !== null;

function life(runtime) {
  if (!lives.has(runtime)) {
    const state = { alive: true };
    lives.set(runtime, state);
    runtime.onDispose?.(() => {
      state.alive = false;
    });
  }
  return lives.get(runtime);
}
function nativeData(data) {
  if (
    !(data instanceof Map) ||
    Object.getPrototypeOf(data) !== Map.prototype ||
    data.get !== Map.prototype.get ||
    data.set !== Map.prototype.set ||
    data.has !== Map.prototype.has ||
    data[Symbol.iterator] !== Map.prototype[Symbol.iterator] ||
    Object.hasOwn(data, 'size')
  )
    return false;
  try {
    Map.prototype.has.call(data, '耐久');
    return true;
  } catch {
    return false;
  }
}
function sameData(data, values) {
  return (
    nativeData(data) &&
    data.size === values.size &&
    [...values].every(([key, value]) => data.has(key) && Object.is(data.get(key), value))
  );
}
function nativeMethods(runtime, item, kind) {
  const base = runtime.types.物品?.prototype;
  return (
    nativePlantingSeedKind(runtime, item) === kind &&
    item.使用 === runtime.types[kind].prototype.使用 &&
    item.安全销毁 === base?.安全销毁 &&
    item.取消装备 === base?.取消装备
  );
}
function validSeed(kind, item) {
  const data = item.自定义数据;
  if (
    !nativeData(data) ||
    typeof item.强化 !== 'boolean' ||
    [...data.values()].some((value) => typeof value === 'number' && !Number.isFinite(value))
  )
    return false;
  if (kind !== '荆棘种子') return data.get('耐久') == null || integer(data.get('耐久'), 1);
  return (
    integer(data.get('荆棘持续时间'), 1) &&
    finite(data.get('荆棘伤害')) &&
    finite(data.get('减速概率')) &&
    data.get('减速概率') <= 1 &&
    integer(data.get('减速回合'))
  );
}
function registered(runtime, actor) {
  return (
    runtime.players instanceof ActorDirectory &&
    actor &&
    runtime.players.has(actor.id) &&
    runtime.players.require(actor.id) === actor &&
    (actor === runtime.players.local || isWorldActor(runtime, actor))
  );
}
function capture(runtime, actor) {
  const world = runtime.state.world;
  return {
    runtime,
    actor,
    world,
    directory: runtime.players,
    life: life(runtime),
    dungeon: world.地牢,
    floor: world.当前层数,
    size: world.地牢大小,
    timers: world.所有计时器,
    attributes: actor.attributes,
    position: actor.position,
    inventory: actor.inventory,
    equipment: actor.equipment,
    pets: actor.activePets,
    petStatuses: actor.petStatuses,
    x: actor.position.x,
    y: actor.position.y,
  };
}
function graphCurrent(tx) {
  const { runtime, actor, world } = tx;
  return (
    tx.life.alive &&
    registered(runtime, actor) &&
    runtime.players === tx.directory &&
    !runtime.state.network?.联机模式 &&
    runtime.state.world === world &&
    world.地牢 === tx.dungeon &&
    world.当前层数 === tx.floor &&
    world.地牢大小 === tx.size &&
    world.所有计时器 === tx.timers &&
    actor.attributes === tx.attributes &&
    actor.position === tx.position &&
    actor.inventory === tx.inventory &&
    actor.equipment === tx.equipment &&
    actor.activePets === tx.pets &&
    actor.petStatuses === tx.petStatuses &&
    actor.position.x === tx.x &&
    actor.position.y === tx.y
  );
}
function standing(tx) {
  return graphCurrent(tx) && tx.actor.attributes.当前生命值 > 0 && tx.actor.attributes.允许移动 === 0;
}
function notice(tx, message, level, check) {
  check();
  if (tx.actor === getLocalActor(tx.runtime))
    tx.runtime.rules.notifications.显示通知.call(void 0, message, level);
  else tx.runtime.events?.emit?.('actor:notification', { id: tx.actor.id, message, level });
  check();
}
function exclusive(runtime, run) {
  active.add(runtime);
  try {
    return run();
  } finally {
    active.delete(runtime);
  }
}

/** Native seed features still own their single decrement; receipts distinguish notification
 * before payment from notification afterwards, and only an actual landed instance is admitted. */
export function useActorPlantingSeed(runtime, actor, item) {
  if (actor == null) throw new TypeError('Seed use requires an explicit actor');
  const kind = nativePlantingSeedKind(runtime, item);
  if (
    !registered(runtime, actor) ||
    isWorldSeedBusy(runtime) ||
    runtime.state.network?.联机模式 ||
    !kind ||
    !nativeMethods(runtime, item, kind) ||
    !validSeed(kind, item) ||
    actor.inventory.get(item.唯一标识) !== item ||
    (getItemOwner(item) && getItemOwner(item) !== actor) ||
    !integer(item.堆叠数量, 1) ||
    item.是否隐藏 ||
    !item.能否拾起 ||
    item.自定义数据.get('静默回合') > 0
  )
    return { used: false, code: 'INVALID_ITEM' };
  const tx = capture(runtime, actor);
  if (
    !standing(tx) ||
    !integer(tx.size, 1) ||
    tx.dungeon?.length !== tx.size ||
    !integer(tx.x) ||
    !integer(tx.y) ||
    tx.x >= tx.size ||
    tx.y >= tx.size ||
    !Array.isArray(tx.timers)
  )
    return { used: false, code: 'INVALID_ACTOR' };
  const inventory =
    actor === getLocalActor(runtime)
      ? getLocalItemLifecycleDomain(runtime).ports
      : itemDomainsFor(runtime, actor)?.inventory;
  if (!inventory) return { used: false, code: 'INVALID_OWNER' };
  if (!getItemOwner(item)) bindItemContext(item, actor, { inventory });
  const id = item.唯一标识,
    quantity = item.堆叠数量,
    data = item.自定义数据,
    values = new Map(data);
  const fields = new Map(
    ['强化', '能否拾起', '是否隐藏', '类型', '名称', '最大堆叠数量', '装备槽位', '已装备', 'isActive'].map(
      (key) => [key, item[key]],
    ),
  );
  let phase = 'pending',
    landed = null,
    committed = false;
  const created = new Map();
  const selected = () =>
    standing(tx) &&
    nativeMethods(runtime, item, kind) &&
    actor.inventory.get(id) === item &&
    getItemOwner(item) === actor &&
    item.唯一标识 === id &&
    item.自定义数据 === data &&
    sameData(data, values) &&
    [...fields].every(([key, value]) => Object.is(item[key], value)) &&
    item.堆叠数量 === quantity - (phase === 'paid' ? 1 : 0);
  const check = () => {
    if (!selected()) throw new TypeError('Seed selected inventory or world changed');
  };
  const assertActor = (selectedActor) => {
    if (selectedActor !== actor) throw new TypeError('Seed belongs to another actor');
    check();
  };
  const available = (x, y, considerPlayer = true) => {
    check();
    if (!integer(x) || !integer(y) || x >= tx.size || y >= tx.size) return false;
    const cell = tx.dungeon[y]?.[x];
    if (!cell || cell.关联物品 || cell.关联怪物) return false;
    if (
      playerBodies(runtime).some(
        (body) => (body !== actor || considerPlayer) && body.position.x === x && body.position.y === y,
      )
    )
      return false;
    if (
      playerBodies(runtime).some((body) =>
        body.activePets.some(
          (pet) =>
            pet.是否已放置 &&
            pet.层数 === tx.floor &&
            !pet.自定义数据?.get('休眠中') &&
            pet.x === x &&
            pet.y === y,
        ),
      )
    )
      return false;
    const result = runtime.rules.placement.位置是否可用.call(void 0, x, y, false, false);
    check();
    return result === true && tx.dungeon[y]?.[x] === cell && !cell.关联物品 && !cell.关联怪物;
  };
  const create = (name, configuration) => {
    check();
    const source = new runtime.types[name](configuration);
    created.set(source, null);
    check();
    return source;
  };
  const place = (source, x, y) => {
    check();
    if (!created.has(source) || !available(x, y, false)) return false;
    const record = prepareNativeSeedPlant(runtime, actor, source, {
      x,
      y,
      ...(actor === getLocalActor(runtime)
        ? { localDomains: { weapon: { status: getLocalStatusEffectPorts(runtime) } } }
        : {}),
    });
    created.set(source, record);
    const cell = tx.dungeon[y][x];
    const placed = runtime.rules.placement.放置物品到单元格.call(void 0, source, x, y);
    check();
    if (
      placed !== true ||
      tx.dungeon[y]?.[x] !== cell ||
      cell.关联物品 !== source ||
      source.x !== x ||
      source.y !== y
    ) {
      record.finish();
      return false;
    }
    if (!tx.timers.includes(source)) tx.timers.push(source);
    if (tx.timers.filter((timer) => timer === source).length !== 1) {
      record.finish();
      return false;
    }
    record.check();
    landed = record;
    return true;
  };
  const commitPayment = (selectedActor, source) => {
    if (
      selectedActor !== actor ||
      source !== item ||
      phase !== 'pending' ||
      !standing(tx) ||
      item.堆叠数量 !== quantity - 1
    )
      throw new TypeError('Seed payment is not the native single decrement');
    phase = 'paid';
    check();
  };
  const notify = (selectedActor, message, level) => {
    assertActor(selectedActor);
    notice(tx, message, level, check);
  };
  return exclusive(runtime, () => {
    try {
      let used;
      if (kind === '荆棘种子')
        used = useThornSeed(actor, item, {
          assertActor,
          commitPayment,
          world: {
            dungeon: tx.dungeon,
            size: tx.size,
            timers: {
              push(source) {
                check();
                if (!created.has(source)) throw new TypeError('Unknown seed timer');
                if (!tx.timers.includes(source)) tx.timers.push(source);
              },
            },
          },
          placement: { isAvailable: (x, y) => available(x, y, false), placeItem: place },
          pathfinding: {
            isLineAvailable(x1, y1, x2, y2, unknownRoomsBlock) {
              check();
              const result =
                actor === getLocalActor(runtime)
                  ? runtime.rules.movement.检查直线移动可行性.call(void 0, x1, y1, x2, y2, unknownRoomsBlock)
                  : canMoveInStraightLine(x1, y1, x2, y2, unknownRoomsBlock, {
                      world: { getDungeonSize: () => tx.size },
                      movement: {
                        getFeasibility:
                          () =>
                          (...args) => {
                            check();
                            const value = getWorldActorNavigation(runtime, actor).canMove(...args);
                            check();
                            return value;
                          },
                      },
                    });
              check();
              return result;
            },
          },
          types: { createBush: (configuration) => create('荆棘丛', configuration) },
          effects: {
            notify,
            planCellEffect(selectedActor, ...args) {
              assertActor(selectedActor);
              runtime.rules.effects.计划显示格子特效.call(void 0, ...args);
              check();
            },
          },
        });
      else
        used = usePlantingSeed(actor, item, kind === '护卫种子' ? '护卫植物' : '远射植物', {
          assertActor,
          commitPayment,
          getPlayerPosition: () => {
            check();
            return tx.position;
          },
          getPlacementFinder: () => () =>
            findNearbyPlacement({
              getOrigin: () => {
                check();
                return { x: tx.x, y: tx.y };
              },
              getSize: () => tx.size,
              isAvailable: available,
            }),
          getPlantType: (name) =>
            function NativePlant(configuration) {
              return create(name, configuration);
            },
          getPlaceItem: () => place,
          notify,
        });
      check();
      if (!used || phase !== 'paid' || !landed) return { used: false, code: 'PLACEMENT_REFUSED' };
      if (landed.commit() !== true) return { used: false, code: 'PLACEMENT_REFUSED' };
      if (quantity === 1) {
        destroyActorInventoryItem(runtime, actor, id, true);
        if (
          !standing(tx) ||
          actor.inventory.has(id) ||
          item.唯一标识 !== null ||
          item.堆叠数量 !== 0 ||
          [...actor.equipment.values()].includes(item)
        )
          return { used: false, code: 'CONSUMPTION_REFUSED' };
        releaseItemContext(item, actor);
      }
      if (!standing(tx) || !landed.current()) return { used: false, code: 'EXPIRED' };
      committed = true;
      return {
        used: true,
        x: landed.plant.x,
        y: landed.plant.y,
        id: String(landed.plant.唯一标识),
        remaining: quantity - 1,
      };
    } catch (error) {
      runtime.platform?.console?.warn?.('Native planting transaction refused', error);
      return { used: false, code: 'EXPIRED' };
    } finally {
      if (!committed) {
        for (const source of created.keys()) discardNativeSeedPlant(runtime, source);
        // Only reverse this exact decrement on the still-selected original stack. Arbitrary
        // callback effects, replacement graphs and externally changed counts are not restored.
        if (
          phase === 'paid' &&
          registered(runtime, actor) &&
          actor.inventory === tx.inventory &&
          actor.inventory.get(id) === item &&
          getItemOwner(item) === actor &&
          item.唯一标识 === id &&
          item.自定义数据 === data &&
          sameData(data, values) &&
          item.堆叠数量 === quantity - 1
        )
          item.堆叠数量 = quantity;
      }
    }
  });
}

/** The living current-cell reclaimer is not necessarily the original damage owner. */
export function reclaimActorSeedPlant(runtime, actor, plant) {
  const record = getNativeSeedPlant(runtime, plant);
  if (!record || !registered(runtime, actor) || isWorldSeedBusy(runtime) || runtime.state.network?.联机模式)
    return { used: false, code: 'INVALID_TARGET' };
  const index = plantNames.findIndex(
    (name) => Object.getPrototypeOf(plant) === runtime.types[name]?.prototype,
  );
  if (index < 0 || !record.current()) return { used: false, code: 'INVALID_TARGET' };
  const tx = capture(runtime, actor),
    cell = tx.dungeon[tx.y]?.[tx.x],
    data = plant.自定义数据,
    values = new Map(data),
    enhanced = plant.强化;
  if (
    !standing(tx) ||
    cell?.关联物品 !== plant ||
    plant.x !== tx.x ||
    plant.y !== tx.y ||
    (index < 2 && !integer(data.get('耐久'), 1))
  )
    return { used: false, code: 'INVALID_TARGET' };
  const check = () => {
    record.check();
    if (
      !standing(tx) ||
      tx.dungeon[tx.y]?.[tx.x] !== cell ||
      cell.关联物品 !== plant ||
      plant.自定义数据 !== data ||
      plant.强化 !== enhanced ||
      !sameData(data, values)
    )
      throw new TypeError('Seed reclaim target changed');
  };
  const before = [...tx.inventory].map(([id, item]) => ({
    id,
    item,
    count: item.堆叠数量,
    data: item.自定义数据,
    values: nativeData(item.自定义数据) ? new Map(item.自定义数据) : null,
  }));
  let portable,
    portableId,
    accepted = false;
  const matching = (item) =>
    nativePlantingSeedKind(runtime, item) === names[index] &&
    item.强化 === enhanced &&
    portable &&
    sameData(item.自定义数据, portable.自定义数据);
  const total = () =>
    [...tx.inventory.values()].reduce((count, item) => count + (matching(item) ? item.堆叠数量 : 0), 0);
  const rollback = () => {
    if (!registered(runtime, actor) || actor.inventory !== tx.inventory) return;
    if (
      portable &&
      tx.inventory.get(portableId) === portable &&
      portable.唯一标识 === portableId &&
      portable.堆叠数量 === 1
    ) {
      tx.inventory.delete(portableId);
      releaseItemContext(portable, actor);
    }
    for (const entry of before)
      if (
        entry.values &&
        tx.inventory.get(entry.id) === entry.item &&
        entry.item.唯一标识 === entry.id &&
        (!getItemOwner(entry.item) || getItemOwner(entry.item) === actor) &&
        entry.item.自定义数据 === entry.data &&
        sameData(entry.data, entry.values) &&
        matching(entry.item) &&
        entry.item.堆叠数量 === entry.count + 1
      )
        entry.item.堆叠数量 = entry.count;
  };
  return exclusive(runtime, () => {
    try {
      return (
        record.run(() => {
          check();
          portable = new runtime.types[names[index]](
            index === 2
              ? { 堆叠数量: 1, 强化: enhanced }
              : { 数量: 1, 耐久: data.get('耐久'), 强化: enhanced },
          );
          // Native ranged-seed construction intentionally ignores arbitrary configuration. The
          // admitted recovery receipt restores only this known plant's enhancement, not a spread.
          portable.强化 = enhanced;
          portableId = portable.唯一标识;
          check();
          if (
            !nativeMethods(runtime, portable, names[index]) ||
            !validSeed(names[index], portable) ||
            portable.堆叠数量 !== 1
          )
            return { used: false, code: 'INVALID_SEED' };
          const count = total();
          if (!integer(count)) return { used: false, code: 'INVALID_INVENTORY' };
          const collected = collectActorInventoryItem(runtime, actor, portable, true);
          check();
          if (collected !== true || total() !== count + 1)
            return { used: false, code: 'CAPACITY_OR_EXPIRED' };
          accepted = true;
          record.finish();
          if (actor === getLocalActor(runtime)) runtime.rules.renderer.绘制.call(void 0);
          if (standing(tx))
            notice(tx, `成功回收了${names[index]}！`, '成功', () => {
              if (!standing(tx)) throw new TypeError('Seed reclaim actor changed');
            });
          return { used: true, reclaimed: true, kind: names[index] };
        }) || { used: false, code: 'EXPIRED' }
      );
    } catch (error) {
      runtime.platform?.console?.warn?.('Native seed reclaim refused', error);
      return { used: accepted, code: accepted ? 'PRESENTATION_FAILED' : 'EXPIRED' };
    } finally {
      if (!accepted) rollback();
    }
  });
}
