// This reader accepts inert checkpoint data only. Native objects, clocks and rules
// are checked later in the disposable host candidate; nothing is constructed here.
import {
  isHostSurvivalGiantPart,
  validateHostSurvivalCompoundsShape,
  readHostSurvivalCompounds,
} from './host-survival-compounds.js';
import { classifyStairPlaceholderIdentity } from '../features/world/stair-placeholder-identity.js';

const MAX_ACTORS = 64;
const MAX_CLOSED_OWNERS = 65;
const MAX_HISTORY = 16;
const MAX_GRID_SIZE = 512;
const MAX_BACKUPS = 51 * 51;
const MAX_ALL_BACKUPS = MAX_GRID_SIZE * MAX_GRID_SIZE;
const MAX_TREE_NODES = 4000000;
const MAX_TREE_DEPTH = 64;
const directions = ['上', '右', '下', '左'];
const namedStairIds = new Set(['Symbol(楼梯_上楼)', 'Symbol(楼梯_下楼)']);
const settledReasons = new Set(['down', 'critical', 'respawn']);
const closedReasons = new Set([
  'down',
  'critical',
  'respawn',
  'refused',
  'expired',
  'removed',
  'floor',
  'source',
  'host',
  'failed',
  'superseded',
]);
const petTypes = new Set(['宠物', '马', '熊猫', '火蜥蜴', '水母', '小书魔']);
const counter = (value) => Number.isSafeInteger(value) && value >= 0;
const positive = (value) => counter(value) && value > 0;
const floorNumber = (value) => Number.isSafeInteger(value);
const text = (value, maximum = 256, empty = false) =>
  typeof value === 'string' && (empty || value.length > 0) && value.length <= maximum;
const actorId = (value) => text(value) && value.trim().length > 0;
const itemId = (value) => text(value) && value.startsWith('Symbol(') && value.endsWith(')');
const coordinate = (value) => counter(value) && value < MAX_GRID_SIZE;
const cellType = (value) => counter(value) && value <= 8;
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

function array(value, maximum, test = () => true) {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype) return false;
  const descriptors = Object.getOwnPropertyDescriptors(value),
    length = descriptors.length?.value;
  if (!counter(length) || length > maximum || Reflect.ownKeys(descriptors).length !== length + 1)
    return false;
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

const point = (value) => shape(value, ['x', 'y']) && coordinate(value.x) && coordinate(value.y);
const walls = (value) =>
  shape(value, directions) && directions.every((key) => typeof value[key] === 'boolean');
const samePoint = (left, right) => left.x === right.x && left.y === right.y;
const sameWalls = (left, right) => directions.every((key) => left[key] === right[key]);
const sameGiantPart = (left, right) =>
  (left === null && right === null) ||
  (isHostSurvivalGiantPart(left) &&
    isHostSurvivalGiantPart(right) &&
    left.headIndex === right.headIndex &&
    left.partIndex === right.partIndex);

function sessionNumber(id, sequence) {
  if (!text(id)) return null;
  const match = /^survival:([1-9]\d*)$/.exec(id),
    number = match && Number(match[1]);
  return positive(number) && number <= sequence && String(number) === match[1] ? number : null;
}

function stairShape(value) {
  return (
    shape(value, ['类型', 'id', 'x', 'y', 'kind', '图标', '显示图标']) &&
    value.类型 === '楼梯' &&
    itemId(value.id) &&
    coordinate(value.x) &&
    coordinate(value.y) &&
    [6, 7].includes(value.kind) &&
    text(value.图标, 32768) &&
    text(value.显示图标, 32768) &&
    (value.id === `Symbol(楼梯_${value.kind})` ||
      value.id === `Symbol(楼梯_${value.kind === 7 ? '上楼' : '下楼'})`)
  );
}

