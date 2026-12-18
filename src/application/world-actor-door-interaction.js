import { isWorldActor, itemDomainsFor } from './actor-rules.js';
import { destroyActorInventoryItem } from './player-items.js';
import {
  bindItemContext,
  getItemOwner,
  hasItemContextDomains,
  releaseItemContext,
} from '../features/items/ownership.js';
import { canKeyInteract, canMasterKeyInteract, tryUnlockDoor } from '../features/player/door-unlock.js';

const busy = new WeakSet();
export const isWorldDoorInteractionBusy = (runtime) => busy.has(runtime);
const integer = (value, minimum = 0) => Number.isSafeInteger(value) && value >= minimum;
const identity = (value) =>
  typeof value === 'symbol' || (typeof value === 'string' && value.length > 0 && value.length <= 512);

function nativeArray(value) {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype) return false;
  return Reflect.ownKeys(value).every((key) => {
    const field = Object.getOwnPropertyDescriptor(value, key);
    return (
      Object.hasOwn(field, 'value') &&
      (key === 'length' ||
        (typeof key === 'string' && /^(0|[1-9]\d*)$/.test(key) && Number(key) < value.length))
    );
  });
}
function dataObject(value) {
  return (
    value != null &&
    typeof value === 'object' &&
    Reflect.ownKeys(value).every((key) => Object.hasOwn(Object.getOwnPropertyDescriptor(value, key), 'value'))
  );
}
function method(value, name) {
  for (let current = value; current != null; current = Object.getPrototypeOf(current)) {
    const field = Object.getOwnPropertyDescriptor(current, name);
    if (field) return Object.hasOwn(field, 'value') && typeof field.value === 'function' ? field.value : null;
  }
  return null;
}
function warn(runtime, message, error) {
  try {
    runtime.platform?.console?.warn?.(message, error);
  } catch {
    // A presentation logger cannot turn an already-committed room into a failed interaction.
  }
}

function nativeMap(value) {
  if (
    !(value instanceof Map) ||
    Object.getPrototypeOf(value) !== Map.prototype ||
    Reflect.ownKeys(value).length !== 0
  )
    return false;
  try {
    Map.prototype.has.call(value, null);
    return true;
  } catch {
    return false;
  }
}
function fields(object, names, writable = []) {
  if (!object || typeof object !== 'object') return null;
  const result = new Map();
  for (const name of names) {
    const field = Object.getOwnPropertyDescriptor(object, name);
    if (!field || !Object.hasOwn(field, 'value') || (writable.includes(name) && !field.writable)) return null;
    result.set(name, field);
  }
  return result;
}
function fieldsCurrent(object, snapshot, changed = new Map()) {
  return [...snapshot].every(([name, before]) => {
    const field = Object.getOwnPropertyDescriptor(object, name);
    return (
      field &&
      Object.hasOwn(field, 'value') &&
      field.writable === before.writable &&
      field.configurable === before.configurable &&
      field.enumerable === before.enumerable &&
      Object.is(field.value, changed.has(name) ? changed.get(name) : before.value)
    );
  });
}
function point(value, size) {
  const snapshot = fields(value, ['x', 'y']);
  return snapshot && integer(value.x) && integer(value.y) && value.x < size && value.y < size
    ? snapshot
    : null;
}
function mapCurrent(map, snapshot) {
  return (
    nativeMap(map) && map.size === snapshot.size && [...snapshot].every(([id, item]) => map.get(id) === item)
  );
}
function nativeDoor(runtime, door) {
  const prototype = runtime.types.门?.prototype;
  return (
    dataObject(door) &&
    !!prototype &&
    Object.getPrototypeOf(door) === prototype &&
    !!method(prototype, '尝试解锁') &&
    method(door, '尝试解锁') === method(prototype, '尝试解锁') &&
    !!fields(door, ['唯一标识', '类型', '是否上锁', '房间ID', '所在位置'])
  );
}
function nativeKey(runtime, actor, id, item) {
  if (!dataObject(item) || !fields(item, ['唯一标识', '自定义数据', '堆叠数量', '是否隐藏', '能否拾起']))
    return null;
  const kind = ['钥匙', '万能钥匙'].find(
      (name) => item && Object.getPrototypeOf(item) === runtime.types[name]?.prototype,
    ),
    base = runtime.types.物品?.prototype;
  if (
    !kind ||
    !base ||
    !method(item, '可交互目标') ||
    method(item, '可交互目标') !== method(runtime.types[kind].prototype, '可交互目标') ||
    !method(item, '使用') ||
    method(item, '使用') !== method(runtime.types.钥匙.prototype, '使用') ||
    !method(item, '安全销毁') ||
    method(item, '安全销毁') !== method(base, '安全销毁') ||
    !method(item, '取消装备') ||
    method(item, '取消装备') !== method(base, '取消装备') ||
    !identity(id) ||
    item.唯一标识 !== id ||
    !nativeMap(item.自定义数据) ||
    !integer(item.堆叠数量, 1) ||
    item.是否隐藏 ||
    item.能否拾起 !== true ||
    (getItemOwner(item) != null && getItemOwner(item) !== actor)
  )
    return null;
  return kind;
}

