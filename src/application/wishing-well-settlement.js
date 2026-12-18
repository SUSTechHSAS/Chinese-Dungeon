import { getLocalActor } from './actor-directory.js';
import { assertRuleActor, isWorldActor, itemDomainsFor } from './actor-rules.js';
import { runActorInventoryOperation } from './player-items.js';
import { adoptWorldActorItem } from './world-actor-capabilities.js';
import { adoptLocalInventoryItem } from './owned-local-items.js';
import { assertItemOwner, getItemOwner, releaseItemContext } from '../features/items/ownership.js';
import { deepClone } from '../features/items/cloning.js';

/** Native wishing exchanges reserve one real offering before collection, so its own slot is usable. */
export function beginWishingWellSettlement(runtime, actor, well, offering, base, valid = () => true) {
  assertRuleActor(runtime, actor, 'Wishing-well settlement');
  assertItemOwner(actor, offering);
  const inventory = actor.inventory,
    equipment = actor.equipment,
    attributes = actor.attributes;
  const world = runtime.state.world,
    dungeon = world?.地牢,
    floor = world?.当前层数,
    position = actor.position;
  const origin = { ...position },
    sourceId = offering.唯一标识,
    sourceData = offering.自定义数据;
  if (
    inventory.get(sourceId) !== offering ||
    !Number.isSafeInteger(offering.堆叠数量) ||
    offering.堆叠数量 <= 0
  )
    throw new TypeError('Invalid wishing-well offering');
  const entries = [...inventory].map(([id, item]) => ({ id, item, count: item.堆叠数量 }));
  const source = {
    id: sourceId,
    data: [...sourceData],
    count: offering.堆叠数量,
    equipped: offering.已装备,
    slot: offering.装备槽位,
    active: offering.isActive,
  };
  const created = new Set(),
    messages = [],
    placements = [];
  let consumed = false,
    queued = false,
    delivery = null,
    rewardId = null;
  const sameGraph = () =>
    (actor === getLocalActor(runtime) || isWorldActor(runtime, actor)) &&
    actor.inventory === inventory &&
    actor.equipment === equipment &&
    actor.attributes === attributes &&
    (!getItemOwner(offering) || getItemOwner(offering) === actor) &&
    offering.自定义数据 === sourceData;
  const check = () => {
    if (
      !sameGraph() ||
      !valid() ||
      runtime.state.world !== world ||
      world?.地牢 !== dungeon ||
      world?.当前层数 !== floor ||
      actor.position !== position ||
      position.x !== origin.x ||
      position.y !== origin.y ||
      !(attributes.当前生命值 > 0)
    )
      throw new TypeError('Wishing-well settlement expired');
  };
  const adopt = (item) => {
    if (getItemOwner(item) === actor) return;
    if (actor === getLocalActor(runtime)) adoptLocalInventoryItem(runtime, actor, item);
    else adoptWorldActorItem(runtime, actor, item, itemDomainsFor(runtime, actor));
  };
  const clone = (_actor, item) => {
    check();
    assertItemOwner(actor, item);
    const copy = runtime.rules.cloning.克隆物品.call(void 0, item);
    if (
      !copy ||
      copy === item ||
      copy.唯一标识 == null ||
      entries.some((entry) => entry.id === copy.唯一标识) ||
      Object.getPrototypeOf(copy) !== Object.getPrototypeOf(item)
    )
      throw new TypeError('Invalid wishing-well clone');
    created.add(copy);
    if (getItemOwner(copy) === actor) releaseItemContext(copy, actor);
    assertItemOwner(actor, copy);
    const values = {};
    for (const key of Object.keys(item))
      if (
        !['唯一标识', '显示元素', '已装备', '装备槽位', 'isActive'].includes(key) &&
        item[key] &&
        typeof item[key] === 'object'
      )
        values[key] = item[key];
    Object.assign(copy, deepClone(values));
    check();
    return copy;
  };
  const collect = (_actor, item) => {
    check();
    const before = new Map([...inventory.values()].map((entry) => [entry, entry.堆叠数量])),
      expected = item.堆叠数量;
    const accepted = runActorInventoryOperation(runtime, actor, 'collectItem', item, true);
    check();
    const gain = [...inventory.values()].reduce(
      (sum, entry) => sum + Math.max(0, entry.堆叠数量 - (before.get(entry) ?? 0)),
      0,
    );
    if (accepted && gain === expected) {
      delivery = 'inventory';
      rewardId = inventory.get(item.唯一标识) === item ? String(item.唯一标识) : null;
      return true;
    }
    if (accepted) throw new TypeError('Wishing-well collection did not deliver its receipt');
    return false;
  };
  const place = (_actor, item, x, y) => {
    check();
    const targets = [
      [x, y],
      [x, y - 1],
      [x + 1, y],
      [x, y + 1],
      [x - 1, y],
    ];
    for (const [px, py] of targets) {
      const cell = dungeon?.[py]?.[px];
      if (
        !cell ||
        cell.关联物品 ||
        cell.关联怪物 ||
        runtime.players
          ?.list()
          .some((other) => other !== actor && other.position.x === px && other.position.y === py)
      )
        continue;
      const previous = { 类型: cell.类型, 关联物品: cell.关联物品, 颜色索引: cell.颜色索引 };
      const entry = { cell, previous, item };
      placements.push(entry);
      if (getItemOwner(item) === actor) releaseItemContext(item, actor);
      const placed = runtime.rules.placement.放置物品到单元格.call(void 0, item, px, py);
      check();
      if (placed && cell.关联物品 === item) {
        delivery = 'ground';
        rewardId = String(item.唯一标识);
        return true;
      }
      if (cell.关联物品 === item) Object.assign(cell, previous);
      placements.pop();
    }
    return false;
  };
  const rollback = () => {
    if (consumed || !sameGraph()) return false;
    if (entries.some((entry) => getItemOwner(entry.item) && getItemOwner(entry.item) !== actor)) return false;
    if (
      entries.some(
        (entry) =>
          inventory.has(entry.id) &&
          inventory.get(entry.id) !== entry.item &&
          !created.has(inventory.get(entry.id)),
      )
    )
      return false;
    const previousIds = new Set(entries.map((entry) => entry.id));
    const extra = [...inventory].filter(([id, item]) => !previousIds.has(id) && !created.has(item));
    for (const entry of placements)
      if (runtime.state.world === world && world?.地牢 === dungeon && entry.cell.关联物品 === entry.item)
        Object.assign(entry.cell, entry.previous);
    inventory.clear();
    for (const entry of entries) {
      entry.item.堆叠数量 = entry.count;
      inventory.set(entry.id, entry.item);
    }
    for (const [id, item] of extra) inventory.set(id, item);
    offering.唯一标识 = source.id;
    offering.堆叠数量 = source.count;
    offering.已装备 = source.equipped;
    offering.装备槽位 = source.slot;
    offering.isActive = source.active;
    sourceData.clear();
    for (const [key, value] of source.data) sourceData.set(key, value);
    for (const item of created) if (getItemOwner(item) === actor) releaseItemContext(item, actor);
    return true;
  };
  const commit = () => {
    check();
    if (!queued || inventory.has(sourceId)) return false;
    inventory.set(sourceId, offering);
    adopt(offering);
    runActorInventoryOperation(runtime, actor, 'destroyItem', sourceId, true);
    check();
    if (inventory.get(sourceId) === offering || offering.唯一标识 !== null) return false;
    consumed = true;
    return true;
  };
  const effects = {
    ...base.effects,
    notify: (...args) => messages.push(() => base.effects.notify(...args)),
    planCellEffect: (...args) => messages.push(() => base.effects.planCellEffect(...args)),
    render() {},
  };
  const ports = {
    ...base,
    inventory: {
      ...base.inventory,
      clone,
      collect,
      place,
      destroy(_actor, id) {
        check();
        queued = id === sourceId;
        return queued;
      },
    },
    effects,
  };
  check();
  inventory.delete(sourceId);
  return {
    ports,
    commit,
    rollback,
    receipt: () => ({ delivery, rewardId }),
    flush() {
      if (!consumed) return;
      for (const show of [...messages, () => base.effects.render(actor)]) {
        try {
          show();
        } catch (error) {
          runtime.platform?.console?.warn?.('Wishing-well presentation observer failed', error);
        }
      }
    },
  };
}