function backupShape(value, version = 1) {
  return (
    shape(value, [
      'x',
      'y',
      '类型',
      '背景类型',
      '墙壁',
      'itemId',
      'itemValue',
      'monsterIndex',
      '颜色索引',
      '标识',
      'doorId',
      ...(version === 2 ? ['giantPart'] : []),
    ]) &&
    coordinate(value.x) &&
    coordinate(value.y) &&
    (value.类型 === null || cellType(value.类型)) &&
    cellType(value.背景类型) &&
    walls(value.墙壁) &&
    (value.itemId === null || itemId(value.itemId)) &&
    (value.itemValue === null ||
      (value.itemId === null &&
        stairShape(value.itemValue) &&
        samePoint(value.itemValue, value) &&
        (value.itemValue.kind === value.类型 ||
          (version === 2 && (value.monsterIndex !== null || value.giantPart !== null))))) &&
    (value.monsterIndex === null || counter(value.monsterIndex)) &&
    (version !== 2 ||
      value.giantPart === null ||
      (value.monsterIndex === null && isHostSurvivalGiantPart(value.giantPart))) &&
    counter(value.颜色索引) &&
    (value.标识 === null || itemId(value.标识)) &&
    (value.doorId === null || (itemId(value.doorId) && value.doorId === value.标识))
  );
}

function recordShape(value, sequence) {
  if (
    !shape(value, [
      'actorId',
      'sessionId',
      'stepRevision',
      'phase',
      'stoneId',
      'floor',
      'x',
      'y',
      'roomId',
      'origin',
      'locked',
      'wave',
      'accepted',
      'reason',
      'rewardSettled',
      'remainingMs',
    ]) ||
    !actorId(value.actorId) ||
    sessionNumber(value.sessionId, sequence) === null ||
    !positive(value.stepRevision) ||
    !itemId(value.stoneId) ||
    !floorNumber(value.floor) ||
    !coordinate(value.x) ||
    !coordinate(value.y) ||
    !counter(value.roomId) ||
    !point(value.origin) ||
    !counter(value.wave) ||
    value.wave > Number.MAX_SAFE_INTEGER - 2 ||
    typeof value.locked !== 'boolean' ||
    typeof value.rewardSettled !== 'boolean'
  )
    return false;
  if (value.phase === 'confirm')
    return (
      value.stepRevision === 1 &&
      value.locked === true &&
      value.wave === 0 &&
      value.accepted === null &&
      value.reason === null &&
      value.rewardSettled === false &&
      Number.isFinite(value.remainingMs) &&
      value.remainingMs > 0 &&
      value.remainingMs <= 60000
    );
  if (value.phase === 'active')
    return (
      value.wave > 0 &&
      value.stepRevision === value.wave + 1 &&
      value.locked === false &&
      value.accepted === true &&
      value.reason === null &&
      value.rewardSettled === false &&
      value.remainingMs === 0
    );
  return (
    value.phase === 'result' &&
    value.stepRevision === value.wave + 2 &&
    value.locked === false &&
    value.accepted === true &&
    value.remainingMs === 0 &&
    (value.reason === 'failed' ||
      (settledReasons.has(value.reason) && value.wave > 0 && value.rewardSettled === true))
  );
}

function closedShape(value, sequence) {
  return (
    shape(value, ['actorId', 'records']) &&
    actorId(value.actorId) &&
    array(
      value.records,
      MAX_HISTORY,
      (entry) =>
        shape(entry, ['sessionId', 'stepRevision', 'accepted', 'wave', 'reason', 'rewardSettled']) &&
        sessionNumber(entry.sessionId, sequence) !== null &&
        positive(entry.stepRevision) &&
        [null, true, false].includes(entry.accepted) &&
        counter(entry.wave) &&
        entry.wave <= Number.MAX_SAFE_INTEGER - 2 &&
        closedReasons.has(entry.reason) &&
        typeof entry.rewardSettled === 'boolean' &&
        (entry.accepted === true || entry.wave === 0) &&
        (entry.accepted !== false || entry.reason === 'refused') &&
        (!entry.rewardSettled ||
          (entry.accepted === true && (settledReasons.has(entry.reason) || entry.reason === 'failed'))) &&
        (!settledReasons.has(entry.reason) ||
          (entry.accepted === true && entry.wave > 0 && entry.rewardSettled === true)) &&
        (entry.reason !== 'refused' ||
          (entry.accepted === false && entry.wave === 0 && entry.rewardSettled === false)),
    )
  );
}

function arenaShape(value, version = 1) {
  return (
    shape(value, [
      'actorId',
      'sessionId',
      'stoneId',
      'floor',
      'x',
      'y',
      'roomId',
      'wave',
      'backups',
      ...(version === 2 ? ['compounds', 'extraBackups'] : []),
    ]) &&
    actorId(value.actorId) &&
    text(value.sessionId) &&
    itemId(value.stoneId) &&
    floorNumber(value.floor) &&
    coordinate(value.x) &&
    coordinate(value.y) &&
    counter(value.roomId) &&
    positive(value.wave) &&
    array(value.backups, MAX_BACKUPS, (backup) => backupShape(backup, version)) &&
    (version !== 2 ||
      (validateHostSurvivalCompoundsShape(value) &&
        array(value.extraBackups, MAX_ALL_BACKUPS, (backup) => backupShape(backup, version))))
  );
}

