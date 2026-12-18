import { calculateEndingRating } from '../features/game/ending-rating.js';
import { createFinalBossThroneRoom } from '../features/world/final-boss-layout.js';

const MAX_ACTORS = 64;
const MAX_TOMBSTONES = 512;
const MAX_GRID_SIZE = 512;
const MAX_TREE_NODES = 4000000;
const MAX_TREE_DEPTH = 64;
const finalRoom = createFinalBossThroneRoom();
const grades = new Set(['S+', 'S', 'A', 'B', 'C', 'D']);
const counter = (value) => Number.isSafeInteger(value) && value >= 0;
const finite = (value) => Number.isFinite(value) && value >= 0;
const text = (value, max = 256) => typeof value === 'string' && value.length > 0 && value.length <= max;
const itemId = (value) => text(value) && value.startsWith('Symbol(') && value.endsWith(')');
const coordinate = (value) => counter(value) && value < MAX_GRID_SIZE;
const object = (value) => {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};

function shape(value, keys) {
  if (!object(value)) return false;
  const descriptors = Object.getOwnPropertyDescriptors(value);
  return (
    Reflect.ownKeys(descriptors).length === keys.length &&
    keys.every((key) => {
      const descriptor = descriptors[key];
      return descriptor && Object.hasOwn(descriptor, 'value') && descriptor.enumerable;
    })
  );
}

function array(value, max, test) {
  if (!Array.isArray(value) || value.length > max || Object.getPrototypeOf(value) !== Array.prototype)
    return false;
  const descriptors = Object.getOwnPropertyDescriptors(value),
    length = descriptors.length?.value;
  if (!counter(length) || length > max || Reflect.ownKeys(descriptors).length !== length + 1) return false;
  for (let index = 0; index < length; index++) {
    const descriptor = descriptors[index];
    if (
      !descriptor ||
      !Object.hasOwn(descriptor, 'value') ||
      !descriptor.enumerable ||
      !test(descriptor.value)
    )
      return false;
  }
  return true;
}

const sourceShape = (value) =>
  shape(value, ['id', 'x', 'y']) && itemId(value.id) && coordinate(value.x) && coordinate(value.y);
const statisticsShape = (value) =>
  shape(value, ['elapsedSeconds', 'kills', 'turns', 'gold', 'damageTaken', 'deathCount', 'floor']) &&
  ['elapsedSeconds', 'kills', 'turns', 'deathCount', 'floor'].every((key) => counter(value[key])) &&
  value.floor <= 256 &&
  finite(value.gold) &&
  finite(value.damageTaken);
const ratingShape = (value) =>
  shape(value, ['grade', 'title', 'colorClass', 'comment']) &&
  grades.has(value.grade) &&
  text(value.title) &&
  text(value.colorClass, 64) &&
  text(value.comment, 8192);
const bodyShape = (value) =>
  shape(value, ['actorId', 'accepted', 'locked', 'statistics', 'rating', 'voucher']) &&
  text(value.actorId) &&
  value.actorId.trim().length > 0 &&
  typeof value.accepted === 'boolean' &&
  typeof value.locked === 'boolean' &&
  statisticsShape(value.statistics) &&
  ratingShape(value.rating) &&
  (value.voucher === null || (typeof value.voucher === 'string' && value.voucher.length <= 256));
const hardcoreBodyShape = (value) =>
  shape(value, ['actorId', 'accepted', 'locked', 'statistics', 'rating', 'voucher', 'reason']) &&
  text(value.actorId) &&
  value.actorId.trim().length > 0 &&
  value.accepted === false &&
  value.locked === false &&
  text(value.reason, 8192) &&
  statisticsShape(value.statistics) &&
  (value.statistics.floor === 15
    ? ratingShape(value.rating) &&
      (value.voucher === null || (typeof value.voucher === 'string' && value.voucher.length <= 256))
    : value.rating === null && value.voucher === null);

