/** Optional v2 extension. No legacy message or implicit version upgrade enables this format. */
import { createPlayerAttributes } from '../../state/defaults.js';
import { isPublicPetList } from './pet-presence.js';
import { isPublicPlayerLight } from './player-light.js';
import { isArmorChargeData } from '../player/armor-charge-data.js';
import { isEndingView } from './ending-state.js';
import { isRecipeKnowledge } from '../crafting/recipe-knowledge.js';
import { isGameSetup } from './game-setup.js';
import { isCustomMapSummary } from './custom-map.js';
import { isPlayerExploration } from './player-exploration.js';
import { isNetworkChallengeStateList } from './challenge-state.js';
import { isPickupFeedback } from './pickup-receipts.js';
import { isAudioFeedback } from './audio-receipts.js';
import { createHostWireValidationScope, readHostWireCertificate, WIRE_TREE_LIMITS } from './host-state-data.js';
import { isTeleportPointList, isTeleportState } from './teleport-state.js';
import { isTimedMonsterReferenceList } from '../persistence/timed-monsters.js';

export const STATE_BUNDLE_CAPABILITY = 'state-bundle-v1';
export const STATE_EVENTS = new Set(['stateSnapshot', 'stateUpdate']);

const object = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const counter = (v) => Number.isSafeInteger(v) && v >= 0;
const positive = (v) => counter(v) && v > 0;
const checkedFloors = new WeakSet(), checkedWorlds = new WeakMap();
const point = (v) => object(v) && counter(v.x) && counter(v.y);
const id = (v) => typeof v === 'string' && v.startsWith('Symbol(') && v.endsWith(')') && v.length <= 256;
const list = (v, check) => Array.isArray(v) && v.every(check);
const unique = (v) => new Set(v).size === v.length;
const ids = (v) => list(v, id) && unique(v);
const maybeId = (v) => v === null || id(v);
const scalar = (v) => v === null || ['boolean', 'number', 'string'].includes(typeof v);
const item = (v) => object(v) && typeof v.类名 === 'string' && id(v.唯一标识符串) && object(v.配置);
const fusion = (v) => {
  if (
    !object(v) ||
    !list(v.items, maybeId) ||
    v.items.length !== 4 ||
    !list(v.gold, counter) ||
    v.gold.length !== 4
  )
    return false;
  if (v.sessionId === undefined && v.revision === undefined && v.preview === undefined) return true;
  if (
    typeof v.sessionId !== 'string' ||
    !v.sessionId.startsWith('fusion:') ||
    v.sessionId.length > 256 ||
    !counter(v.revision)
  )
    return false;
  return (
    v.preview === null ||
    (object(v.preview) &&
      id(v.preview.id) &&
      typeof v.preview.recipe === 'string' &&
      v.preview.recipe.length > 0 &&
      v.preview.recipe.length <= 256 &&
      typeof v.preview.note === 'string' &&
      v.preview.note.length <= 1024 &&
      Object.keys(v.preview).every((key) => ['id', 'recipe', 'note'].includes(key)))
  );
};
const status = (v) =>
  object(v) &&
  typeof v.类型 === 'string' &&
  typeof v.颜色 === 'string' &&
  typeof v.图标 === 'string' &&
  positive(v.持续时间) &&
  counter(v.剩余回合) &&
  typeof v.强度 === 'number' &&
  v.强度 > 0 &&
  (v.来源标识符串 == null || id(v.来源标识符串)) &&
  isArmorChargeData(v);
const attributeDefaults = createPlayerAttributes();
const attributes = (v) =>
  object(v) &&
  Object.entries(v).every(([key, value]) => {
    // Native shrine reflection stacks as an integer permanent field; its boolean defaults
    // and fixed one-point damage semantics stay unchanged. No other boolean field is widened.
    if (key === '怪物反伤') return typeof value === 'boolean' || counter(value);
    if (!Object.hasOwn(attributeDefaults, key)) return scalar(value) || Array.isArray(value);
    const original = attributeDefaults[key];
    return Array.isArray(original) ? Array.isArray(value) : typeof value === typeof original;
  });

export const isNetworkStatusRecord = status;

