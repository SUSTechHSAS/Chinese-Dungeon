import { cloneHostData } from '../network/host-state-data.js';
import { createWizardLibraryRooms } from './wizard-library-layout.js';

const MAX_SIZE = 512;
const SOURCE_KEYS = ['floor', 'kind', 'phase', 'monsterIndex', 'origin', 'requested', 'roomIndex', 'exit'];
const phases = new Set(['alive', 'pending', 'placed', 'retired']);
const finalRoom = Object.freeze(createWizardLibraryRooms().find((room) => room.名称 === '最终秘室'));
const failure = (detail) =>
  Object.assign(new TypeError('Native boss exit: ' + detail), { code: 'BOSS_EXIT_STATE_INVALID' });
const check = (value, detail = 'invalid state') => {
  if (!value) throw failure(detail);
};
const integer = (value) => Number.isSafeInteger(value) && value >= 0;
const object = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const shape = (value, keys) =>
  object(value) &&
  Object.keys(value).length === keys.length &&
  keys.every((key) => Object.hasOwn(value, key));
const point = (value, size = MAX_SIZE) =>
  shape(value, ['x', 'y']) && integer(value.x) && integer(value.y) && value.x < size && value.y < size;
const own = (value, key, required = true) => {
  const descriptor = value && Object.getOwnPropertyDescriptor(value, key);
  check(!descriptor || Object.hasOwn(descriptor, 'value'), 'accessor in saved source graph');
  check(!required || descriptor, 'missing saved source graph field: ' + key);
  return descriptor?.value;
};
const list = (value, maximum) => {
  check(
    Array.isArray(value) &&
      Object.getPrototypeOf(value) === Array.prototype &&
      value.length <= maximum &&
      Reflect.ownKeys(value).length === value.length + 1,
    'invalid saved source list',
  );
  for (let i = 0; i < value.length; i++) own(value, String(i));
  return value;
};
const sameRoom = (room) =>
  object(room) && ['名称', 'id', 'x', 'y', 'w', 'h'].every((key) => own(room, key) === finalRoom[key]);
const inside = (position, room) =>
  position.x >= room.x &&
  position.x < room.x + room.w &&
  position.y >= room.y &&
  position.y < room.y + room.h;

/** Only two bounded, inert source receipts. This validator grants no native execution identity. */
export function readBossExitState(value) {
  let saved;
  try {
    saved = cloneHostData(value, { maxNodes: 256, maxDepth: 8, maxBytes: 16 * 1024 });
  } catch {
    throw failure('state is not bounded ordinary data');
  }
  check(
    shape(saved, ['version', 'sources']) &&
      saved.version === 1 &&
      Array.isArray(saved.sources) &&
      saved.sources.length <= 2,
  );
  const kinds = new Set(),
    floors = new Set();
  for (const source of saved.sources) {
    check(shape(source, SOURCE_KEYS) && phases.has(source.phase) && point(source.origin));
    check(
      (source.kind === 'maze' && source.floor === 5) || (source.kind === 'archmage' && source.floor === 10),
    );
    check(!kinds.has(source.kind) && !floors.has(source.floor), 'duplicate source kind/floor');
    kinds.add(source.kind);
    floors.add(source.floor);
    if (source.phase === 'alive') {
      check(
        integer(source.monsterIndex) &&
          source.monsterIndex < MAX_SIZE * MAX_SIZE &&
          source.requested === null &&
          source.roomIndex === null &&
          source.exit === null,
      );
      continue;
    }
    check(source.monsterIndex === null, 'a dead receipt cannot reference a monster');
    if (source.phase === 'retired') {
      check(
        source.requested === null && source.roomIndex === null && source.exit === null,
        'retired source retained retry authority',
      );
      continue;
    }
    if (source.kind === 'maze') {
      check(
        point(source.requested) &&
          source.roomIndex === null &&
          Math.abs(source.requested.x - source.origin.x) <= 1 &&
          Math.abs(source.requested.y - source.origin.y) <= 1,
        'maze request is not its original adjacent death candidate',
      );
    } else
      check(
        source.requested === null && integer(source.roomIndex) && source.roomIndex < MAX_SIZE * MAX_SIZE,
        'archmage request lost its final room',
      );
    check(source.phase === 'placed' ? point(source.exit) : source.exit === null);
  }
  return saved;
}

/** Prove declared receipts against the already parsed private save graph; never discover receipts
 * by scanning class names. The root reader remains responsible for the whole graph's data bounds. */