function finalShape(value) {
  return (
    shape(value, ['floor', 'dead', 'index', 'x', 'y', 'trophy', 'tombstones']) &&
    value.floor === 15 &&
    typeof value.dead === 'boolean' &&
    coordinate(value.x) &&
    coordinate(value.y) &&
    array(
      value.tombstones,
      MAX_TOMBSTONES,
      (entry) =>
        shape(entry, ['index', 'remaining']) &&
        counter(entry.index) &&
        counter(entry.remaining) &&
        entry.remaining <= 5,
    ) &&
    new Set(value.tombstones.map((entry) => entry.index)).size === value.tombstones.length &&
    (value.dead
      ? value.index === null && sourceShape(value.trophy) && value.tombstones.length === 0
      : counter(value.index) && value.trophy === null)
  );
}

function sessionShape(value, data) {
  if (
    !shape(value, ['id', 'revision', 'kind', 'floor', 'source', 'active', 'continuedFloor', 'records']) ||
    !text(value.id) ||
    !counter(value.revision) ||
    !['trophy', 'flag'].includes(value.kind) ||
    !counter(value.floor) ||
    value.floor > 256 ||
    !sourceShape(value.source) ||
    typeof value.active !== 'boolean' ||
    ![null, 16].includes(value.continuedFloor) ||
    !array(value.records, MAX_ACTORS, bodyShape) ||
    new Set(value.records.map((entry) => entry.actorId)).size !== value.records.length ||
    !value.records.every((entry) => entry.locked === value.active && entry.statistics.floor === value.floor)
  )
    return false;
  const match = /^ending:([1-9]\d*)$/.exec(value.id),
    ordinal = match && Number(match[1]);
  if (!counter(ordinal) || ordinal === 0 || ordinal > data.nextId || String(ordinal) !== match[1])
    return false;
  if (value.active && (value.records.length === 0 || value.continuedFloor !== null)) return false;
  if (value.kind === 'flag') return value.continuedFloor === null;
  const trophy = data.final?.trophy;
  return (
    value.floor === 15 &&
    data.final?.dead === true &&
    trophy &&
    value.source.id === trophy.id &&
    value.source.x === trophy.x &&
    value.source.y === trophy.y
  );
}

function hardcoreSessionShape(value, data) {
  if (
    !shape(value, ['id', 'revision', 'kind', 'floor', 'source', 'active', 'continuedFloor', 'records']) ||
    !text(value.id) ||
    !counter(value.revision) ||
    value.kind !== 'hardcoreDefeat' ||
    !counter(value.floor) ||
    value.floor > 256 ||
    value.source !== null ||
    value.active !== true ||
    value.continuedFloor !== null ||
    !array(value.records, MAX_ACTORS, hardcoreBodyShape) ||
    value.records.length === 0 ||
    new Set(value.records.map((entry) => entry.actorId)).size !== value.records.length ||
    !value.records.every((entry) => entry.statistics.floor === value.floor)
  )
    return false;
  const match = /^ending:([1-9]\d*)$/.exec(value.id),
    ordinal = match && Number(match[1]);
  return counter(ordinal) && ordinal > 0 && ordinal <= data.nextId && String(ordinal) === match[1];
}

/** Bounded inert DTO only. No authority, constructor, clock or random source is consulted. */
export function validateHostEndingShape(data) {
  try {
    if (shape(data, ['version', 'nextId', 'final', 'session']) && data.version === 2)
      return Boolean(
        counter(data.nextId) &&
          (data.final === null || finalShape(data.final)) &&
          hardcoreSessionShape(data.session, data),
      );
    return Boolean(
      shape(data, ['version', 'nextId', 'final', 'session']) &&
        data.version === 1 &&
        counter(data.nextId) &&
        (data.final === null || finalShape(data.final)) &&
        (data.session === null || sessionShape(data.session, data)),
    );
  } catch {
    return false;
  }
}

const check = (value, message) => {
  if (!value)
    throw Object.assign(new TypeError('Host checkpoint: ending ' + message), {
      code: 'CHECKPOINT_ENDING_DATA',
    });
};
const same = (left, right) =>
  left.length === right.length && left.every((value, index) => value === right[index]);
const inside = (point, room) =>
  point.x >= room.x && point.x < room.x + room.w && point.y >= room.y && point.y < room.y + room.h;