/** Unlock an actual adjacent room, not a client-provided door or a local-only key wrapper. */
export function unlockWorldActorRoom(runtime, actor, source) {
  if (
    runtime.disposed ||
    runtime.state.network?.联机模式 ||
    !isWorldActor(runtime, actor) ||
    !(actor.attributes.当前生命值 > 0) ||
    actor.attributes.允许移动 !== 0 ||
    busy.has(runtime)
  )
    return { used: false, code: 'INVALID_ACTOR' };
  const sourceBackground =
    source && typeof source === 'object' && Object.getOwnPropertyDescriptor(source, '背景类型');
  if (
    !sourceBackground ||
    !Object.hasOwn(sourceBackground, 'value') ||
    sourceBackground.value !== runtime.data.单元格类型?.上锁的门
  )
    return { used: false };
  busy.add(runtime);
  let rebound = false,
    selected = null,
    paid = false;
  try {
    const state = runtime.state,
      runtimeData = runtime.data,
      types = runtime.types,
      world = runtime.state.world,
      dungeon = world.地牢,
      size = world.地牢大小,
      floor = world.当前层数,
      doors = world.门实例列表,
      rooms = world.房间列表,
      inventory = actor.inventory,
      equipment = actor.equipment,
      position = actor.position,
      attributes = actor.attributes,
      directory = runtime.players,
      cellTypes = runtime.data.单元格类型,
      locked = cellTypes.上锁的门,
      open = cellTypes.门;
    if (
      !integer(size, 1) ||
      size > 512 ||
      !integer(floor) ||
      locked == null ||
      open == null ||
      locked === open ||
      !nativeArray(dungeon) ||
      dungeon.length !== size ||
      !nativeArray(rooms) ||
      !nativeMap(doors) ||
      !nativeMap(inventory) ||
      !nativeMap(equipment) ||
      !point(position, size) ||
      !point(source, size) ||
      !fields(source, ['标识', '背景类型']) ||
      dungeon[source.y]?.[source.x] !== source ||
      Math.abs(position.x - source.x) + Math.abs(position.y - source.y) !== 1
    )
      return { used: false, code: 'INVALID_TARGET' };
    const sourceDoor = doors.get(source.标识);
    if (!nativeDoor(runtime, sourceDoor) || !integer(sourceDoor.房间ID))
      return { used: false, code: 'INVALID_ROOM_DOORS' };
    const matches = [],
      roomIds = [];
    for (const candidate of rooms) {
      const snapshot = fields(candidate, ['id']);
      if (!snapshot) return { used: false, code: 'INVALID_ROOM_DOORS' };
      roomIds.push(snapshot);
      if (candidate.id === sourceDoor.房间ID) matches.push(candidate);
    }
    if (
      matches.length !== 1 ||
      !fields(matches[0], ['门']) ||
      !nativeArray(matches[0].门) ||
      !matches[0].门.length
    )
      return { used: false, code: 'INVALID_ROOM_DOORS' };
    const room = matches[0],
      roomFields = fields(room, ['id', '门']),
      roomDoors = room.门,
      roomId = room.id,
      origin = { x: position.x, y: position.y },
      target = { x: source.x, y: source.y },
      initialDoors = new Map(doors),
      initialInventory = new Map(inventory),
      initialEquipment = new Map(equipment),
      initialRooms = [...rooms],
      positions = [],
      cells = new Map(),
      records = new Map();
    if (roomDoors.length > size * size) return { used: false, code: 'INVALID_ROOM_DOORS' };

    const addCell = (x, y) => {
      const cell = dungeon[y]?.[x];
      if (!cell || !point(cell, size) || cell.x !== x || cell.y !== y) return false;
      if (cells.has(cell)) return cells.get(cell).x === x && cells.get(cell).y === y;
      const snapshot = fields(cell, ['x', 'y', '背景类型', '标识'], ['背景类型']),
        pairField = Object.getOwnPropertyDescriptor(cell, '配对单元格位置'),
        keyField = Object.getOwnPropertyDescriptor(cell, '钥匙ID');
      if (
        !snapshot ||
        (pairField && !Object.hasOwn(pairField, 'value')) ||
        (keyField && (!Object.hasOwn(keyField, 'value') || !keyField.writable)) ||
        (cell.背景类型 !== locked && cell.背景类型 !== open) ||
        !identity(cell.标识)
      )
        return false;
      const door = doors.get(cell.标识),
        doorFields =
          door && fields(door, ['唯一标识', '类型', '是否上锁', '房间ID', '所在位置'], ['类型', '是否上锁']);
      if (
        !nativeDoor(runtime, door) ||
        !doorFields ||
        door.唯一标识 !== cell.标识 ||
        door.房间ID !== roomId ||
        (getItemOwner(door) != null && getItemOwner(door) !== actor) ||
        !point(door.所在位置, size) ||
        door.类型 !== (cell.背景类型 === locked ? '上锁的门' : '门') ||
        door.是否上锁 !== (cell.背景类型 === locked)
      )
        return false;
      const pair = pairField?.value,
        pairFields = pair == null ? null : point(pair, size);
      if (pair != null && (!pairFields || Math.abs(x - pair.x) + Math.abs(y - pair.y) !== 1)) return false;
      cells.set(cell, { cell, x, y, row: dungeon[y], snapshot, pairField, pair, pairFields, keyField, door });
      if (!records.has(door))
        records.set(door, {
          door,
          snapshot: doorFields,
          location: door.所在位置,
          locationFields: point(door.所在位置, size),
          method: door.尝试解锁,
          owner: getItemOwner(door),
        });
      if (pair != null) {
        if (!addCell(pair.x, pair.y)) return false;
        const other = dungeon[pair.y][pair.x],
          reciprocal = cells.get(other).pair;
        if (!reciprocal || reciprocal.x !== x || reciprocal.y !== y) return false;
      }
      return true;
    };
    for (const location of roomDoors) {
      const snapshot = point(location, size);
      if (!snapshot || !addCell(location.x, location.y)) return { used: false, code: 'INVALID_ROOM_DOORS' };
      positions.push({ location, snapshot });
    }
    if (!cells.has(source)) return { used: false, code: 'INVALID_ROOM_DOORS' };
    // Both original generators exist: two independent doors, or one UID shared by a pair.
    // A registered room door or an alias outside this complete graph is not silently omitted.
    for (const [id, door] of doors) {
      const field = door && typeof door === 'object' && Object.getOwnPropertyDescriptor(door, '房间ID');
      if (!field || !Object.hasOwn(field, 'value')) return { used: false, code: 'INVALID_ROOM_DOORS' };
      if (field.value === roomId && (!records.has(door) || door.唯一标识 !== id))
        return { used: false, code: 'INVALID_ROOM_DOORS' };
    }
    for (const { door, location } of records.values()) {
      if (cells.get(dungeon[location.y]?.[location.x])?.door !== door)
        return { used: false, code: 'INVALID_ROOM_DOORS' };
      const aliases = [...cells.values()].filter((entry) => entry.door === door);
      if (
        aliases.length > 2 ||
        (aliases.length === 2 &&
          aliases.some(
            (entry, index) =>
              !entry.pair || dungeon[entry.pair.y]?.[entry.pair.x] !== aliases[1 - index].cell,
          ))
      )
        return { used: false, code: 'INVALID_ROOM_DOORS' };
    }
    const ids = new Set([...records.keys()].map((door) => door.唯一标识));
    const aliasesCurrent = () => {
      if (!nativeArray(dungeon) || dungeon.length !== size) return false;
      for (let y = 0; y < size; y++) {
        const row = dungeon[y];
        if (!nativeArray(row) || row.length !== size) return false;
        for (let x = 0; x < size; x++) {
          const cell = row[x],
            field = cell && typeof cell === 'object' && Object.getOwnPropertyDescriptor(cell, '标识');
          if (field && !Object.hasOwn(field, 'value')) return false;
          if (field && ids.has(field.value)) {
            const record = cells.get(cell);
            if (!record || record.x !== x || record.y !== y) return false;
          }
        }
      }
      return true;
    };
    if (!aliasesCurrent()) return { used: false, code: 'INVALID_ROOM_DOORS' };
    const rootsCurrent = () =>
      !runtime.disposed &&
      runtime.state === state &&
      runtime.data === runtimeData &&
      runtime.types === types &&
      !runtime.state.network?.联机模式 &&
      isWorldActor(runtime, actor) &&
      runtime.players === directory &&
      runtime.state.world === world &&
      runtime.data.单元格类型 === cellTypes &&
      cellTypes.上锁的门 === locked &&
      cellTypes.门 === open &&
      world.当前层数 === floor &&
      world.地牢 === dungeon &&
      world.地牢大小 === size &&
      world.门实例列表 === doors &&
      world.房间列表 === rooms &&
      nativeArray(rooms) &&
      rooms.length === initialRooms.length &&
      rooms.every((entry, index) => entry === initialRooms[index] && fieldsCurrent(entry, roomIds[index])) &&
      fieldsCurrent(room, roomFields) &&
      room.id === roomId &&
      room.门 === roomDoors &&
      nativeArray(roomDoors) &&
      roomDoors.length === positions.length &&
      positions.every(
        ({ location, snapshot }, index) => roomDoors[index] === location && fieldsCurrent(location, snapshot),
      ) &&
      actor.position === position &&
      position.x === origin.x &&
      position.y === origin.y &&
      actor.attributes === attributes &&
      attributes.当前生命值 > 0 &&
      attributes.允许移动 === 0 &&
      actor.inventory === inventory &&
      actor.equipment === equipment &&
      mapCurrent(doors, initialDoors);
    const graphCurrent = () =>
      rootsCurrent() &&
      [...records.values()].every(
        ({ door, snapshot, location, locationFields, method, owner }) =>
          nativeDoor(runtime, door) &&
          door.尝试解锁 === method &&
          getItemOwner(door) === owner &&
          fieldsCurrent(door, snapshot) &&
          fieldsCurrent(location, locationFields),
      ) &&
      [...cells.values()].every(({ cell, x, y, row, snapshot, pairField, pair, pairFields, keyField }) => {
        const currentPair = Object.getOwnPropertyDescriptor(cell, '配对单元格位置'),
          currentKey = Object.getOwnPropertyDescriptor(cell, '钥匙ID');
        return (
          dungeon[y] === row &&
          row[x] === cell &&
          fieldsCurrent(cell, snapshot) &&
          (pairField
            ? currentPair && Object.hasOwn(currentPair, 'value') && currentPair.value === pair
            : !currentPair) &&
          (!pairFields || fieldsCurrent(pair, pairFields)) &&
          (keyField
            ? currentKey &&
              Object.hasOwn(currentKey, 'value') &&
              currentKey.writable &&
              Object.is(currentKey.value, keyField.value)
            : !currentKey)
        );
      });
    const ports = {
      assertActor(value) {
        if (value !== actor || !graphCurrent()) throw new TypeError('Door actor or room graph expired');
      },
      world: { getFloor: () => floor },
      keys: {
        canInteract(value, item, door) {
          if (value !== actor || item !== selected?.item || !records.has(door)) return false;
          return selected.kind === '万能钥匙'
            ? canMasterKeyInteract(actor, door, ports)
            : canKeyInteract(actor, item, door, ports);
        },
      },
    };
    for (const [id, item] of inventory) {
      const kind = nativeKey(runtime, actor, id, item);
      if (!kind) continue;
      selected = { id, item, kind };
      if (ports.keys.canInteract(actor, item, sourceDoor)) break;
      selected = null;
    }
    if (!selected) return { used: false, code: 'NO_MATCHING_KEY' };
    const { item: key, id: keyId, kind } = selected,
      quantity = key.堆叠数量,
      keyFields = fields(
        key,
        ['唯一标识', '堆叠数量', '自定义数据', '已装备', '装备槽位', '是否隐藏', '能否拾起'],
        ['唯一标识', '堆叠数量', '已装备', '装备槽位'],
      ),
      keyData = key.自定义数据,
      keyValues = new Map(keyData),
      inventoryDomain = itemDomainsFor(runtime, actor)?.inventory,
      owner = getItemOwner(key);
    if (
      !keyFields ||
      !inventoryDomain ||
      (owner && !hasItemContextDomains(key, actor, { inventory: inventoryDomain })) ||
      [...inventory.values()].filter((item) => item === key).length !== 1 ||
      (key.已装备
        ? !integer(key.装备槽位, 1) ||
          equipment.get(key.装备槽位) !== key ||
          [...equipment.values()].filter((item) => item === key).length !== 1
        : key.已装备 !== false || key.装备槽位 !== null || [...equipment.values()].includes(key))
    )
      return { used: false, code: 'INVALID_KEY' };
    const keyCurrent = () =>
      nativeKey(runtime, actor, keyId, key) === kind &&
      fieldsCurrent(key, keyFields) &&
      mapCurrent(keyData, keyValues) &&
      mapCurrent(inventory, initialInventory) &&
      mapCurrent(equipment, initialEquipment);
    if (!graphCurrent() || !keyCurrent()) return { used: false, code: 'EXPIRED' };
    for (const { door } of records.values())
      if (door.是否上锁 && !tryUnlockDoor(actor, door, inventory, ports))
        return { used: false, code: 'NO_MATCHING_KEY' };
    // Binding follows every read-only refusal. The inherited native clear must use this actor,
    // not fall back to the observer/local body when an ordinary key was collected unbound.
    if (!owner) {
      bindItemContext(key, actor, { inventory: inventoryDomain });
      rebound = true;
    }
    if (!graphCurrent() || !aliasesCurrent() || !keyCurrent()) return { used: false, code: 'EXPIRED' };
    const receipt = {
      floor,
      roomId,
      doorId: String(source.标识),
      canonical: { x: sourceDoor.所在位置.x, y: sourceDoor.所在位置.y },
      keyId: String(keyId),
      consumed: 1,
      remainingQuantity: quantity - 1,
      doorIds: [...ids].map(String),
    };
    if (quantity === 1) {
      destroyActorInventoryItem(runtime, actor, keyId, true);
      initialInventory.delete(keyId);
      if (keyFields.get('装备槽位').value != null) initialEquipment.delete(keyFields.get('装备槽位').value);
      if (
        !graphCurrent() ||
        !aliasesCurrent() ||
        !mapCurrent(inventory, initialInventory) ||
        !mapCurrent(equipment, initialEquipment) ||
        key.唯一标识 !== null ||
        key.堆叠数量 !== 1 ||
        key.已装备 !== false ||
        key.装备槽位 !== null ||
        getItemOwner(key) !== actor ||
        key.自定义数据 !== keyData ||
        !nativeMap(keyData) ||
        keyData.size !== 0
      )
        return { used: false, code: 'KEY_NOT_CONSUMED' };
      releaseItemContext(key, actor);
      rebound = false;
    } else {
      key.堆叠数量 = quantity - 1;
      if (
        !graphCurrent() ||
        !aliasesCurrent() ||
        !mapCurrent(inventory, initialInventory) ||
        !mapCurrent(equipment, initialEquipment) ||
        !fieldsCurrent(key, keyFields, new Map([['堆叠数量', quantity - 1]])) ||
        !mapCurrent(keyData, keyValues) ||
        getItemOwner(key) !== actor
      )
        return { used: false, code: 'KEY_NOT_CONSUMED' };
    }
    paid = true;
    // The whole mutable graph was checked before payment and again afterward. These are own
    // writable data properties: no user callback can run between the room's individual writes.
    for (const { cell, keyField } of cells.values()) {
      cell.背景类型 = open;
      if (keyField) cell.钥匙ID = null;
    }
    for (const { door } of records.values()) {
      door.类型 = '门';
      door.是否上锁 = false;
    }
    try {
      runtime.events?.emit?.('actor:notification', { id: actor.id, message: '解锁成功！', level: '成功' });
    } catch (error) {
      warn(runtime, 'Door-unlock presentation failed', error);
    }
    return {
      used: true,
      position: target,
      receipt,
    };
  } catch (error) {
    warn(runtime, 'Native room unlock refused', error);
    return { used: false, code: 'INVALID_ROOM_DOORS' };
  } finally {
    if (rebound && !paid && selected) releaseItemContext(selected.item, actor);
    busy.delete(runtime);
  }
}
