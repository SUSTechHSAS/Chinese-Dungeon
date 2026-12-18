import { constants } from 'node:fs';
import { lstat, open, realpath } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { basename, isAbsolute, resolve } from 'node:path';
import { TextDecoder } from 'node:util';
import { createGlobalSettings } from '../src/state/global-settings.js';
import { createCustomGameSettings, createPlayerAttributes } from '../src/state/defaults.js';
import { isTimedMonsterReferenceList } from '../src/features/persistence/timed-monsters.js';
import { isCustomMapSummary, isCustomMapPlayerDefaults } from '../src/features/network/custom-map.js';
import { readServerOptionRecord } from './server-options.mjs';

export const CUSTOM_MAP_LIMITS = Object.freeze({
  maxBytes: 32 * 1024 * 1024,
  maxNodes: 2000000,
  maxDepth: 64,
  maxFloors: 32,
  maxSize: 512,
  maxCells: 160000,
});
const fail = (code) => Object.assign(new Error(code), { code });
const check = (condition, code = 'CUSTOM_MAP_INVALID_DATA') => {
  if (!condition) throw fail(code);
};
const object = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const counter = (value) => Number.isSafeInteger(value) && value >= 0;
const symbol = (value) => typeof value === 'string' && /^Symbol\(.+\)$/.test(value);
const point = (value, size) =>
  object(value) && counter(value.x) && counter(value.y) && value.x < size && value.y < size;
const sameFile = (before, after) =>
  ['dev', 'ino', 'size', 'mtimeMs', 'ctimeMs'].every((key) => before[key] === after[key]);
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');

function validateData(root) {
  const stack = [[root, 0]];
  let nodes = 0;
  while (stack.length) {
    const [value, depth] = stack.pop();
    check(
      ++nodes <= CUSTOM_MAP_LIMITS.maxNodes && depth <= CUSTOM_MAP_LIMITS.maxDepth,
      'CUSTOM_MAP_DATA_LIMIT',
    );
    if (value === null || ['string', 'boolean'].includes(typeof value)) continue;
    if (typeof value === 'number') {
      check(Number.isFinite(value));
      continue;
    }
    check(typeof value === 'object');
    for (const [key, entry] of Object.entries(value)) {
      check(!['__proto__', 'prototype', 'constructor'].includes(key), 'CUSTOM_MAP_UNSAFE_KEY');
      stack.push([entry, depth + 1]);
    }
  }
}