/** Strict bounded JSON shape. This grants neither a source capability nor a reward receipt. */
export function validateHostSurvivalShape(data) {
  try {
    if (
      !shape(data, ['version', 'sequence', 'records', 'closed', 'arena']) ||
      ![1, 2].includes(data.version) ||
      !counter(data.sequence) ||
      !array(data.records, MAX_ACTORS, (entry) => recordShape(entry, data.sequence)) ||
      !array(data.closed, MAX_CLOSED_OWNERS, (entry) => closedShape(entry, data.sequence)) ||
      (data.arena !== null && !arenaShape(data.arena, data.version))
    )
      return false;
    const actors = new Set(),
      sessions = new Set(),
      closedOwners = new Set();
    let active = null,
      confirms = 0;
    for (const record of data.records) {
      if (actors.has(record.actorId) || sessions.has(record.sessionId)) return false;
      actors.add(record.actorId);
      sessions.add(record.sessionId);
      if (record.phase === 'confirm') confirms++;
      if (record.phase === 'active') {
        if (active !== null) return false;
        active = record;
      }
    }
    for (const owner of data.closed) {
      if (closedOwners.has(owner.actorId)) return false;
      closedOwners.add(owner.actorId);
      for (const record of owner.records) {
        if (sessions.has(record.sessionId)) return false;
        sessions.add(record.sessionId);
      }
    }
    if ((active !== null && confirms !== 0) || (active === null) !== (data.arena === null)) return false;
    return (
      active === null ||
      ['actorId', 'sessionId', 'stoneId', 'floor', 'x', 'y', 'roomId', 'wave'].every(
        (key) => active[key] === data.arena[key],
      )
    );
  } catch {
    return false;
  }
}

const check = (value, message) => {
  if (!value)
    throw Object.assign(new TypeError('Host checkpoint: survival ' + message), {
      code: 'CHECKPOINT_SURVIVAL_DATA',
    });
};

