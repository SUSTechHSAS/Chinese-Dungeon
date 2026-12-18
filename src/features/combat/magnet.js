import { readWeaponStat } from './weapon-stats.js';
import { getItemOwner } from '../items/ownership.js';
import {
  assignWeaponField,
  callWeaponPort,
  invokeWeaponEffect,
  invokeWeaponMethod,
  selectWeaponMethod,
} from './weapon-calls.js';
import {
  appendMagnetCollectionVisual,
  createMagnetCollectionContainer,
} from '../../ui/items/magnet-collection-visual.js';

function readData(scope, key) {
  const data = scope.item.自定义数据;
  const getter = selectWeaponMethod(scope, data, 'get');
  return invokeWeaponMethod(scope, data, getter, [key]);
}

function writeData(scope, key, valueFactory) {
  const data = scope.item.自定义数据;
  const setter = selectWeaponMethod(scope, data, 'set');
  const value = valueFactory();
  return invokeWeaponMethod(scope, data, setter, [key, value]);
}

/** A collector owns its original lock and presentation, not every item it once observed.
 * Ground items may legitimately be collected or handed away while another timer is pending.
 */
function collectionState(execution) {
  const { actor, item, ports } = execution;
  const owner = getItemOwner(item);
  const data = item.自定义数据;
  const id = item.唯一标识;
  const inventory = callWeaponPort(execution, ports, 'getInventory');
  const attributes = callWeaponPort(execution, ports, 'getPlayerAttributes');
  const dungeon = callWeaponPort(execution, ports, 'getDungeon');
  const carried = inventory.get(id) === item;
  let locked = false;
  let cancelled = false;
  let destroying = false;
  let destroyedHere = false;
  let releaseWork;
  const visuals = new Set();
  const current = () =>
    !cancelled &&
    (!execution.isCurrent || execution.isCurrent()) &&
    getItemOwner(item) === owner &&
    item.自定义数据 === data &&
    (item.唯一标识 === id ||
      ((destroying || destroyedHere) && item.唯一标识 === null && inventory.get(id) !== item)) &&
    actor.inventory === inventory &&
    actor.attributes === attributes &&
    ports.getDungeon() === dungeon &&
    (!carried || destroying || destroyedHere || inventory.get(id) === item);
  const scope = Object.freeze({
    ...execution,
    check(target) {
      execution.check(target);
      if (!current()) throw new TypeError('Magnet actor, inventory or world lifetime changed');
    },
  });
  const finish = () => {
    if (locked) {
      locked = false;
      attributes.允许移动 = Math.max(0, attributes.允许移动 - 1);
    }
    releaseWork?.();
    releaseWork = undefined;
  };
  const cancel = () => {
    cancelled = true;
    finish();
    let failure;
    for (const visual of [...visuals]) {
      try {
        visual();
      } catch (error) {
        failure ??= error;
      }
    }
    if (failure) throw failure;
  };
  const run = (callback) => {
    try {
      if (!current()) return cancel();
      return callback();
    } catch (error) {
      try {
        cancel();
      } finally {
        throw error;
      }
    }
  };
  return {
    scope,
    inventory,
    dungeon,
    success: 0,
    finish,
    run,
    begin() {
      attributes.允许移动++;
      locked = true;
      if (ports.trackMagnetWork) releaseWork = callWeaponPort(scope, ports, 'trackMagnetWork');
    },
    visual(cleanup) {
      const release = () => {
        if (!visuals.delete(release)) return;
        cleanup();
      };
      visuals.add(release);
      return release;
    },
    schedule(callback, delay) {
      const timer = callWeaponPort(scope, ports, 'getSetTimeout');
      return invokeWeaponEffect(scope, timer, [() => run(callback), delay]);
    },
    destroy() {
      // Native last-durability destruction can run before a long collection finishes.
      // Only this destruction may detach the weapon without cancelling its committed work.
      destroying = true;
      try {
        invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getDestroyItem'), [id, true]);
        destroyedHere = inventory.get(id) !== item;
      } finally {
        destroying = false;
      }
    },
  };
}

function refundEnergy(scope) {
  const attributes = callWeaponPort(scope, scope.ports, 'getPlayerAttributes');
  const initial = callWeaponPort(scope, scope.ports, 'getInitialEnergy');
  scope.check();
  attributes.当前能量值 = Math.min(
    100,
    attributes.当前能量值 + (readData(scope, '能量消耗') / initial) * 100,
  );
  scope.check();
}