export const SELF_STATE_FIELDS = Object.freeze({
  position: point,
  spawnPosition: point,
  attributes,
  initialAttributes: attributes,
  permanentBuffs: (v) => object(v) && Array.isArray(v.已获得效果),
  items: (v) => list(v, item) && unique(v.map((entry) => entry.唯一标识符串)),
  inventory: ids,
  equipment: (v) => list(v, (e) => object(e) && counter(e.slot) && id(e.id)) && unique(v.map((e) => e.slot)),
  statuses: (v) => list(v, status) && unique(v.map((s) => s.类型)),
  pets: ids,
  petStatuses: (v) =>
    list(v, (s) => status(s) && s.armorCharges === undefined && id(s.pet)) && unique(v.map((s) => s.pet)),
  scrolls: ids,
  summons: (v) => list(v, counter) && unique(v),
  fusion,
  profession: (v) => v === null || typeof v === 'string',
  inventoryCapacity: counter,
  equipmentCapacity: counter,
  equipmentPage: counter,
  equipmentPageSize: positive,
  equipmentPageLimit: positive,
  statistics: (v) =>
    object(v) &&
    counter(v.totalTurns) &&
    counter(v.deathCount) &&
    (v.trackingMonsterCount === undefined || counter(v.trackingMonsterCount)) &&
    (v.kills === undefined || counter(v.kills)) &&
    Number.isFinite(v.totalDamageTaken) &&
    v.totalDamageTaken >= 0,
  lastDeath: (v) => v === null || object(v),
  checkpoint: (v) => typeof v === 'boolean',
  downed: (v) => typeof v === 'boolean',
  ending: (v) => v === null || isEndingView(v),
  exploration: isPlayerExploration,
  pickups: isPickupFeedback,
  audio: isAudioFeedback,
  teleports: isTeleportPointList,
  teleport: isTeleportState,
});

const players = (v) =>
  list(
    v,
    (p) =>
      object(p) &&
      typeof p.id === 'string' &&
      point(p) &&
      (p.pets === undefined || isPublicPetList(p.pets)) &&
      (p.light === undefined || isPublicPlayerLight(p.light)),
  ) &&
  unique(v.map((p) => p.id)) &&
  unique(v.flatMap((p) => (p.pets ?? []).map((pet) => pet.id)));
const monsters = (v, allowReuse = false) =>
  list(
    v,
    (m, index) => m === null
      ? allowReuse
      : object(m) &&
        m.怪物索引 === index &&
        typeof m.类名 === 'string' &&
        object(m.配置) &&
        (m.状态效果 == null || (status(m.状态效果) && m.状态效果.armorCharges === undefined)),
  );

const settings = (value) =>
  object(value) &&
  Object.keys(value).every((key) =>
    [
      '自定义全局设置',
      '自定义游戏设置',
      '是否是自定义关卡',
      '当前游戏种子',
      '游戏开始时间',
      'recipeKnowledge',
      'gameSetup',
      'customMap',
    ].includes(key),
  ) &&
  object(value.自定义全局设置) &&
  object(value.自定义游戏设置) &&
  typeof value.是否是自定义关卡 === 'boolean' &&
  (value.customMap === undefined ||
    (isCustomMapSummary(value.customMap) && value.是否是自定义关卡 && value.gameSetup === undefined)) &&
  (value.当前游戏种子 === undefined || typeof value.当前游戏种子 === 'string') &&
  (value.游戏开始时间 === undefined || counter(value.游戏开始时间)) &&
  (value.recipeKnowledge === undefined || isRecipeKnowledge(value.recipeKnowledge)) &&
  (value.gameSetup === undefined ||
    (isGameSetup(value.gameSetup) &&
      value.gameSetup.seed === value.当前游戏种子 &&
      Object.keys(value.gameSetup.settings).every(
        (key) => value.gameSetup.settings[key] === value.自定义游戏设置[key],
      )));

// A decoded JSON tree has no accessors, aliases, symbols or cycles. Check the same
// depth/node/string limits without building a descriptor tree and tuple stack per packet.
function checkDecodedJson(root) {
  let nodes = 0;
  let bytes = 0;
  function visit(value, depth) {
    if (++nodes > WIRE_TREE_LIMITS.maxNodes || depth > WIRE_TREE_LIMITS.maxDepth) return false;
    if (value === null || typeof value === 'boolean') return true;
    if (typeof value === 'number') return Number.isFinite(value);
    if (typeof value === 'string') return (bytes += value.length * 2) <= WIRE_TREE_LIMITS.maxBytes;
    if (typeof value !== 'object') return false;
    if (Array.isArray(value)) {
      if (value.length > WIRE_TREE_LIMITS.maxNodes - nodes) return false;
      // Account for decimal index keys just like the general in-memory codec.
      let digits = 1, next = 10;
      for (let i = 0; i < value.length; i++) {
        if (i === next) {
          digits++;
          next *= 10;
        }
        bytes += digits * 2;
        if (bytes > WIRE_TREE_LIMITS.maxBytes || !visit(value[i], depth + 1)) return false;
      }
      return true;
    }
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) return false;
    for (const key of Object.keys(value)) {
      if (key === '__proto__' || key === 'prototype' || key === 'constructor') return false;
      bytes += key.length * 2;
      if (bytes > WIRE_TREE_LIMITS.maxBytes || !visit(value[key], depth + 1)) return false;
    }
    return true;
  }
  return visit(root, 0);
}