/** Cross-check full DATA references, including hidden arena roots and preserved registered doors. */
export function readHostSurvival(data, saved, { actors, items, owners, worldItems, recordKey } = {}) {
  check(validateHostSurvivalShape(data), 'invalid shape');
  check(
    object(saved) &&
      object(saved.game) &&
      object(saved.game.所有地牢层数据) &&
      array(
        actors,
        MAX_ACTORS + 1,
        (actor) =>
          object(actor) &&
          actorId(actor.id) &&
          object(actor.state) &&
          object(actor.state.attributes) &&
          point(actor.state.position),
      ) &&
      items instanceof Map &&
      owners instanceof Map &&
      worldItems instanceof Map &&
      typeof recordKey === 'function' &&
      new Set(actors.map((actor) => actor.id)).size === actors.length,
    'invalid saved graph context',
  );
  const game = saved.game,
    floors = game.所有地牢层数据,
    byId = new Map(actors.map((actor) => [actor.id, actor])),
    bodyIds = new Set(
      actors
        .filter((actor) => saved.engine?.role !== 'observer' || actor.id !== saved.localId)
        .map((actor) => actor.id),
    ),
    locks = new Map(),
    backupItemIds = new Set(),
    backupMonsterRefs = [],
    backupGiantPartRefs = [],
    sourceClaims = new Map(),
    namedFloorSources = new Map(),
    active = data.records.find((record) => record.phase === 'active') ?? null;
  let allArenaBackups = [];
  check(game.生存挑战激活 === (active !== null), 'global active flag differs from its owner');
  for (const owner of data.closed)
    check(
      saved.engine?.role !== 'observer' || owner.actorId !== saved.localId,
      'an engine observer has a survival receipt',
    );

  const floorAt = (number) => {
    const floor = floors[number],
      grid = floor?.序列化地牢格子,
      size = grid?.length;
    check(
      object(floor) &&
        positive(size) &&
        size <= MAX_GRID_SIZE &&
        array(grid, MAX_GRID_SIZE, (row) => array(row, MAX_GRID_SIZE, object) && row.length === size) &&
        Array.isArray(floor.房间列表) &&
        Array.isArray(floor.房间地图) &&
        floor.房间地图.length === size &&
        floor.房间地图.every((row) => Array.isArray(row) && row.length === size) &&
        Array.isArray(floor.序列化地上物品) &&
        Array.isArray(floor.序列化物品列表) &&
        Array.isArray(floor.序列化怪物列表) &&
        Array.isArray(floor.序列化门实例),
      'source floor is missing or incomplete',
    );
    return floor;
  };
  const claimNamedStair = (number, id, kind, x, y, hidden = false) => {
    const floor = floorAt(number);
    check(
      classifyStairPlaceholderIdentity(id, kind, number, floor.地牢生成方式) !== null,
      'named stair has no original mode/direction source',
    );
    const sources = namedFloorSources.get(number) ?? new Map();
    check(!sources.has(id), 'named stair has more than one live or canonical backup source');
    sources.set(id, { x, y, kind, hidden });
    namedFloorSources.set(number, sources);
  };
  const source = (entry) => {
    const floor = floorAt(entry.floor),
      grid = floor.序列化地牢格子,
      record = items.get(entry.stoneId),
      configuration = record?.配置,
      rooms = floor.房间列表.filter((room) => room?.id === entry.roomId);
    check(
      entry.floor === game.当前层数 &&
        entry.x < grid.length &&
        entry.y < grid.length &&
        shape(record, ['类名', '唯一标识符串', '配置']) &&
        record.类名 === '挑战石碑' &&
        record.唯一标识符串 === entry.stoneId &&
        object(configuration) &&
        worldItems.has(entry.stoneId) &&
        !owners.has(entry.stoneId) &&
        recordKey(record) === recordKey(worldItems.get(entry.stoneId)) &&
        configuration.x === entry.x &&
        configuration.y === entry.y &&
        configuration.类型 === '地形' &&
        configuration.能否拾起 === false &&
        configuration.是否正常物品 === false &&
        configuration.已装备 === false &&
        configuration.阻碍怪物 === true &&
        grid[entry.y][entry.x].类型 === 5 &&
        grid[entry.y][entry.x].关联物品标识 === entry.stoneId &&
        rooms.length === 1 &&
        floor.房间地图[entry.y][entry.x] === entry.roomId &&
        counter(rooms[0].x) &&
        counter(rooms[0].y) &&
        positive(rooms[0].w) &&
        positive(rooms[0].h) &&
        entry.x >= rooms[0].x &&
        entry.x < rooms[0].x + rooms[0].w &&
        entry.y >= rooms[0].y &&
        entry.y < rooms[0].y + rooms[0].h &&
        object(configuration.数据) &&
        typeof configuration.数据.已激活 === 'boolean' &&
        counter(configuration.数据.当前波数) &&
        Array.isArray(configuration.数据.自定义奖励) &&
        configuration.数据.已激活 === (entry.phase === 'active') &&
        (entry.phase !== 'active' || configuration.数据.当前波数 === entry.wave),
      'source is not its exact native unowned stone, room and wave',
    );
    const previous = sourceClaims.get(entry.stoneId);
    check(
      !previous || ['floor', 'x', 'y', 'roomId'].every((key) => previous[key] === entry[key]),
      'stone has conflicting source locations',
    );
    sourceClaims.set(entry.stoneId, entry);
  };
  for (const entry of data.records) {
    const actor = byId.get(entry.actorId),
      floor = floorAt(entry.floor),
      size = floor.序列化地牢格子.length;
    check(
      bodyIds.has(entry.actorId) &&
        actor &&
        entry.x < size &&
        entry.y < size &&
        entry.origin.x < size &&
        entry.origin.y < size &&
        Math.abs(entry.x - entry.origin.x) + Math.abs(entry.y - entry.origin.y) <= 1,
      'session has no exact real body, original reachable position or floor',
    );
    if (entry.phase === 'result') continue;
    check(!actor.downed && actor.state.attributes.当前生命值 > 0, 'live session has a downed owner');
    source(entry);
    if (entry.phase === 'confirm') {
      check(
        samePoint(actor.state.position, entry.origin) &&
          Math.abs(entry.x - entry.origin.x) + Math.abs(entry.y - entry.origin.y) <= 1 &&
          actor.state.attributes.允许移动 === 1 &&
          !locks.has(entry.actorId),
        'confirmation lost its original actor position or movement lock',
      );
      locks.set(entry.actorId, 'survival');
    }
  }

  const legacy = game.序列化生存挑战备份单元格;
  check(
    array(legacy, data.version === 2 ? MAX_ALL_BACKUPS : MAX_BACKUPS),
    'legacy backup table is missing or non-inert',
  );
  if (data.arena === null) check(legacy.length === 0, 'inactive challenge retained arena backups');
  else {
    const arena = data.arena,
      floor = floorAt(arena.floor),
      grid = floor.序列化地牢格子,
      size = grid.length,
      original = new Map(),
      hiddenMonsters = new Set(),
      doorClaims = new Set();
    const compounds = data.version === 2 ? readHostSurvivalCompounds(arena, floor) : null,
      allBackups = compounds?.allBackups ?? arena.backups,
      points = [];
    allArenaBackups = allBackups;
    for (let y = Math.max(0, arena.y - 25); y <= Math.min(size - 1, arena.y + 25); y++)
      for (let x = Math.max(0, arena.x - 25); x <= Math.min(size - 1, arena.x + 25); x++) {
        if (Math.abs(Math.hypot(x - arena.x, y - arena.y) - 25) >= 1) continue;
        points.push({ x, y });
      }
    check(points.length === arena.backups.length, 'original perimeter backup table is incomplete');
    if (data.version === 2) for (const { x, y } of arena.extraBackups) points.push({ x, y });
    let index = 0;
    for (const { x, y } of points) {
      const backup = allBackups[index],
        savedBackup = legacy[index],
        cell = grid[y][x];
      check(
        backup &&
          backup.x === x &&
          backup.y === y &&
          shape(savedBackup, [
            'x',
            'y',
            '类型',
            '背景类型',
            '墙壁',
            '关联物品标识',
            '关联怪物索引',
            '颜色索引',
            '标识',
            ...(data.version === 2 ? ['giantPart'] : []),
          ]) &&
          savedBackup.x === x &&
          savedBackup.y === y &&
          savedBackup.类型 === backup.类型 &&
          savedBackup.背景类型 === backup.背景类型 &&
          walls(savedBackup.墙壁) &&
          sameWalls(savedBackup.墙壁, backup.墙壁) &&
          savedBackup.关联物品标识 === backup.itemId &&
          savedBackup.关联怪物索引 === backup.monsterIndex &&
          (data.version !== 2 || sameGiantPart(savedBackup.giantPart, backup.giantPart)) &&
          savedBackup.颜色索引 === backup.颜色索引 &&
          savedBackup.标识 === backup.标识 &&
          cell.类型 === 0 &&
          (cell.背景类型 ?? 0) === 0 &&
          cell.关联物品标识 == null &&
          cell.关联怪物索引 == null &&
          (cell.标识符串 ?? null) === backup.标识,
        'arena is not the complete original row-major sealed ring or differs from legacy backups',
      );
      original.set(`${x}:${y}`, backup);
      if (backup.itemValue) {
        const value = backup.itemValue;
        check(
          classifyStairPlaceholderIdentity(value.id, value.kind, arena.floor, floor.地牢生成方式) !== null,
          'stair backup has no matching original floor mode and direction',
        );
        if (namedStairIds.has(value.id))
          claimNamedStair(arena.floor, value.id, value.kind, value.x, value.y, true);
      }
      if (backup.itemId !== null) {
        check(
          !backupItemIds.has(backup.itemId) && !sourceClaims.has(backup.itemId),
          'hidden item has a second backup or live source root',
        );
        backupItemIds.add(backup.itemId);
      }
      if (data.version === 2 && backup.giantPart !== null) {
        const part = backup.giantPart,
          proof = compounds.members.get(`giant:${part.headIndex}:${part.partIndex}`);
        check(proof && samePoint(proof.member, backup), 'giant child has no exact native component slot');
        backupGiantPartRefs.push({
          floor: arena.floor,
          headIndex: part.headIndex,
          partIndex: part.partIndex,
        });
      } else if (backup.monsterIndex !== null) {
        const monster = floor.序列化怪物列表[backup.monsterIndex];
        check(
          !hiddenMonsters.has(backup.monsterIndex) &&
            object(monster) &&
            monster.怪物索引 === backup.monsterIndex &&
            text(monster.类名) &&
            object(monster.配置) &&
            monster.配置.x === x &&
            monster.配置.y === y &&
            (monster.配置.层数 == null || monster.配置.层数 === arena.floor),
          'hidden monster lost its actual capture-time index or coordinates',
        );
        hiddenMonsters.add(backup.monsterIndex);
        backupMonsterRefs.push({ floor: arena.floor, index: backup.monsterIndex });
      }
      if (backup.doorId !== null) doorClaims.add(backup.doorId);
      if ([3, 4].includes(backup.背景类型))
        check(backup.doorId !== null, 'original door cell has no registered door identity');
      index++;
    }
    check(
      index === allBackups.length && index === legacy.length,
      'arena backup table has omitted, duplicate or extra cells',
    );
    for (const row of grid)
      for (const cell of row)
        check(!hiddenMonsters.has(cell.关联怪物索引), 'hidden monster also has a current grid root');

    const doors = new Map(floor.序列化门实例.map((door) => [door.唯一标识符串, door]));
    check(doors.size === floor.序列化门实例.length, 'door identity is duplicated');
    const effective = (x, y) => {
      const backup = original.get(`${x}:${y}`),
        cell = grid[y]?.[x];
      return (
        cell && {
          cell,
          background: backup ? backup.背景类型 : (cell.背景类型 ?? 0),
          id: backup ? backup.标识 : (cell.标识符串 ?? null),
        }
      );
    };
    for (const backup of allBackups)
      check(
        !doors.has(backup.标识) || backup.doorId === backup.标识,
        'registered ring marker is not its original door root',
      );
    for (const id of doorClaims) {
      const door = doors.get(id),
        aliases = [];
      check(
        shape(door, ['唯一标识符串', '类型', '是否上锁', '房间ID', '所在位置']) &&
          door.唯一标识符串 === id &&
          ['门', '上锁的门'].includes(door.类型) &&
          typeof door.是否上锁 === 'boolean' &&
          door.是否上锁 === (door.类型 === '上锁的门') &&
          counter(door.房间ID) &&
          point(door.所在位置),
        'hidden door has no exact registered record',
      );
      const rooms = floor.房间列表.filter((room) => room?.id === door.房间ID);
      check(rooms.length === 1 && Array.isArray(rooms[0].门), 'door has no unique original room');
      for (let y = 0; y < size; y++)
        for (let x = 0; x < size; x++) {
          const view = effective(x, y);
          if (view.id !== id) continue;
          check(
            view.background === (door.是否上锁 ? 4 : 3) &&
              rooms[0].门.filter((location) => location?.x === x && location?.y === y).length === 1,
            'registered door alias differs from its original type or room membership',
          );
          aliases.push({ x, y, view });
          const pair = view.cell.配对单元格位置;
          if (pair != null) {
            check(
              point(pair) &&
                pair.x < size &&
                pair.y < size &&
                Math.abs(pair.x - x) + Math.abs(pair.y - y) === 1,
              'door pair is invalid',
            );
            const other = effective(pair.x, pair.y),
              reciprocal = other?.cell.配对单元格位置,
              pairedDoor = other && doors.get(other.id);
            check(
              other &&
                pairedDoor &&
                pairedDoor.房间ID === door.房间ID &&
                [3, 4].includes(other.background) &&
                point(reciprocal) &&
                reciprocal.x === x &&
                reciprocal.y === y,
              'sealed door lost its reciprocal registered pair',
            );
            doorClaims.add(other.id);
          }
        }
      check(
        aliases.length > 0 &&
          aliases.length <= 2 &&
          aliases.some((alias) => samePoint(alias, door.所在位置)) &&
          (aliases.length !== 2 ||
            aliases.every(
              (alias, i) =>
                alias.view.cell.配对单元格位置 && samePoint(alias.view.cell.配对单元格位置, aliases[1 - i]),
            )),
        'registered door is orphaned, noncanonical or has an extra UID alias',
      );
      for (const [number, otherFloor] of Object.entries(floors))
        if (Number(number) !== arena.floor)
          check(
            !otherFloor.序列化门实例.some((entry) => entry.唯一标识符串 === id),
            'hidden door identity belongs to another floor',
          );
    }
  }

  for (const [number, floor] of Object.entries(floors))
    for (const room of floor.房间列表) {
      const expected = active !== null && Number(number) === active.floor && room.id === active.roomId;
      check(
        (room.isSurvivalChallenge === true) === expected &&
          (room.isSurvivalChallenge === undefined || typeof room.isSurvivalChallenge === 'boolean') &&
          (!expected || room.survivalWave === active.wave),
        'room active flag or wave has no exact owner',
      );
    }

  const claimedIds = new Set([...sourceClaims.keys(), ...backupItemIds]),
    counts = new Map(),
    ground = new Map(),
    timers = new Map(),
    cells = new Map(),
    retained = new Map(),
    privateRoots = new Map();
  const countRecords = (root, allowNamedRoot = false) => {
    const pending = [{ value: root, depth: 0 }],
      seen = new WeakSet();
    let nodes = 0;
    while (pending.length) {
      const { value, depth } = pending.pop();
      check(++nodes <= MAX_TREE_NODES && depth <= MAX_TREE_DEPTH, 'item graph exceeds inert tree limits');
      if (value === null || typeof value !== 'object') continue;
      check(!seen.has(value), 'item record graph is cyclic or aliases a data object');
      seen.add(value);
      check(Array.isArray(value) || object(value), 'item record graph has a foreign prototype');
      const descriptors = Object.getOwnPropertyDescriptors(value);
      for (const key of Reflect.ownKeys(descriptors)) {
        check(
          typeof key === 'string' && Object.hasOwn(descriptors[key], 'value'),
          'item record graph has an accessor or symbol key',
        );
        if (key === 'length' && Array.isArray(value)) continue;
        pending.push({ value: descriptors[key].value, depth: depth + 1 });
      }
      if (typeof value.类名 === 'string' && object(value.配置) && claimedIds.has(value.唯一标识符串))
        counts.set(value.唯一标识符串, (counts.get(value.唯一标识符串) ?? 0) + 1);
      if (typeof value.类名 === 'string' && namedStairIds.has(value.唯一标识符串))
        check(
          allowNamedRoot && value === root,
          'named stair is also a private, retained, timer, portal or embedded item record',
        );
    }
  };
  for (const [number, floor] of Object.entries(floors)) {
    for (const [list, membership] of [
      [floor.序列化地上物品, ground],
      [floor.序列化物品列表, timers],
    ])
      for (const record of list) {
        const named = namedStairIds.has(record.唯一标识符串);
        if (named) {
          const configuration = record.配置,
            kind = record.唯一标识符串 === 'Symbol(楼梯_上楼)' ? 7 : 6,
            cell = floor.序列化地牢格子[configuration?.y]?.[configuration?.x];
          check(
            list === floor.序列化地上物品 &&
              record.类名 === 'Object' &&
              object(configuration) &&
              configuration.类型 === '楼梯' &&
              coordinate(configuration.x) &&
              coordinate(configuration.y) &&
              configuration.能否拾起 === false &&
              configuration.是否正常物品 === false &&
              configuration.已装备 === false &&
              configuration.装备槽位 === null &&
              object(configuration.数据) &&
              Object.keys(configuration.数据).length === 0 &&
              cell?.类型 === kind &&
              cell.关联物品图标 === configuration.图标 &&
              (cell.关联物品标识 == null || cell.关联物品标识 === record.唯一标识符串),
            'named stair is not its exact unowned ground-cell placeholder record',
          );
          claimNamedStair(Number(number), record.唯一标识符串, kind, configuration.x, configuration.y);
        }
        countRecords(record, named);
        if (record.类名 === '挑战石碑' && record.配置?.数据?.已激活 === true)
          check(
            active !== null &&
              record.唯一标识符串 === active.stoneId &&
              Number(number) === active.floor &&
              record.配置.数据.当前波数 === active.wave,
            'activated world stone has no exact active run',
          );
        if (claimedIds.has(record.唯一标识符串)) {
          const id = record.唯一标识符串,
            entries = membership.get(id) ?? [];
          entries.push({ floor: Number(number), record });
          membership.set(id, entries);
        }
      }
    for (const monster of floor.序列化怪物列表) if (monster.掉落物) countRecords(monster.掉落物);
    const namedCells = new Set();
    for (let y = 0; y < floor.序列化地牢格子.length; y++)
      for (let x = 0; x < floor.序列化地牢格子.length; x++) {
        const id = floor.序列化地牢格子[y][x].关联物品标识;
        if (namedStairIds.has(id)) {
          const source = namedFloorSources.get(Number(number))?.get(id);
          check(
            source && !source.hidden && source.x === x && source.y === y && !namedCells.has(id),
            'named stair cell has no unique matching native source',
          );
          namedCells.add(id);
        }
        if (!claimedIds.has(id)) continue;
        const entries = cells.get(id) ?? [];
        entries.push({ floor: Number(number), x, y });
        cells.set(id, entries);
      }
  }
  for (const actor of actors)
    for (const record of actor.items) {
      countRecords(record);
      if (claimedIds.has(record.唯一标识符串)) {
        const id = record.唯一标识符串,
          entries = privateRoots.get(id) ?? [];
        entries.push({ actor, record });
        privateRoots.set(id, entries);
      }
    }
  for (const entry of saved.sources) {
    countRecords(entry.record);
    check(
      entry.record.类名 !== '挑战石碑' || entry.record.配置?.数据?.已激活 !== true,
      'a hidden stone cannot retain an active run',
    );
    if (claimedIds.has(entry.record.唯一标识符串)) {
      const id = entry.record.唯一标识符串;
      check(!retained.has(id), 'retained arena item is duplicated');
      retained.set(id, entry);
    }
  }
  for (const record of game.所有传送门 ?? []) {
    check(!claimedIds.has(record.唯一标识符串), 'survival item is also in the portal index');
    countRecords(record);
  }
  for (const [id, entry] of sourceClaims) {
    const locations = cells.get(id) ?? [],
      roots = ground.get(id) ?? [];
    check(
      counts.get(id) === 1 &&
        locations.length === 1 &&
        roots.length === 1 &&
        locations[0].floor === entry.floor &&
        samePoint(locations[0], entry) &&
        roots[0].floor === entry.floor &&
        !timers.has(id) &&
        !retained.has(id) &&
        !privateRoots.has(id),
      'stone source has another private, embedded, timer or floor alias',
    );
  }
  if (data.arena)
    for (const backup of allArenaBackups) {
      const id = backup.itemId;
      if (id === null) continue;
      const record = items.get(id),
        configuration = record?.配置,
        privateEntries = privateRoots.get(id) ?? [],
        timerEntries = timers.get(id) ?? [],
        retainedEntry = retained.get(id),
        ownerId = owners.get(id);
      check(
        shape(record, ['类名', '唯一标识符串', '配置']) &&
          text(record.类名) &&
          record.类名 !== 'Object' &&
          record.唯一标识符串 === id &&
          object(configuration) &&
          configuration.类型 !== '楼梯' &&
          configuration.x === backup.x &&
          configuration.y === backup.y &&
          (configuration.层数 == null || configuration.层数 === data.arena.floor) &&
          counts.get(id) === 1 &&
          !cells.has(id) &&
          !ground.has(id) &&
          (ownerId == null || bodyIds.has(ownerId)),
        'hidden item lost its original native record, coordinates, owner or unique root',
      );
      const deployedPet =
        privateEntries.length === 1 &&
        petTypes.has(record.类名) &&
        privateEntries[0].actor.id === ownerId &&
        bodyIds.has(ownerId) &&
        privateEntries[0].actor.pets.includes(id) &&
        !privateEntries[0].actor.inventory.includes(id) &&
        !privateEntries[0].actor.equipment.some((entry) => entry.id === id) &&
        configuration.是否已放置 === true &&
        configuration.层数 === data.arena.floor &&
        recordKey(privateEntries[0].record) === recordKey(record);
      check(
        privateEntries.length === 0 || deployedPet,
        'hidden item aliases private inventory, pet gear or another actor root',
      );
      check(
        (deployedPet ? 1 : 0) + timerEntries.length + (retainedEntry ? 1 : 0) === 1 &&
          timerEntries.every(
            (entry) =>
              entry.floor === data.arena.floor &&
              worldItems.has(id) &&
              recordKey(entry.record) === recordKey(record),
          ) &&
          (!retainedEntry ||
            (owners.has(id) &&
              retainedEntry.ownerId === ownerId &&
              recordKey(retainedEntry.record) === recordKey(record))) &&
          (!worldItems.has(id) || timerEntries.length === 1),
        'hidden item has no exact retained, timer or deployed-pet record',
      );
      for (const floor of Object.values(floors))
        check(
          !floor.序列化门实例.some((door) => door.唯一标识符串 === id),
          'hidden item is also a registered door',
        );
    }
  return data.version === 2
    ? { locks, backupItemIds, backupMonsterRefs, backupGiantPartRefs }
    : { locks, backupItemIds, backupMonsterRefs };
}