function spendEnergy(scope) {
  const spend = callWeaponPort(scope, scope.ports, 'getSpendEnergy');
  return invokeWeaponEffect(scope, spend, [readData(scope, '能量消耗')]);
}

function inventoryCount(scope, inventory) {
  return [...inventory.values()].reduce((sum, item) => {
    scope.check(item);
    const count = sum + (item.是否隐藏 ? 0 : 1);
    scope.check(item);
    return count;
  }, 0);
}

function canStack(scope, inventory, incoming) {
  for (const item of inventory.values()) {
    const method = selectWeaponMethod(scope, item, '可堆叠于', incoming);
    if (invokeWeaponMethod(scope, item, method, [incoming], incoming)) return true;
  }
  return false;
}

function collectItem(scope, item) {
  const collect = callWeaponPort(scope, scope.ports, 'getCollectItem');
  return invokeWeaponEffect(scope, collect, [item, true], item);
}

function clearCollectedCell(scope, entry, dungeon) {
  const { 单元格: cell, 物品: item, x, y } = entry;
  if (dungeon[y]?.[x] !== cell || cell.关联物品 !== item) return;
  assignWeaponField(scope, cell, '关联物品', null);
  const itemType = callWeaponPort(scope, scope.ports, 'getCellTypes').物品;
  if (cell.类型 === itemType) assignWeaponField(scope, cell, '类型', null);
}

function playCollectionVisual(scope, item, parent) {
  appendMagnetCollectionVisual(parent, item, {
    getDocument: () => callWeaponPort(scope, scope.ports, 'getDocument'),
    getIconHTML: (collected) => {
      const iconHtml = callWeaponPort(scope, scope.ports, 'getIconHTML');
      return invokeWeaponEffect(scope, iconHtml, [collected.显示图标], collected);
    },
    getCellSize: () => callWeaponPort(scope, scope.ports, 'getCellSize'),
    getCameraX: () => callWeaponPort(scope, scope.ports, 'getCameraX'),
    getCameraY: () => callWeaponPort(scope, scope.ports, 'getCameraY'),
    getCanvas: () => callWeaponPort(scope, scope.ports, 'getCanvas'),
    getEffectsContainer: () => callWeaponPort(scope, scope.ports, 'getEffectsContainer'),
  });

  const animate = callWeaponPort(scope, scope.ports, 'getCreateItemAnimation');
  const getTarget = callWeaponPort(scope, scope.ports, 'getBackpackButton');
  invokeWeaponEffect(scope, animate, [parent, getTarget]);
  invokeWeaponEffect(scope, callWeaponPort(scope, scope.ports, 'getRefreshInventory'));
  invokeWeaponEffect(scope, callWeaponPort(scope, scope.ports, 'getDraw'));
}

function prepareVisual(scope, item, state) {
  const present = scope.ports.presentMagnetCollection;
  // Keep the local DOM creation/animation order. A world actor has a world-space presentation
  // port and never constructs a local backpack icon or consults the local backpack button.
  const parent = present
    ? null
    : createMagnetCollectionContainer(() => callWeaponPort(scope, scope.ports, 'getDocument'));
  let cleanup;
  return {
    release: state.visual(() => cleanup?.()),
    play() {
      if (present) cleanup = invokeWeaponMethod(scope, scope.ports, present, [item], item);
      else {
        cleanup = () => parent.remove();
        playCollectionVisual(scope, item, parent);
      }
    },
  };
}

function pendingItemAvailable(scope, entry, state) {
  const { 物品: item, 单元格: cell, x, y } = entry;
  scope.check();
  if (state.dungeon[y]?.[x] !== cell || cell.关联物品 !== item) return false;
  const owner = getItemOwner(item);
  if (owner && owner !== scope.actor) return false;
  const available =
    item.能否拾起 && item.x === x && item.y === y && state.inventory.get(item.唯一标识) !== item;
  scope.check(item);
  return available;
}

function fullInventory(scope, item, state) {
  return (
    inventoryCount(scope, state.inventory) >= callWeaponPort(scope, scope.ports, 'getInventoryCapacity') &&
    !canStack(scope, state.inventory, item)
  );
}

function stopFull(scope, state, refund) {
  if (refund && state.success === 0) refundEnergy(scope);
  state.finish();
  invokeWeaponEffect(scope, callWeaponPort(scope, scope.ports, 'getNotify'), [
    '背包已满，停止吸取！',
    '警告',
  ]);
}