/** Bounds apply before decoding, including full snapshots (which bypass the reorder cache). */
function checkPlainData(root) {
  const stack = [[root, 0]];
  const seen = new Set();
  const scope = createHostWireValidationScope();
  while (stack.length) {
    const [value, depth] = stack.pop();
    const visited = scope.visit(value, depth);
    if (!visited) return false;
    // Only an exact codec certificate skips descriptor walking, not field schemas.
    if (visited === 'certified') continue;
    if (value === null || typeof value === 'boolean') continue;
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) return false;
      continue;
    }
    if (typeof value === 'string') {
      if (!scope.charge(value.length * 2)) return false;
      continue;
    }
    if (typeof value !== 'object' || seen.has(value)) return false;
    const prototype = Object.getPrototypeOf(value);
    if (!Array.isArray(value) && prototype !== Object.prototype && prototype !== null) return false;
    seen.add(value);
    const descriptors = Object.getOwnPropertyDescriptors(value);
    const keys = Reflect.ownKeys(descriptors);
    if (keys.some((key) => typeof key !== 'string')) return false;
    for (const key of keys) {
      const descriptor = descriptors[key];
      if (Array.isArray(value) && key === 'length') continue;
      if (!Object.hasOwn(descriptor, 'value') || ['__proto__', 'prototype', 'constructor'].includes(key))
        return false;
      if (!scope.charge(key.length * 2)) return false;
      stack.push([descriptor.value, depth + 1]);
    }
  }
  return true;
}

function selfState(value, full) {
  if (!object(value) || Object.keys(value).some((key) => !Object.hasOwn(SELF_STATE_FIELDS, key)))
    return false;
  return Object.entries(SELF_STATE_FIELDS).every(([key, check]) =>
    Object.hasOwn(value, key)
      ? check(value[key])
      : !full ||
        key === 'ending' ||
        key === 'exploration' ||
        key === 'pickups' ||
        key === 'audio' ||
        key === 'teleports' ||
        key === 'teleport',
  );
}

function floor(value) {
  if (object(value) && checkedFloors.has(value)) return true;
  if (!object(value) || !Number.isSafeInteger(value.层数) || !object(value.地图数据)) return false;
  const data = value.地图数据;
  const grid = data.序列化地牢格子;
  const valid = (
    Array.isArray(grid) &&
    grid.length > 0 &&
    grid.length <= 512 &&
    grid.every(
      (row) =>
        Array.isArray(row) &&
        row.length === grid.length &&
        row.every((cell) => cell === null || object(cell)),
    ) &&
    list(data.序列化地上物品, item) &&
    list(data.序列化物品列表, item) &&
    monsters(data.序列化怪物列表) &&
    isTimedMonsterReferenceList(data.计时怪物引用, data.序列化怪物列表, data.序列化物品列表.length) &&
    list(data.序列化门实例, (door) => object(door) && id(door.唯一标识符串) && point(door.所在位置)) &&
    unique(data.序列化门实例.map((door) => door.唯一标识符串)) &&
    Array.isArray(data.房间列表) &&
    Array.isArray(data.房间地图) &&
    data.房间地图.length === grid.length &&
    data.房间地图.every((row) => Array.isArray(row) && row.length === grid.length) &&
    list(data.所有传送门, (record) => object(record) && id(record.唯一标识符串)) &&
    object(value.开关) &&
    ['红', '蓝'].includes(value.开关.redBlue) &&
    ['绿', '紫'].includes(value.开关.greenPurple)
  );
  if (valid && readHostWireCertificate(value)) checkedFloors.add(value);
  return valid;
}