/** Decode before touching any room. Native constructors and published integrity are checked in its Worker. */
export function readCustomMapText(serialized) {
  check(
    typeof serialized === 'string' && Buffer.byteLength(serialized, 'utf8') <= CUSTOM_MAP_LIMITS.maxBytes,
    'CUSTOM_MAP_SIZE_LIMIT',
  );
  let level;
  try {
    level = JSON.parse(serialized.replace(/^\uFEFF/, ''));
  } catch {
    throw fail('CUSTOM_MAP_INVALID_JSON');
  }
  validateData(level);
  check(object(level) && (level.版本 === 'v1' || level.版本 === undefined), 'CUSTOM_MAP_UNSUPPORTED_FORMAT');
  check(level.isPublished === true || object(level.编辑器状态数据), 'CUSTOM_MAP_NOT_EDITOR_OR_PUBLISHED');
  if (level.isPublished === true)
    check(
      typeof level.signature === 'string' && /^[0-9a-f]{64}$/.test(level.signature),
      'CUSTOM_MAP_INVALID_SIGNATURE',
    );
  check(level.游戏版本 === undefined || counter(level.游戏版本), 'CUSTOM_MAP_INVALID_VERSION');
  check(counter(level.当前层数) && object(level.所有地牢层数据), 'CUSTOM_MAP_CURRENT_FLOOR_MISSING');
  const floors = Object.entries(level.所有地牢层数据);
  check(
    floors.length > 0 &&
      floors.length <= CUSTOM_MAP_LIMITS.maxFloors &&
      Object.hasOwn(level.所有地牢层数据, level.当前层数),
    'CUSTOM_MAP_CURRENT_FLOOR_MISSING',
  );
  let cells = 0;
  for (const [key, floor] of floors) {
    check(String(Number(key)) === key && counter(Number(key)) && object(floor), 'CUSTOM_MAP_INVALID_FLOOR');
    const grid = floor.序列化地牢格子,
      size = grid?.length;
    check(
      Array.isArray(grid) &&
        size > 0 &&
        size <= CUSTOM_MAP_LIMITS.maxSize &&
        grid.every((row) => Array.isArray(row) && row.length === size && row.every(object)),
      'CUSTOM_MAP_INVALID_GRID',
    );
    check((cells += size * size) <= CUSTOM_MAP_LIMITS.maxCells, 'CUSTOM_MAP_CELL_LIMIT');
    check(point(floor.玩家初始位置, size), 'CUSTOM_MAP_INVALID_SPAWN');
    check(
      Array.isArray(floor.房间列表) &&
        Array.isArray(floor.房间地图) &&
        floor.房间地图.length === size &&
        floor.房间地图.every(
          (row) =>
            Array.isArray(row) &&
            row.length === size &&
            row.every((id) => Number.isSafeInteger(id) && id >= -1),
        ),
      'CUSTOM_MAP_INVALID_ROOMS',
    );
    const roomIds = new Set();
    for (const room of floor.房间列表) {
      check(object(room) && counter(room.id) && !roomIds.has(room.id), 'CUSTOM_MAP_INVALID_ROOMS');
      roomIds.add(room.id);
    }
    check(
      floor.房间地图.every((row) => row.every((id) => id === -1 || roomIds.has(id))),
      'CUSTOM_MAP_INVALID_ROOM_REFERENCE',
    );
    const itemRecord = (record) =>
      object(record) && typeof record.类名 === 'string' && symbol(record.唯一标识符串) && object(record.配置);
    for (const name of ['序列化地上物品', '序列化物品列表'])
      check(Array.isArray(floor[name]) && floor[name].every(itemRecord), 'CUSTOM_MAP_INVALID_ITEMS');
    check(
      Array.isArray(floor.序列化怪物列表) &&
        floor.序列化怪物列表.every(
          (record, index) =>
            object(record) &&
            typeof record.类名 === 'string' &&
            object(record.配置) &&
            record.怪物索引 === index &&
            ((record.配置.x === null && record.配置.y === null) || point(record.配置, size)),
        ),
      'CUSTOM_MAP_INVALID_MONSTERS',
    );
    check(
      isTimedMonsterReferenceList(floor.计时怪物引用, floor.序列化怪物列表, floor.序列化物品列表.length),
      'CUSTOM_MAP_INVALID_TIMERS',
    );
    const items = new Set(floor.序列化地上物品.map((record) => record.唯一标识符串));
    for (const row of grid)
      for (const cell of row) {
        check(cell.关联物品标识 == null || items.has(cell.关联物品标识), 'CUSTOM_MAP_UNRESOLVED_ITEM');
        check(
          cell.关联怪物索引 == null ||
            (counter(cell.关联怪物索引) && cell.关联怪物索引 < floor.序列化怪物列表.length),
          'CUSTOM_MAP_UNRESOLVED_MONSTER',
        );
      }
    check(
      Array.isArray(floor.序列化门实例) &&
        floor.序列化门实例.every(
          (door) => object(door) && symbol(door.唯一标识符串) && point(door.所在位置, size),
        ),
      'CUSTOM_MAP_INVALID_DOORS',
    );
  }
  return level;
}

export function prepareCustomMapSave(level) {
  check(
    object(level.自定义游戏设置 ?? {}) &&
      object(level.UI ?? {}) &&
      object(level.玩家 ?? {}) &&
      object(level.永久Buffs ?? {}) &&
      Array.isArray(level.永久Buffs?.已获得效果 ?? []),
    'CUSTOM_MAP_INVALID_SETTINGS',
  );
  const defaults = createGlobalSettings('restore'),
    global = level.自定义全局设置 ?? {};
  check(
    object(global) && object(global.玩家属性 ?? {}) && object(global.胜利条件 ?? {}),
    'CUSTOM_MAP_INVALID_SETTINGS',
  );
  const globalSettings = {
    ...defaults,
    ...global,
    玩家属性: { ...defaults.玩家属性, ...global.玩家属性 },
    胜利条件: { ...defaults.胜利条件, ...global.胜利条件 },
  };
  check(
    Number.isFinite(globalSettings.初始生命值) &&
      globalSettings.初始生命值 > 0 &&
      Number.isFinite(globalSettings.初始能量值) &&
      globalSettings.初始能量值 > 0 &&
      counter(globalSettings.初始背包容量) &&
      globalSettings.初始背包容量 <= 9999,
    'CUSTOM_MAP_INVALID_PLAYER_SETTINGS',
  );
  check(
    Array.isArray(globalSettings.全局天气) &&
      globalSettings.全局天气.every((weather) => typeof weather === 'string'),
    'CUSTOM_MAP_INVALID_WEATHER',
  );
  const attributes = createPlayerAttributes();
  for (const [key, value] of Object.entries(globalSettings.玩家属性)) {
    if (!Object.hasOwn(attributes, key)) {
      check(typeof value === 'number' && Number.isFinite(value), 'CUSTOM_MAP_INVALID_PLAYER_SETTINGS');
      continue;
    }
    const expected = attributes[key];
    check(
      Array.isArray(expected)
        ? Array.isArray(value)
        : typeof value === typeof expected || (typeof expected === 'boolean' && Number.isFinite(value)),
      'CUSTOM_MAP_INVALID_PLAYER_SETTINGS',
    );
  }
  const playerDefaults = {
    equipmentCapacity: level.玩家?.最大装备槽数量 ?? 8,
    permanentBuffs: { ...(level.永久Buffs ?? {}), 已获得效果: [...(level.永久Buffs?.已获得效果 ?? [])] },
  };
  check(isCustomMapPlayerDefaults(playerDefaults), 'CUSTOM_MAP_INVALID_PLAYER_SETTINGS');
  const save = {
    ...level,
    自定义全局设置: globalSettings,
    自定义游戏设置: { ...createCustomGameSettings(), ...level.自定义游戏设置 },
    联机开局配置: null,
    编辑器状态数据: {},
    // The observer must never inherit or execute the editor's backpack, pets or player effects.
    玩家职业: null,
    玩家: { 最大装备槽数量: playerDefaults.equipmentCapacity },
    当前出战宠物列表: [],
    宠物状态: [],
    永久Buffs: { 已获得效果: [] },
    教程: { 阶段: 6, 最高阶段: 6, 是否教程层: false },
    UI: { ...level.UI, 激活卷轴列表: [], 日志历史: [] },
  };
  return { save, playerDefaults };
}