function collectNext(scope, pending, index, state, interval, animationDelay) {
  const { item: magnet, ports } = scope;
  // An item removed by another collector is not a full backpack and cannot stop the others.
  while (index < pending.length && !pendingItemAvailable(scope, pending[index], state)) index++;
  if (index >= pending.length) {
    if (state.success > 0) {
      invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getNotify'), [
        `磁铁吸取了 ${state.success} 个物品！`,
        '成功',
      ]);
    }
    if (readData(scope, '耐久') <= 0) {
      invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getNotify'), [
        `${magnet.名称} 已损坏！`,
        '警告',
      ]);
    }
    state.finish();
    return;
  }

  if (fullInventory(scope, pending[index].物品, state)) return stopFull(scope, state, true);
  state.schedule(() => {
    const entry = pending[index];
    if (!pendingItemAvailable(scope, entry, state))
      return collectNext(scope, pending, index + 1, state, interval, animationDelay);
    if (fullInventory(scope, entry.物品, state)) return stopFull(scope, state, true);
    const visual = prepareVisual(scope, entry.物品, state);
    if (collectItem(scope, entry.物品)) {
      clearCollectedCell(scope, entry, state.dungeon);
      state.success++;
      visual.play();
      state.schedule(() => {
        collectNext(scope, pending, index + 1, state, interval, animationDelay);
        visual.release();
      }, interval);
    } else {
      // v1535 does not refund a collection-hook refusal (only a capacity precheck).
      stopFull(scope, state, false);
      visual.release();
    }
  }, animationDelay);
}

/** Magnet is a delayed inventory workflow, not a standard attack settlement. */
export function useMagnet(scope, _targets, user = callWeaponPort(scope, scope.ports, 'getPlayer')) {
  const { item: magnet, ports } = scope;
  if (getItemOwner(magnet) && user !== scope.actor.position)
    throw new TypeError('Magnet user must belong to the bound weapon actor');
  scope.check(user);
  if (scope.isRetired?.()) return false;

  if (readData(scope, '冷却剩余') > 0) {
    invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getNotify'), ['磁力还未充能完毕！', '警告']);
    return false;
  }
  if (readData(scope, '耐久') <= 0) {
    invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getNotify'), ['磁铁的魔力已经耗尽。', '错误']);
    return false;
  }
  if (ports.canStartMagnet && !callWeaponPort(scope, ports, 'canStartMagnet')) return false;
  const state = collectionState(scope);
  scope = state.scope;
  return state.run(() => {
    if (!spendEnergy(scope)) {
      invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getNotify'), [
        '能量不足，无法激活磁铁！',
        '错误',
      ]);
      return false;
    }

    const range = readData(scope, '吸取范围');
    const radius = Math.ceil(range / 2);
    const pending = [];
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx === 0 && dy === 0) continue;
        const x = user.x + dx;
        const y = user.y + dy;
        if (
          x < 0 ||
          x >= callWeaponPort(scope, ports, 'getSize') ||
          y < 0 ||
          y >= callWeaponPort(scope, ports, 'getSize')
        )
          continue;
        const cell = callWeaponPort(scope, ports, 'getDungeon')[y]?.[x];
        const item = cell?.关联物品;
        if (getItemOwner(item) && getItemOwner(item) !== scope.actor) continue;
        scope.check(item);
        if (
          item &&
          item.能否拾起 &&
          invokeWeaponEffect(
            scope,
            callWeaponPort(scope, ports, 'getLineOfSight'),
            [user.x, user.y, x, y, range + 1],
            item,
          )
        ) {
          pending.push({ 物品: item, 单元格: cell, x, y, 距离: Math.abs(dx) + Math.abs(dy) });
        }
      }
    }
    pending.sort((a, b) => a.距离 - b.距离);

    if (pending.length === 0) {
      invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getNotify'), [
        '周围没有可吸取的物品。',
        '信息',
      ]);
      refundEnergy(scope);
      return false;
    }

    writeData(scope, '耐久', () => readData(scope, '耐久') - 1);
    if (readData(scope, '耐久') <= 0) state.schedule(() => state.destroy(), pending.length * 100 + 300);
    writeData(scope, '冷却剩余', () =>
      readWeaponStat(scope, magnet, 'getFinalWeaponCooldown', '最终冷却回合'),
    );
    invokeWeaponEffect(scope, callWeaponPort(scope, ports, 'getRefreshEquipment'));

    const animationDelay =
      typeof callWeaponPort(scope, ports, 'getOptionalGlobal', ['gsap']) !== 'undefined' ? 100 : 0;
    state.begin();
    collectNext(scope, pending, 0, state, 45, animationDelay);
    return true;
  });
}