function verifyRating(record) {
  const statistics = record.statistics,
    expected = calculateEndingRating(
      { deathCount: statistics.deathCount },
      {
        游戏时长秒: statistics.elapsedSeconds,
        击杀怪物: statistics.kills,
        获得金币: statistics.gold,
        回合数: statistics.turns,
        承受伤害: statistics.damageTaken,
      },
      { getDeathCount: (actor) => actor.deathCount },
    );
  check(
    record.rating.grade === expected.评级 &&
      record.rating.title === expected.标题 &&
      record.rating.colorClass === expected.颜色类 &&
      record.rating.comment === expected.结束语,
    'rating differs from its frozen native statistics',
  );
}

/** Complete saved-source validation only. Thin death/continue receipts never create an entity. */
export function readHostEnding(data, saved, { actors, items, owners, worldItems, recordKey } = {}) {
  check(validateHostEndingShape(data), 'invalid shape');
  check(
    object(saved) &&
      object(saved.game) &&
      object(saved.game.所有地牢层数据) &&
      Array.isArray(actors) &&
      items instanceof Map &&
      owners instanceof Map &&
      worldItems instanceof Map &&
      typeof recordKey === 'function' &&
      actors.every(
        (actor) => object(actor) && text(actor.id) && object(actor.state) && object(actor.state.attributes),
      ) &&
      new Set(actors.map((actor) => actor.id)).size === actors.length,
    'invalid saved graph context',
  );
  const floors = saved.game.所有地牢层数据,
    byId = new Map(actors.map((actor) => [actor.id, actor])),
    bodyIds = new Set(
      actors
        .filter((actor) => saved.engine?.role !== 'observer' || actor.id !== saved.localId)
        .map((actor) => actor.id),
    ),
    claims = new Map();
  const floorAt = (number) => {
    const floor = floors[number],
      grid = floor?.序列化地牢格子,
      size = grid?.length;
    check(
      object(floor) &&
        Array.isArray(grid) &&
        counter(size) &&
        size > 0 &&
        size <= MAX_GRID_SIZE &&
        grid.every((row) => Array.isArray(row) && row.length === size && row.every(object)) &&
        Array.isArray(floor.序列化怪物列表) &&
        Array.isArray(floor.序列化地上物品) &&
        Array.isArray(floor.序列化物品列表) &&
        Array.isArray(floor.序列化门实例) &&
        Array.isArray(floor.房间列表) &&
        Array.isArray(floor.房间地图) &&
        floor.房间地图.length === size &&
        floor.房间地图.every((row) => Array.isArray(row) && row.length === size),
      'source floor is missing or incomplete',
    );
    return floor;
  };
  const position = (value, floor) =>
    counter(value.x) &&
    counter(value.y) &&
    value.x < floor.序列化地牢格子.length &&
    value.y < floor.序列化地牢格子.length;
  const sourceItem = (source, number, className) => {
    const floor = floorAt(number),
      record = items.get(source.id),
      configuration = record?.配置;
    check(
      record &&
        record.类名 === className &&
        record.唯一标识符串 === source.id &&
        object(configuration) &&
        worldItems.has(source.id) &&
        !owners.has(source.id) &&
        recordKey(record) === recordKey(worldItems.get(source.id)) &&
        position(source, floor) &&
        configuration.x === source.x &&
        configuration.y === source.y &&
        configuration.类型 === '地形' &&
        configuration.能否拾起 === false &&
        configuration.是否正常物品 === false &&
        configuration.已装备 === false &&
        configuration.阻碍怪物 === (className === '奖杯物品') &&
        floor.序列化地牢格子[source.y][source.x].关联物品标识 === source.id,
      'source is not its exact unowned native ground item',
    );
    const old = claims.get(source.id);
    check(
      !old ||
        (old.floor === number && old.className === className && old.x === source.x && old.y === source.y),
      'source identity has conflicting locations or kinds',
    );
    claims.set(source.id, { floor: number, className, x: source.x, y: source.y, record });
    return record;
  };
  const sourceMonster = (source, floor, className) => {
    const record = floor.序列化怪物列表[source.index],
      configuration = record?.配置;
    check(
      record &&
        record.类名 === className &&
        record.怪物索引 === source.index &&
        object(configuration) &&
        position(configuration, floor) &&
        Number.isFinite(configuration.当前生命值) &&
        configuration.当前生命值 > 0 &&
        floor.序列化地牢格子[configuration.y][configuration.x].关联怪物索引 === source.index,
      'living monster source lost its exact native cell',
    );
    let memberships = 0;
    for (const row of floor.序列化地牢格子)
      for (const cell of row) if (cell.关联怪物索引 === source.index) memberships++;
    check(memberships === 1, 'monster source has another cell alias');
    return record;
  };

  if (data.final) {
    const source = data.final,
      floor = floorAt(15),
      rooms = floor.房间列表.filter((room) => room?.id === finalRoom.id),
      thrones = floor.序列化怪物列表.filter((record) => record?.类名 === '王座守护者');
    check(
      rooms.length === 1 &&
        ['id', 'x', 'y', 'w', 'h', '名称'].every((key) => rooms[0][key] === finalRoom[key]) &&
        position(source, floor) &&
        thrones.every((record) => Number.isFinite(record.配置?.当前生命值)),
      'final source lost its original throne-room layout or state',
    );
    const living = thrones.filter((record) => record.配置.当前生命值 > 0);
    if (source.dead) {
      check(living.length === 0, 'dead throne source was reconstructed as a living monster');
      sourceItem(source.trophy, 15, '奖杯物品');
      check(
        inside(source.trophy, finalRoom) && floor.房间地图[source.trophy.y][source.trophy.x] === finalRoom.id,
        'trophy left its original final room',
      );
    } else {
      const record = sourceMonster(source, floor, '王座守护者'),
        configuration = record.配置,
        tombstones = configuration.激活的墓碑索引列表;
      check(
        living.length === 1 &&
          living[0] === record &&
          configuration.基础生命值 === 800 &&
          configuration.房间ID === finalRoom.id &&
          configuration.x === source.x &&
          configuration.y === source.y &&
          array(tombstones, MAX_TOMBSTONES, counter) &&
          same(
            tombstones,
            source.tombstones.map((entry) => entry.index),
          ),
        'living throne source or activated tombstone list changed',
      );
      for (const tombstone of source.tombstones) {
        sourceMonster(tombstone, floor, '墓碑');
        let ownerships = 0;
        for (const throne of thrones) {
          const indices = throne.配置.激活的墓碑索引列表;
          if (indices === undefined) continue;
          check(array(indices, MAX_TOMBSTONES, counter), 'invalid tombstone owner list');
          for (const index of indices) if (index === tombstone.index) ownerships++;
        }
        check(ownerships === 1, 'activated tombstone has another throne owner');
      }
    }
  }

  const session = data.session;
  if (data.version === 2) {
    check(
      object(saved.game.自定义游戏设置) &&
        saved.game.自定义游戏设置.极限模式 === true &&
        session.floor === saved.game.当前层数,
      'hardcore defeat is not an actual current hardcore floor',
    );
    const floor = floorAt(session.floor),
      recorded = new Set(session.records.map((record) => record.actorId));
    check(
      [...bodyIds].every((id) => {
        const actor = byId.get(id);
        return (
          recorded.has(id) &&
          actor.downed === true &&
          Number.isFinite(actor.state.attributes.当前生命值) &&
          actor.state.attributes.当前生命值 <= 0
        );
      }),
      'hardcore defeat lost its actual all-down body cohort',
    );
    for (const record of session.records) {
      if (session.floor === 15) verifyRating(record);
      check(
        (saved.engine?.role !== 'observer' || record.actorId !== saved.localId) &&
          (!byId.has(record.actorId) || bodyIds.has(record.actorId)),
        'ending receipt belongs to the engine observer',
      );
      const actor = bodyIds.has(record.actorId) && byId.get(record.actorId);
      // Retired bodies retain their terminal receipt, never a body to recreate or a movement lock.
      if (!actor) continue;
      const statistics = record.statistics;
      check(
        statistics.turns <= actor.state.totalTurns &&
          statistics.deathCount <= actor.state.deathCount &&
          statistics.damageTaken <= actor.state.totalDamageTaken &&
          statistics.kills <= saved.game.游戏统计?.已击杀怪物数,
        'frozen ending statistics exceed the saved body or world history',
      );
      const death = actor.state.lastDeath;
      if (object(death) && Object.hasOwn(death, '原因')) {
        check(
          death.层数 === session.floor &&
            position(death, floor) &&
            text(death.原因, 8192) &&
            record.reason === death.原因,
          'hardcore defeat reason or recorded death location differs from its saved source',
        );
      } else {
        // Earlier valid all-down savepoints have no native death-source field. Preserve that
        // historical data and display the original unknown reason instead of inventing a cause.
        check(record.reason === '未知', 'unrecorded historical defeat cause must remain unknown');
      }
    }
  } else if (session) {
    if (session.kind === 'flag') {
      check(
        !session.active || session.floor === saved.game.当前层数,
        'active flag session is not current-floor data',
      );
      sourceItem(session.source, session.floor, '旗帜');
    } else sourceItem(session.source, 15, '奖杯物品');
    if (session.continuedFloor === 16) floorAt(16);
    if (session.active)
      check(
        session.floor === saved.game.当前层数 &&
          session.records.length === bodyIds.size &&
          session.records.every(
            (record) =>
              bodyIds.has(record.actorId) && byId.get(record.actorId).state.attributes.允许移动 === 1,
          ),
        'active ending lost its exact current body cohort or movement locks',
      );
    for (const record of session.records) {
      verifyRating(record);
      check(
        !byId.has(record.actorId) || bodyIds.has(record.actorId),
        'ending receipt belongs to the engine observer',
      );
      const actor = bodyIds.has(record.actorId) && byId.get(record.actorId);
      if (!actor) {
        check(!session.active && !record.locked, 'active receipt body is missing');
        continue;
      }
      const statistics = record.statistics;
      check(
        statistics.turns <= actor.state.totalTurns &&
          statistics.deathCount <= actor.state.deathCount &&
          statistics.damageTaken <= actor.state.totalDamageTaken &&
          statistics.kills <= saved.game.游戏统计?.已击杀怪物数,
        'frozen ending statistics exceed the saved body or world history',
      );
    }
  }

  if (claims.size) {
    const counts = new Map(),
      ground = new Map(),
      cells = new Map(),
      timers = new Set(),
      doors = new Set(),
      stack = [[saved, 0]];
    let nodes = 0;
    while (stack.length) {
      const [value, depth] = stack.pop();
      check(++nodes <= MAX_TREE_NODES && depth <= MAX_TREE_DEPTH, 'source graph exceeds checkpoint bounds');
      if (value === null || typeof value !== 'object') continue;
      if (typeof value.类名 === 'string' && object(value.配置) && claims.has(value.唯一标识符串))
        counts.set(value.唯一标识符串, (counts.get(value.唯一标识符串) ?? 0) + 1);
      for (const child of Object.values(value))
        if (child !== null && typeof child === 'object') stack.push([child, depth + 1]);
    }
    for (const [number, floor] of Object.entries(floors)) {
      for (let y = 0; y < floor.序列化地牢格子.length; y++)
        for (let x = 0; x < floor.序列化地牢格子[y].length; x++) {
          const id = floor.序列化地牢格子[y][x].关联物品标识;
          if (claims.has(id)) {
            const entries = cells.get(id) ?? [];
            entries.push({ floor: Number(number), x, y });
            cells.set(id, entries);
          }
        }
      for (const record of floor.序列化地上物品)
        if (claims.has(record.唯一标识符串)) {
          const id = record.唯一标识符串,
            claim = claims.get(id);
          check(
            Number(number) === claim.floor && recordKey(record) === recordKey(claim.record),
            'ground source record changed',
          );
          ground.set(id, (ground.get(id) ?? 0) + 1);
        }
      for (const record of floor.序列化物品列表)
        if (claims.has(record.唯一标识符串)) timers.add(record.唯一标识符串);
      for (const record of floor.序列化门实例)
        if (claims.has(record.唯一标识符串)) doors.add(record.唯一标识符串);
    }
    for (const [id, source] of claims) {
      const locations = cells.get(id) ?? [];
      check(
        counts.get(id) === 1 &&
          ground.get(id) === 1 &&
          locations.length === 1 &&
          locations[0].floor === source.floor &&
          locations[0].x === source.x &&
          locations[0].y === source.y &&
          !timers.has(id) &&
          !doors.has(id) &&
          !(saved.game.所有传送门 ?? []).some((record) => record?.唯一标识符串 === id),
        'ending source has an additional private, embedded, floor, timer, door or portal membership',
      );
    }
  }
  return data;
}