export function readCustomMapSource(value) {
  const source = readServerOptionRecord(
    value,
    ['path', 'bytes', 'sha256', 'title'],
    'CUSTOM_MAP_INVALID_SOURCE',
  );
  check(
    Object.keys(source).length === 4 &&
      typeof source.path === 'string' &&
      isAbsolute(source.path) &&
      source.path.length <= 4096 &&
      !source.path.includes('\0') &&
      counter(source.bytes) &&
      source.bytes > 0 &&
      source.bytes <= CUSTOM_MAP_LIMITS.maxBytes &&
      typeof source.sha256 === 'string' &&
      /^[0-9a-f]{64}$/.test(source.sha256) &&
      typeof source.title === 'string' &&
      source.title.trim() &&
      source.title.length <= 128 &&
      !/[\x00-\x1f\x7f]/.test(source.title),
    'CUSTOM_MAP_INVALID_SOURCE',
  );
  return Object.freeze(source);
}

async function readMapFile(file) {
  const before = await lstat(file);
  check(before.isFile() && !before.isSymbolicLink(), 'CUSTOM_MAP_NOT_REGULAR_FILE');
  check(before.size > 0 && before.size <= CUSTOM_MAP_LIMITS.maxBytes, 'CUSTOM_MAP_SIZE_LIMIT');
  const handle = await open(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    check(sameFile(before, await handle.stat()), 'CUSTOM_MAP_FILE_CHANGED');
    // A concurrently growing file cannot cause an unbounded readFile allocation.
    const buffer = Buffer.alloc(before.size + 1);
    let length = 0;
    while (length < buffer.length) {
      const result = await handle.read(buffer, length, buffer.length - length, null);
      if (!result.bytesRead) break;
      length += result.bytesRead;
    }
    check(
      length === before.size && sameFile(before, await handle.stat()) && sameFile(before, await lstat(file)),
      'CUSTOM_MAP_FILE_CHANGED',
    );
    const bytes = buffer.subarray(0, length);
    let serialized;
    try {
      serialized = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      throw fail('CUSTOM_MAP_INVALID_UTF8');
    }
    return { serialized, bytes: length, sha256: hash(bytes), level: readCustomMapText(serialized) };
  } finally {
    await handle.close();
  }
}

/** Operator-only disk selection; only a bounded descriptor, not the map tree, enters Worker bootstrap. */
export async function inspectCustomMapFile(path) {
  check(
    typeof path === 'string' && path.trim().length > 0 && path.length <= 4096 && !path.includes('\0'),
    'CUSTOM_MAP_INVALID_PATH',
  );
  const requested = resolve(path);
  check(!(await lstat(requested)).isSymbolicLink(), 'CUSTOM_MAP_NOT_REGULAR_FILE');
  const file = await realpath(requested),
    loaded = await readMapFile(file);
  prepareCustomMapSave(loaded.level);
  const title =
    String(loaded.level.关卡标题 || basename(file).replace(/\.json$/i, ''))
      .replace(/[\x00-\x1f\x7f]/g, '')
      .trim()
      .slice(0, 128) || '自制地图';
  return readCustomMapSource({ path: file, bytes: loaded.bytes, sha256: loaded.sha256, title });
}

export async function loadCustomMapSource(value) {
  const source = readCustomMapSource(value),
    loaded = await readMapFile(source.path);
  check(loaded.bytes === source.bytes && loaded.sha256 === source.sha256, 'CUSTOM_MAP_FILE_CHANGED');
  const floor = loaded.level.所有地牢层数据[loaded.level.当前层数];
  const summary = {
    version: 1,
    title: source.title,
    sourceKind: loaded.level.isPublished === true ? 'published' : 'editor',
    sha256: source.sha256,
    startFloor: loaded.level.当前层数,
    spawn: { ...floor.玩家初始位置 },
    floors: Object.keys(loaded.level.所有地牢层数据).length,
  };
  check(isCustomMapSummary(summary), 'CUSTOM_MAP_INVALID_SOURCE');
  return { ...loaded, summary };
}