function world(value, allowMonsterReuse) {
  const needsPrevious = checkedWorlds.get(value);
  if (needsPrevious !== undefined) return !needsPrevious || allowMonsterReuse;
  const valid = (
    object(value) &&
    list(
      value.脏单元格,
      (v) => point(v) && object(v.单元格) && (v.物品 == null || item(v.物品)) && v.怪物 == null,
    ) &&
    unique(value.脏单元格.map((cell) => `${cell.x},${cell.y}`)) &&
    monsters(value.活跃怪物, allowMonsterReuse) &&
    list(value.计时器物品, item) &&
    unique(value.计时器物品.map((record) => record.唯一标识符串)) &&
    isTimedMonsterReferenceList(value.计时怪物引用, value.活跃怪物, value.计时器物品.length) &&
    (value.挑战状态列表 === undefined || isNetworkChallengeStateList(value.挑战状态列表)) &&
    !Object.hasOwn(value, '活跃宠物') &&
    !Object.hasOwn(value, '在线玩家') &&
    (value.开关 === undefined ||
      (object(value.开关) &&
        ['红', '蓝'].includes(value.开关.redBlue) &&
        ['绿', '紫'].includes(value.开关.greenPurple))) &&
    (value.怪物移动事件 === undefined ||
      list(value.怪物移动事件, (entry) => object(entry) && point(entry.起点) && point(entry.终点))) &&
    (value.宠物移动事件 === undefined ||
      list(
        value.宠物移动事件,
        (entry) => object(entry) && counter(entry.索引) && point(entry.起点) && point(entry.终点),
      )) &&
    (value.格子特效事件 === undefined ||
      (Array.isArray(value.格子特效事件) &&
        value.格子特效事件.length <= 64 &&
        list(
          value.格子特效事件,
          (entry) =>
            object(entry) &&
            Array.isArray(entry.路径) &&
            entry.路径.length <= 4096 &&
            list(entry.路径, (node) => point(node) && node.x < 512 && node.y < 512) &&
            (entry.颜色 === undefined || (typeof entry.颜色 === 'string' && entry.颜色.length <= 64)) &&
            (entry.间隔 === undefined ||
              (Number.isFinite(entry.间隔) && entry.间隔 >= 0 && entry.间隔 <= 1000)),
        ))) &&
    (value.爆炸特效事件 === undefined ||
      (Array.isArray(value.爆炸特效事件) &&
        value.爆炸特效事件.length <= 64 &&
        list(
          value.爆炸特效事件,
          (entry) =>
            object(entry) &&
            Array.isArray(entry.爆炸点列表) &&
            entry.爆炸点列表.length <= 4096 &&
            Number.isFinite(entry.范围) &&
            entry.范围 > 0 &&
            entry.范围 <= 512 &&
            list(
              entry.爆炸点列表,
              (node) =>
                point(node) &&
                node.x < 512 &&
                node.y < 512 &&
                Number.isFinite(node.距离) &&
                node.距离 >= 0 &&
                node.距离 <= 512,
            ),
        )))
  );
  if (valid && readHostWireCertificate(value)) checkedWorlds.set(value, value.活跃怪物.includes(null));
  return valid;
}

export function validateStateMessage(event, data, { allowMonsterReuse = false, decodedJson = false } = {}) {
  if (!STATE_EVENTS.has(event)) return null;
  const full = event === 'stateSnapshot';
  if (
    !(decodedJson ? checkDecodedJson(data) : checkPlainData(data)) ||
    !object(data) ||
    data.protocol !== 2 ||
    !counter(data.rev) ||
    (data.ackSeq !== undefined && !counter(data.ackSeq)) ||
    (data.continuationOf !== undefined &&
      (!full || !counter(data.continuationOf) || data.continuationOf + 1 !== data.rev))
  )
    return `malformed ${event} envelope`;
  if (full) {
    if (
      !counter(data.ackSeq) ||
      typeof data.玩家ID !== 'string' ||
      !floor(data.floor) ||
      !selfState(data.self, true) ||
      (data.self.exploration !== undefined &&
        (data.self.exploration.actorId !== data.玩家ID || data.self.exploration.floor !== data.floor.层数)) ||
      (data.self.pickups !== undefined &&
        (data.self.pickups.actorId !== data.玩家ID || data.self.pickups.floor !== data.floor.层数)) ||
      (data.self.audio !== undefined &&
        (data.self.audio.owner !== data.玩家ID || data.self.audio.floor !== data.floor.层数)) ||
      (data.self.teleport != null &&
        (data.self.teleport.actorId !== data.玩家ID || data.self.teleport.floor !== data.floor.层数)) ||
      !players(data.players) ||
      !settings(data.settings)
    )
      return `malformed ${event} snapshot`;
  } else if (
    (!data.self && !data.world && !data.players) ||
    (data.self !== undefined && !selfState(data.self, false)) ||
    (data.self?.position !== undefined && !counter(data.ackSeq)) ||
    (data.world !== undefined && !world(data.world, allowMonsterReuse)) ||
    (data.players !== undefined && !players(data.players)) ||
    ['floor', 'settings', '玩家ID'].some((key) => Object.hasOwn(data, key))
  )
    return `malformed ${event} update`;
  return null;
}