export function readBossExitStateAgainstSave(value, saved) {
  const state = readBossExitState(value);
  const game = own(saved, 'game'),
    floors = own(game, '所有地牢层数据');
  check(object(floors), 'missing saved floors');
  for (const source of state.sources) {
    const floor = own(floors, String(source.floor)),
      grid = list(own(floor, '序列化地牢格子'), MAX_SIZE),
      size = grid.length;
    check(size >= 100 && point(source.origin, size), 'source left its bounded named floor');
    for (const row of grid) check(list(row, MAX_SIZE).length === size, 'non-square source grid');
    const monsters = list(own(floor, '序列化怪物列表'), MAX_SIZE * MAX_SIZE);
    const rooms = list(own(floor, '房间列表'), MAX_SIZE * MAX_SIZE),
      roomMap = list(own(floor, '房间地图'), MAX_SIZE);
    check(roomMap.length === size && roomMap.every((row) => list(row, MAX_SIZE).length === size));
    let room = null;
    if (source.kind === 'maze')
      check(
        rooms.length === 0 && roomMap.every((row) => row.every((index) => index === -1)),
        'maze source lost its original roomless layout',
      );
    else {
      const matches = rooms.filter(sameRoom);
      check(matches.length === 1, 'archmage source lost the exact original final room');
      room = matches[0];
      if (source.phase === 'pending' || source.phase === 'placed')
        check(rooms[source.roomIndex] === room, 'stair request changed its canonical final room index');
    }
    const className = source.kind === 'maze' ? '米诺陶' : '大魔法师';
    const originals = monsters.filter(
      (record) =>
        own(record, '类名') === className &&
        (source.kind === 'maze' || own(own(record, '配置'), 'isClone', false) !== true),
    );
    if (source.phase === 'alive') {
      const monster = monsters[source.monsterIndex],
        configuration = monster && own(monster, '配置');
      check(
        monster &&
          originals.length === 1 &&
          originals[0] === monster &&
          own(monster, '怪物索引') === source.monsterIndex,
        'living source is not its canonical unique original monster',
      );
      check(
        own(configuration, 'x') === source.origin.x &&
          own(configuration, 'y') === source.origin.y &&
          Number.isFinite(own(configuration, '当前生命值')) &&
          own(configuration, '当前生命值') > 0,
        'living source position/health changed',
      );
      check(
        own(grid[source.origin.y][source.origin.x], '关联怪物索引') === source.monsterIndex,
        'living source lost its actual floor cell',
      );
      let memberships = 0;
      for (const row of grid)
        for (const cell of row) if (own(cell, '关联怪物索引', false) === source.monsterIndex) memberships++;
      check(memberships === 1, 'living boss has another cell alias');
    } else check(originals.length === 0, 'dead boss receipt reconstructed a monster');
    if (source.requested) check(point(source.requested, size));
    if (source.phase !== 'placed') continue;
    check(
      point(source.exit, size) && (source.kind === 'maze' || inside(source.exit, room)),
      'exit left its original placement region',
    );
    const cell = grid[source.exit.y][source.exit.x];
    // v1535 serializes stairs as a cell type/icon plus a redundant Object ground record,
    // not a normal cell item-ID link. Shared Symbol.for IDs cannot prove a location alone.
    check(
      own(cell, '类型') === 6 &&
        own(cell, '关联物品标识', false) == null &&
        own(cell, '关联怪物索引', false) == null,
      'declared exit is not an unoccupied downstairs cell',
    );
    const ground = list(own(floor, '序列化地上物品'), MAX_SIZE * MAX_SIZE);
    const stairs = ground.filter((record) => {
      if (own(record, '类名') !== 'Object') return false;
      const config = own(record, '配置');
      if (own(config, '类型') !== '楼梯') return false;
      const x = own(config, 'x', false),
        y = own(config, 'y', false);
      if (x === source.exit.x && y === source.exit.y) return true;
      if (x != null || y != null || own(record, '唯一标识符串') !== 'Symbol(楼梯_6)') return false;
      // The original cold cell codec has no x/y on its plain stair. Its single
      // downstairs cell, not the shared ID by itself, is the remaining position proof.
      return (
        grid.reduce(
          (sum, row) => sum + row.filter((candidate) => own(candidate, '类型', false) === 6).length,
          0,
        ) === 1
      );
    });
    check(stairs.length === 1, 'exit has no unique native stair ground receipt');
    const stair = stairs[0],
      config = own(stair, '配置'),
      id = own(stair, '唯一标识符串');
    check(
      id === 'Symbol(楼梯_6)' || (source.kind === 'maze' && id === 'Symbol(楼梯_下楼)'),
      'exit lost its original downstairs symbol',
    );
    check(
      own(config, '能否拾起') === false &&
        own(config, '是否正常物品') === false &&
        own(config, '已装备') === false &&
        own(config, '装备槽位') === null &&
        own(config, '数量') === 1 &&
        own(config, '最大堆叠数量') === 1,
      'exit became a private or consumable item',
    );
    const data = own(config, '数据');
    check(object(data) && Reflect.ownKeys(data).length === 0, 'stair acquired executable/custom state');
    check(own(cell, '关联物品图标', false) === own(config, '图标'), 'stair and cell icon disagree');
    for (const timer of list(own(floor, '序列化物品列表'), MAX_SIZE * MAX_SIZE))
      check(own(timer, '唯一标识符串') !== id, 'stair is also a timer');
    for (const door of list(own(floor, '序列化门实例'), MAX_SIZE * MAX_SIZE))
      check(own(door, '唯一标识符串') !== id, 'stair is also a door');
  }
  if (state.sources.some((source) => source.phase === 'placed')) {
    const ids = new Set(['Symbol(楼梯_6)', 'Symbol(楼梯_下楼)']),
      allowed = new Set();
    for (const floor of Object.values(floors))
      for (const record of list(own(floor, '序列化地上物品'), MAX_SIZE * MAX_SIZE))
        if (own(record, '类名') === 'Object' && own(own(record, '配置'), '类型') === '楼梯')
          allowed.add(record);
    const stack = [[saved, 0]];
    let visited = 0;
    while (stack.length) {
      const [entry, depth] = stack.pop();
      check(++visited <= 4000000 && depth <= 64, 'stair alias graph exceeded bounds');
      if (!entry || typeof entry !== 'object') continue;
      const id = own(entry, '唯一标识符串', false);
      if (ids.has(id) && own(entry, '类名', false) !== undefined)
        check(allowed.has(entry), 'stair has a private, embedded, timer or portal record');
      for (const descriptor of Object.values(Object.getOwnPropertyDescriptors(entry))) {
        check(Object.hasOwn(descriptor, 'value'), 'accessor in saved stair graph');
        if (descriptor.value && typeof descriptor.value === 'object')
          stack.push([descriptor.value, depth + 1]);
      }
    }
  }
  return state;
}
