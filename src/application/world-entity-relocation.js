import { getItemOwner } from '../features/items/ownership.js';

const relocating = new WeakSet();

/** A relocation is not an AI action: it consumes no lifetime, cooldown, damage or random draw.
 * Managers retain their normal entry/return guards; only their own temporary empty footprint is
 * tolerated while this synchronous operation holds its reentrancy lock.
 */
export function createWorldEntityRelocation(runtime, entity, options) {
  let active = false;
  return {
    get active() {
      return active || relocating.has(entity);
    },
    move(x, y, check = () => {}) {
      if (active || relocating.has(entity)) return false;
      active = true;
      relocating.add(entity);
      try {
        if (options.busy?.()) return false;
        if (!options.present()) {
          options.retire?.();
          return false;
        }
        if (!['monster', 'item', 'pet'].includes(options.kind)) return false;
        return relocateCurrentEntity(runtime, entity, x, y, options, check);
      } finally {
        active = false;
        relocating.delete(entity);
      }
    },
  };
}

function relocationTransaction(runtime, entity, options, externalCheck) {
  const world = runtime.state.world,
    dungeon = world.地牢;
  const floor = world.当前层数,
    size = world.地牢大小;
  const animations = world.怪物动画状态,
    statuses = world.怪物状态表;
  const rooms = world.房间列表,
    roomMap = world.房间地图;
  const owner = getItemOwner(entity),
    data = entity.自定义数据,
    id = entity.唯一标识;
  const expired = new Error('Entity changed during relocation');
  const writes = [],
    cells = [],
    watched = [];
  const current = () =>
    options.current() &&
    runtime.state.world === world &&
    world.地牢 === dungeon &&
    world.当前层数 === floor &&
    world.地牢大小 === size &&
    world.怪物动画状态 === animations &&
    world.怪物状态表 === statuses &&
    world.房间列表 === rooms &&
    world.房间地图 === roomMap &&
    getItemOwner(entity) === owner &&
    entity.自定义数据 === data &&
    entity.唯一标识 === id &&
    cells.every(({ x, y, row, cell }) => dungeon[y] === row && row[x] === cell);
  const lifetimeGuard = () => {
    externalCheck();
    if (!current()) throw expired;
  };
  const guard = () => {
    lifetimeGuard();
    if (!watched.every(({ receiver, key, value }) => Object.is(receiver[key], value))) throw expired;
    lifetimeGuard();
  };
  const read = (receiver, key) => {
    guard();
    const value = receiver[key];
    guard();
    return value;
  };
  const watch = (receiver, key) => {
    const value = read(receiver, key);
    watched.push({ receiver, key, value });
    guard();
    return value;
  };
  const cellAt = (x, y) => {
    const row = read(dungeon, y);
    if (!row) return null;
    const cell = read(row, x);
    cells.push({ x, y, row, cell });
    guard();
    return cell;
  };
  const write = (receiver, key, value) => {
    const before = read(receiver, key);
    let slot = watched.find((entry) => entry.receiver === receiver && entry.key === key);
    if (!slot) {
      slot = { receiver, key, value: before };
      watched.push(slot);
    }
    writes.push({ receiver, key, before, value });
    guard();
    receiver[key] = value;
    slot.value = value;
    guard();
    if (read(receiver, key) !== value) throw expired;
  };
  const rollback = () => {
    // The caster can disappear while a different owner's summon is being moved. Restoring
    // that still-current entity does not need the caster's lease, only its own world/owner.
    const guardRollback = () => {
      if (!current()) throw expired;
    };
    for (const { receiver, key, before, value } of writes.toReversed()) {
      try {
        guardRollback();
        const actual = receiver[key];
        guardRollback();
        if (Object.is(actual, value)) {
          receiver[key] = before;
          guardRollback();
        }
      } catch {
        break; // Never restore through a replaced world, owner or private graph.
      }
    }
  };
  return { world, dungeon, size, animations, expired, guard, read, watch, cellAt, write, rollback, current };
}

function commitRelocation(entity, source, destination, x, y, kind, types, tx) {
  const { read, write } = tx;
  if (kind === 'monster') {
    let saved = read(entity, '当前格');
    if (saved === types.怪物 || (saved === types.物品 && read(source, '关联物品') === null)) saved = null;
    write(source, '类型', saved);
    write(source, '关联怪物', null);
    write(entity, '当前格', read(destination, '类型'));
  } else if (kind === 'item' || (kind === 'pet' && read(source, '关联物品') === entity)) {
    write(source, '关联物品', null);
    write(source, '类型', read(source, '关联怪物') ? types.怪物 : null);
  }
  write(entity, 'x', x);
  write(entity, 'y', y);
  if (kind !== 'pet') {
    write(destination, kind === 'monster' ? '关联怪物' : '关联物品', entity);
    write(destination, '类型', kind === 'monster' ? types.怪物 : types.物品);
  }
}

/** Only already-admitted destinations are committed; callers keep their native placement policy. */
function relocateCurrentEntity(runtime, entity, x, y, options, externalCheck) {
  const tx = relocationTransaction(runtime, entity, options, externalCheck);
  try {
    tx.guard();
    const point = (px, py) =>
      Number.isSafeInteger(px) &&
      Number.isSafeInteger(py) &&
      px >= 0 &&
      py >= 0 &&
      px < tx.size &&
      py < tx.size;
    const oldX = tx.watch(entity, 'x'),
      oldY = tx.watch(entity, 'y');
    if (!point(x, y) || !point(oldX, oldY) || (oldX === x && oldY === y)) return false;
    const source = tx.cellAt(oldX, oldY);
    const destination = tx.cellAt(x, y);
    if (!source || !destination || source === destination) return false;
    const kind = options.kind,
      key = kind === 'monster' ? '关联怪物' : '关联物品';
    for (const cell of [source, destination])
      for (const field of ['关联怪物', '关联物品', '类型']) tx.watch(cell, field);
    if (kind !== 'pet' && (tx.read(source, key) !== entity || tx.read(destination, key))) return false;
    if (!options.present()) return false;
    const types = tx.read(runtime.data, '单元格类型');
    tx.guard();
    commitRelocation(entity, source, destination, x, y, kind, types, tx);
    tx.guard();
    if (!options.present()) throw tx.expired;
    tx.guard();
    if (tx.animations) {
      const removeAnimation = tx.read(tx.animations, 'delete');
      tx.guard();
      Reflect.apply(removeAnimation, tx.animations, [entity]);
      tx.guard();
    }
    return true;
  } catch (error) {
    tx.rollback();
    if (!tx.current() || !options.present()) options.retire?.();
    if (error === tx.expired) return false;
    throw error;
  }
}
