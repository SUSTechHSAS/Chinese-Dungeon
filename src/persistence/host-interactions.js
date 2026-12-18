import { cloneHostData } from '../features/network/host-state-data.js';
import { readHostEnding } from './host-ending.js';
import { readPetManagementCheckpoint } from './pet-management.js';
import { validateHostFusionGraph } from './host-fusion.js';
import { readHostSurvival } from './host-survival.js';
import { readSpecialFloorObjectiveState } from '../features/world/special-floor-objective-state.js';
import { readBossExitStateAgainstSave } from '../features/world/boss-exit-state.js';
import { isTradeView, TRADE_CLOSE_REASONS } from '../features/network/trade-state.js';
import { createWizardLibraryRooms } from '../features/world/wizard-library-layout.js';
import {
  createFinalBossSupplyRooms,
  createFinalBossGuardRoom,
  createFinalBossThroneRoom,
} from '../features/world/final-boss-layout.js';

// Only inert, bounded data is accepted here. Native constructors and authority imports
// run later, in a disposable candidate, after the complete reference graph validates.
const object = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const shape = (v, keys) =>
  object(v) && Object.keys(v).length === keys.length && keys.every((key) => Object.hasOwn(v, key));
const counter = (v) => Number.isSafeInteger(v) && v >= 0;
const text = (v, max = 256) => typeof v === 'string' && v.length > 0 && v.length <= max;
const itemId = (v) => text(v) && v.startsWith('Symbol(') && v.endsWith(')');
const unique = (v) => new Set(v).size === v.length;
const array = (v, max, test = () => true) =>
  Array.isArray(v) && v.length <= max && v.every((entry) => test(entry));
const same = (a, b) =>
  Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, index) => v === b[index]);
const check = (value, message) => {
  if (!value)
    throw Object.assign(new TypeError('Host checkpoint: interactions ' + message), {
      code: 'CHECKPOINT_INTERACTIONS_DATA',
    });
};
const point = (v, size) => shape(v, ['x', 'y']) && counter(v.x) && counter(v.y) && v.x < size && v.y < size;
const treeLimits = Object.freeze({ maxNodes: 4000000, maxDepth: 64, maxBytes: 64 * 1024 * 1024 });
const npcLimits = Object.freeze({ maxNodes: 20000, maxDepth: 24, maxBytes: 1024 * 1024 });
const feeLimits = Object.freeze({ maxNodes: 4096, maxDepth: 16, maxBytes: 65536 });
const stableUpgradeStatuses = new Set([
  'pending',
  'settled',
  'refused',
  'partial-failure',
  'retired',
  'expired',
  'host',
  'cancelled',
  'floor',
  'talents-changed',
  'presentation',
]);
const feeFlags = ['名称', '类型', '强化', '能否拾起', '是否正常物品', '是否隐藏', '阻碍怪物'];
const dialogueFlags = ['名称', '类型', '能否拾起', '是否正常物品', '是否隐藏', '强化', '阻碍怪物'];
const petTypes = new Set(['宠物', '马', '熊猫', '火蜥蜴', '水母', '小书魔']);
const primitive = (v) =>
  v === null || ['string', 'boolean'].includes(typeof v) || (typeof v === 'number' && Number.isFinite(v));
const interactionKeys = Object.freeze([
  'version',
  'feeNpc',
  'dialogue',
  'upgrade',
  'teamFloor',
  'trade',
  'sourceData',
]);
const libraryLayout = createWizardLibraryRooms();
const finalLayout = [
  ...createFinalBossSupplyRooms(),
  createFinalBossGuardRoom(),
  createFinalBossThroneRoom(),
];
const crystalFamilies = new Map([
  ['火焰', ['火焰之径', '火焰宝库']],
  ['冰霜', ['冰霜书库', '冰霜宝库']],
  ['奥术', ['奥术回廊', '奥术宝库']],
  ['剧毒', ['剧毒档案室', '剧毒宝库']],
]);
const roomMatches = (actual, expected) =>
  object(actual) &&
  ['id', 'x', 'y', 'w', 'h'].every((key) => actual[key] === expected[key]) &&
  (expected.名称 === undefined || actual.名称 === expected.名称);
const namedLayout = (floor, expected) =>
  Array.isArray(floor?.房间列表) &&
  expected.every((room) => {
    const matches = floor.房间列表.filter((actual) => actual?.id === room.id);
    return matches.length === 1 && roomMatches(matches[0], room);
  });
const insideRoom = (source, room) =>
  source.x >= room.x && source.x < room.x + room.w && source.y >= room.y && source.y < room.y + room.h;

function requireSpecialHistory(saved, declared = new Set()) {
  const floors = saved.game.所有地牢层数据;
  for (const [floor, layout] of [
    [10, libraryLayout],
    [15, finalLayout],
  ])
    if (namedLayout(floors[floor], layout) && !declared.has(floor))
      throw Object.assign(
        new TypeError(`Host checkpoint: floor ${floor} has no proven native special-source history`),
        {
          code: 'CHECKPOINT_SPECIAL_FLOORS_HISTORY_UNPROVEN',
        },
      );
}

/** Thin receipts never manufacture an item/monster. Living sources must match the complete save graph. */
function readSpecialFloors(data, saved, { items, owners, worldItems, recordKey }) {
  check(
    data?.version === 1
      ? shape(data, ['version', 'floors'])
      : data?.version === 2 && shape(data, ['version', 'floors', 'bossExits']),
    'invalid special floor table',
  );
  let objectiveState;
  try {
    objectiveState = readSpecialFloorObjectiveState({ version: data.version, floors: data.floors });
    if (data.version === 2) readBossExitStateAgainstSave(data.bossExits, saved);
  } catch {
    check(false, 'invalid special objective or boss exit receipt graph');
  }
  const floors = saved.game.所有地牢层数据,
    declared = new Set(),
    claims = new Map(),
    recordCounts = new Map(),
    cells = new Map(),
    ground = new Map(),
    timers = new Map(),
    doors = new Set();
  const claim = (id, floor, dead, record = null) => {
    check(itemId(id) && !claims.has(id), 'duplicate special source identity');
    claims.set(id, { floor, dead, record });
  };
  const sourceItem = (id, floor, className, source = null) => {
    const record = items.get(id);
    check(
      record && record.类名 === className && worldItems.has(id) && !owners.has(id),
      'special item is not an unowned world source',
    );
    check(
      recordKey(record) === recordKey(worldItems.get(id)) &&
        point({ x: record.配置.x, y: record.配置.y }, floors[floor].序列化地牢格子.length) &&
        (!source || (record.配置.x === source.x && record.配置.y === source.y)),
      'special item changed its native position or record',
    );
    claim(id, floor, false, record);
    return record;
  };
  for (const entry of objectiveState.floors) {
    check(
      shape(
        entry,
        entry.floor === 10
          ? ['floor', 'crystals', 'guards', 'portalId', 'portalCreated', 'exitState']
          : ['floor', 'crystals', 'guards', 'portalId', 'portalCreated'],
      ) &&
        [10, 15].includes(entry.floor) &&
        !declared.has(entry.floor) &&
        floors[entry.floor] &&
        array(entry.crystals, 4) &&
        array(entry.guards, 1) &&
        typeof entry.portalCreated === 'boolean' &&
        (entry.portalId === null || itemId(entry.portalId)) &&
        entry.portalCreated === (entry.portalId !== null),
      'invalid special floor descriptor',
    );
    declared.add(entry.floor);
    const value = floors[entry.floor],
      size = value.序列化地牢格子.length;
    check(
      namedLayout(value, entry.floor === 10 ? libraryLayout : finalLayout),
      'special floor lost its original room layout',
    );
    if (entry.floor === 10) {
      check(
        entry.crystals.length === 4 && entry.guards.length === 0,
        'library must retain all four crystal sources',
      );
      const families = new Set(),
        live = new Set();
      for (const source of entry.crystals) {
        check(
          shape(source, ['id', 'x', 'y', 'crystalId', 'destroyed']) &&
            crystalFamilies.has(source.crystalId) &&
            !families.has(source.crystalId) &&
            typeof source.destroyed === 'boolean' &&
            point({ x: source.x, y: source.y }, size),
          'invalid crystal source or destruction receipt',
        );
        families.add(source.crystalId);
        const names = crystalFamilies.get(source.crystalId),
          treasure = libraryLayout.find((room) => room.名称 === names[1]);
        check(insideRoom(source, treasure), 'crystal receipt left its original treasury');
        if (source.destroyed) {
          check(
            !items.has(source.id) && !owners.has(source.id) && !worldItems.has(source.id),
            'destroyed crystal was reconstructed as an entity',
          );
          claim(source.id, entry.floor, true);
        } else {
          const record = sourceItem(source.id, entry.floor, '魔法水晶', source),
            configuration = record.配置;
          check(
            object(configuration.数据) &&
              configuration.数据.水晶ID === source.crystalId &&
              configuration.数据.已摧毁 === false &&
              same(configuration.数据.管辖房间, names) &&
              configuration.类型 === '地形' &&
              configuration.能否拾起 === false &&
              configuration.是否正常物品 === false &&
              configuration.阻碍怪物 === true,
            'live crystal differs from its native protection source',
          );
          live.add(source.id);
        }
      }
      check(
        (entry.exitState === 'locked') === !entry.crystals.every((source) => source.destroyed) &&
          (entry.exitState === 'placed') === entry.portalCreated,
        'library portal and four destruction receipts disagree',
      );
      check(
        value.序列化地上物品.filter((record) => record.类名 === '魔法水晶').length === live.size &&
          value.序列化地上物品
            .filter((record) => record.类名 === '魔法水晶')
            .every((record) => live.has(record.唯一标识符串)),
        'library has an undeclared crystal source',
      );
      if (entry.portalCreated) {
        const record = sourceItem(entry.portalId, entry.floor, '折跃门'),
          configuration = record.配置,
          center = libraryLayout.find((room) => room.名称 === '中央大厅'),
          target = libraryLayout.find((room) => room.名称 === '最终秘室');
        check(
          insideRoom(configuration, center) &&
            object(configuration.数据) &&
            configuration.数据.目标房间ID === target.id &&
            roomMatches(configuration.数据.目标房间, target) &&
            configuration.类型 === '地形' &&
            configuration.能否拾起 === false &&
            configuration.是否正常物品 === false,
          'library portal does not retain its native target room',
        );
      }
    } else {
      check(
        entry.crystals.length === 0 && entry.guards.length === 1 && !entry.portalCreated,
        'invalid final guard source table',
      );
      const source = entry.guards[0];
      check(
        shape(source, [
          'id',
          'index',
          'x',
          'y',
          'dead',
          'portalId',
          'portalCreated',
          'skillRemaining',
          'exitState',
        ]) &&
          source.id === 'final-guard' &&
          point({ x: source.x, y: source.y }, size) &&
          typeof source.dead === 'boolean' &&
          typeof source.portalCreated === 'boolean' &&
          (source.portalId === null || itemId(source.portalId)) &&
          source.portalCreated === (source.portalId !== null) &&
          (!source.portalCreated || source.dead) &&
          shape(source.skillRemaining, ['slash', 'summon']) &&
          counter(source.skillRemaining.slash) &&
          source.skillRemaining.slash <= 5 &&
          counter(source.skillRemaining.summon) &&
          source.skillRemaining.summon <= 8,
        'invalid final guard identity, skill state or death receipt',
      );
      const originals = value.序列化怪物列表.filter(
        (record) => record.类名 === '皇家守卫' && record.配置.基础生命值 === 200,
      );
      if (source.dead)
        check(
          source.index === null && originals.length === 0,
          'dead final guard was reconstructed as a monster',
        );
      else {
        const record = counter(source.index) && value.序列化怪物列表[source.index];
        check(
          record &&
            originals.length === 1 &&
            originals[0] === record &&
            record.怪物索引 === source.index &&
            record.类名 === '皇家守卫' &&
            record.配置.基础生命值 === 200 &&
            record.配置.强化 === true &&
            record.配置.残血逃跑 === false &&
            Number.isFinite(record.配置.当前生命值) &&
            record.配置.当前生命值 > 0 &&
            record.配置.x === source.x &&
            record.配置.y === source.y &&
            value.序列化地牢格子[source.y][source.x].关联怪物索引 === source.index,
          'live final guard lost its exact native monster source',
        );
        let memberships = 0;
        for (const row of value.序列化地牢格子)
          for (const cell of row) if (cell.关联怪物索引 === source.index) memberships++;
        check(memberships === 1, 'final guard has another cell alias');
      }
      if (source.portalCreated) {
        const record = sourceItem(source.portalId, entry.floor, '传送门'),
          configuration = record.配置;
        check(
          object(configuration.数据) &&
            configuration.数据.是否随机 === false &&
            configuration.数据.目标X === 85 &&
            configuration.数据.目标Y === 47 &&
            configuration.类型 === '地形' &&
            configuration.是否正常物品 === false,
          'final guard portal changed its original destination',
        );
      }
    }
  }
  requireSpecialHistory(saved, declared);
  check(
    saved.game.所有传送门 === undefined || array(saved.game.所有传送门, 262144, object),
    'invalid shared portal index',
  );
  if (!claims.size) return;
  // Count complete records in the entire JSON save, not only the de-duplicated item Map.
  // An embedded merchant stock, retained source or private copy cannot hide behind the same ID.
  const stack = [[saved, 0]];
  let nodes = 0;
  while (stack.length) {
    const [value, depth] = stack.pop();
    check(
      ++nodes <= treeLimits.maxNodes && depth <= treeLimits.maxDepth,
      'special source graph exceeded its data bounds',
    );
    if (!object(value) && !Array.isArray(value)) continue;
    if (typeof value.类名 === 'string' && object(value.配置) && claims.has(value.唯一标识符串))
      recordCounts.set(value.唯一标识符串, (recordCounts.get(value.唯一标识符串) ?? 0) + 1);
    for (const child of Object.values(value))
      if (child !== null && typeof child === 'object') stack.push([child, depth + 1]);
  }
  for (const [number, value] of Object.entries(floors)) {
    for (let y = 0; y < value.序列化地牢格子.length; y++)
      for (let x = 0; x < value.序列化地牢格子[y].length; x++) {
        const id = value.序列化地牢格子[y][x].关联物品标识;
        if (Number(number) === 10 && declared.has(10) && items.get(id)?.类名 === '魔法水晶')
          check(
            claims.has(id) && !claims.get(id).dead && claims.get(id).floor === 10,
            'library cell has an undeclared crystal source',
          );
        if (claims.has(id)) {
          const entries = cells.get(id) ?? [];
          entries.push({ floor: Number(number), x, y });
          cells.set(id, entries);
        }
      }
    for (const record of value.序列化地上物品)
      if (claims.has(record.唯一标识符串))
        ground.set(record.唯一标识符串, (ground.get(record.唯一标识符串) ?? 0) + 1);
    for (const record of value.序列化物品列表)
      if (claims.has(record.唯一标识符串))
        timers.set(record.唯一标识符串, (timers.get(record.唯一标识符串) ?? 0) + 1);
    for (const record of value.序列化门实例)
      if (claims.has(record.唯一标识符串)) doors.add(record.唯一标识符串);
  }
  for (const [id, source] of claims) {
    const locations = cells.get(id) ?? [],
      expected = source.dead ? 0 : 1;
    check(
      (recordCounts.get(id) ?? 0) === expected &&
        (ground.get(id) ?? 0) === expected &&
        locations.length === expected &&
        (timers.get(id) ?? 0) === 0 &&
        !doors.has(id) &&
        !(saved.game.所有传送门 ?? []).some((record) => record?.唯一标识符串 === id),
      'special source has an additional private, embedded, timer, door or portal-index membership',
    );
    if (!source.dead)
      check(
        locations[0].floor === source.floor &&
          locations[0].x === source.record.配置.x &&
          locations[0].y === source.record.配置.y,
        'special source changed its floor cell',
      );
  }
}

/** The saved cursor is inert future intent, not restored consent or a respawn.
 * Check its complete physical cohort without importing application authorities.
 */
function readTeamRecoveryCheckpoint(data, saved, byId, bodyIds, floor, interactionVersion) {
  const legacy = interactionVersion === 2;
  check(
    shape(data, ['version', 'generation', 'nextSession', 'nextRevision', 'phase', 'receipts']) &&
      data.version === (legacy ? 1 : 2) &&
      counter(data.generation) &&
      data.generation > 0 &&
      counter(data.nextSession) &&
      data.nextSession > 0 &&
      data.nextSession < Number.MAX_SAFE_INTEGER &&
      counter(data.nextRevision) &&
      data.nextRevision > 0 &&
      data.nextRevision < Number.MAX_SAFE_INTEGER &&
      array(data.receipts, 64),
    'invalid team recovery allocator or receipt table',
  );
  const sessionOrdinals = new Map();
  const sessionId = (id, kind) => {
    const match = text(id) && /^(teamRecovery|teamRestart):([1-9]\d*):([1-9]\d*)$/.exec(id);
    const valid =
      match &&
      match[1] === kind &&
      (!legacy || kind === 'teamRecovery') &&
      match[2] === String(data.generation) &&
      counter(Number(match[3])) &&
      Number(match[3]) > 0 &&
      Number(match[3]) < data.nextSession;
    if (!valid) return false;
    const previous = sessionOrdinals.get(match[3]);
    if (previous && previous !== id) return false;
    sessionOrdinals.set(match[3], id);
    return true;
  };
  const revision = (value) => counter(value) && value > 0 && value < data.nextRevision;
  if (data.phase !== null) {
    const phase = data.phase,
      kind = legacy ? 'teamRecovery' : phase?.kind,
      keys = ['sessionId', 'proposalRevision', 'floor', 'actorIds', 'acceptedIds', 'canRespawn'];
    check(
      shape(phase, legacy ? keys : ['kind', ...keys]) &&
        sessionId(phase.sessionId, kind) &&
        revision(phase.proposalRevision) &&
        counter(phase.floor) &&
        phase.floor === floor &&
        array(phase.actorIds, 64, (id) => bodyIds.has(id)) &&
        phase.actorIds.length > 0 &&
        phase.actorIds.length === bodyIds.size &&
        unique(phase.actorIds) &&
        phase.actorIds.every((id) => {
          const actor = byId.get(id);
          return actor.downed || actor.state.attributes.当前生命值 <= 0;
        }) &&
        array(phase.acceptedIds, 64, (id) => phase.actorIds.includes(id)) &&
        unique(phase.acceptedIds) &&
        typeof phase.canRespawn === 'boolean' &&
        phase.canRespawn ===
          (saved.game.自定义游戏设置.极限模式 !== true &&
            !['地图编辑器', '胜利', '图鉴选择', '图鉴'].includes(saved.execution?.gameState) &&
            (kind !== 'teamRestart' ||
              (saved.execution?.customLevel !== true &&
                saved.game.教程.是否教程层 !== true &&
                saved.execution?.gameState !== '编辑器游玩'))) &&
        (phase.canRespawn || phase.acceptedIds.length === 0),
      'team recovery has a changed body, floor, policy or consent set',
    );
  }
  const receiptActors = new Set(),
    closedCursors = new Map();
  for (const receipt of data.receipts) {
    const kind = legacy ? 'teamRecovery' : receipt?.type,
      keys = ['actorId', 'sessionId', 'proposalRevision'],
      previous = closedCursors.get(receipt?.sessionId);
    check(
      shape(receipt, legacy ? keys : ['type', ...keys]) &&
        bodyIds.has(receipt.actorId) &&
        !receiptActors.has(receipt.actorId) &&
        sessionId(receipt.sessionId, kind) &&
        receipt.sessionId !== data.phase?.sessionId &&
        revision(receipt.proposalRevision) &&
        (!previous || (previous.type === kind && previous.proposalRevision === receipt.proposalRevision)),
      'invalid, departed or conflicting team recovery receipt',
    );
    receiptActors.add(receipt.actorId);
    closedCursors.set(receipt.sessionId, { type: kind, proposalRevision: receipt.proposalRevision });
  }
}

/** The only allowed private/ground alias is the exact carried NPC of a live cursor.
 * This preliminary lookup grants no authority; readHostInteractions verifies every
 * location, membership, flag, fingerprint and the complete source table afterwards.
 */
export function checkpointCarriedNpcAliases(saved) {
  const aliases = new Map();
  if (![3, 4, 5, 6, 7, 8].includes(saved.version)) return aliases;
  const records = saved.interactions?.dialogue?.records;
  check(Array.isArray(records) && records.length <= 128, 'missing dialogue records');
  for (const record of records) {
    if (record?.source?.kind !== 'carried') continue;
    check(
      itemId(record.npcId) && text(record.actorId) && !aliases.has(record.npcId),
      'ambiguous carried NPC',
    );
    aliases.set(record.npcId, record);
  }
  return aliases;
}

/** Ordered native Map entries and shared plain-data identities have their own table.
 * JSON objects alone reorder number-looking keys and cannot retain shared configs.
 * The decoder constructs DATA only; it neither creates items nor places anything.
 */
export function decodeCheckpointSourceData(saved) {
  const data = cloneHostData(saved, treeLimits);
  check(
    shape(data, ['version', 'npcs', 'maps', 'nodes']) &&
      data.version === 1 &&
      array(data.npcs, 256) &&
      array(data.maps, 256) &&
      array(data.nodes, 1000000),
    'invalid NPC source table',
  );
  const nodes = new Map(),
    maps = new Map(),
    built = new Map(),
    visiting = new Set(),
    used = new Set();
  for (const node of data.nodes) {
    check(
      shape(node, ['id', 'type', 'nullPrototype', 'frozen', 'entries']) &&
        /^d(?:0|[1-9]\d*)$/.test(node.id) &&
        !nodes.has(node.id) &&
        ['array', 'object'].includes(node.type) &&
        typeof node.nullPrototype === 'boolean' &&
        (node.type !== 'array' || !node.nullPrototype) &&
        typeof node.frozen === 'boolean' &&
        array(node.entries, 1000000),
      'invalid source data node',
    );
    const keys = [];
    for (const [index, entry] of node.entries.entries()) {
      check(
        Array.isArray(entry) &&
          entry.length === 2 &&
          typeof entry[0] === 'string' &&
          !['__proto__', 'constructor', 'prototype'].includes(entry[0]) &&
          (node.type !== 'array' || entry[0] === String(index)),
        'invalid source data field',
      );
      keys.push(entry[0]);
    }
    check(unique(keys), 'duplicate source data field');
    nodes.set(node.id, node);
  }
  const decode = (token, depth = 0) => {
    check(depth <= 24, 'source data nesting limit');
    if (shape(token, ['value'])) {
      check(primitive(token.value), 'invalid source scalar');
      return token.value;
    }
    check(shape(token, ['ref']) && nodes.has(token.ref), 'unresolved source data reference');
    used.add(token.ref);
    check(!visiting.has(token.ref), 'cyclic source configuration');
    if (built.has(token.ref)) return built.get(token.ref);
    const node = nodes.get(token.ref),
      value = node.type === 'array' ? [] : Object.create(node.nullPrototype ? null : Object.prototype);
    visiting.add(token.ref);
    for (const [key, field] of node.entries) value[key] = decode(field, depth + 1);
    visiting.delete(token.ref);
    if (node.frozen) Object.freeze(value);
    built.set(token.ref, value);
    return value;
  };
  for (const map of data.maps) {
    check(
      shape(map, ['id', 'entries']) &&
        /^m(?:0|[1-9]\d*)$/.test(map.id) &&
        !maps.has(map.id) &&
        array(map.entries, 512),
      'invalid ordered source Map',
    );
    const value = new Map();
    for (const entry of map.entries) {
      check(Array.isArray(entry) && entry.length === 2, 'invalid source Map entry');
      const key = decode(entry[0]),
        field = decode(entry[1]);
      check(!value.has(key), 'duplicate source Map key');
      value.set(key, field);
    }
    // This also rejects alias expansion bombs and nesting hidden behind ref IDs.
    cloneHostData([...value], npcLimits);
    maps.set(map.id, value);
  }
  const npcMaps = new Map(),
    usedMaps = new Set();
  for (const npc of data.npcs) {
    check(
      shape(npc, ['npcId', 'mapRef']) && itemId(npc.npcId) && !npcMaps.has(npc.npcId) && maps.has(npc.mapRef),
      'unresolved NPC Map owner',
    );
    npcMaps.set(npc.npcId, maps.get(npc.mapRef));
    usedMaps.add(npc.mapRef);
  }
  check(usedMaps.size === maps.size && used.size === nodes.size, 'unreferenced source data');
  return npcMaps;
}

const numbered = (value, prefix, sequence) => {
  if (!text(value) || !value.startsWith(prefix)) return false;
  const suffix = value.slice(prefix.length),
    number = Number(suffix);
  return /^[1-9]\d*$/.test(suffix) && counter(number) && number > 0 && number <= sequence;
};
const phaseSession = (value, phase) =>
  text(value) &&
  value.startsWith(phase + ':') &&
  /^(?:0|[1-9]\d{0,2})$/.test(value.slice(phase.length + 1)) &&
  Number(value.slice(phase.length + 1)) < 256;

/** Cross-check the whole inert interaction graph, including exact lock ownership.
 * No cursor, reward, transaction or lifecycle is started by this reader.
 */
export function readHostInteractions(saved, { actors, items, owners, worldItems, recordKey }) {
  if (![3, 4, 5, 6, 7, 8].includes(saved.version)) {
    check(saved.interactions === undefined, 'old checkpoints cannot carry v3 cursors');
    requireSpecialHistory(saved);
    return { locks: new Map(), carried: new Map() };
  }
  const data = saved.interactions;
  check(
    [1, 2, 3, 4, 5, 6, 7, 8].includes(data?.version) &&
      shape(
        data,
        data.version === 1
          ? interactionKeys
          : data.version === 8
            ? [
                ...interactionKeys,
                'recovery',
                'specialFloors',
                'ending',
                'petManagement',
                'fusion',
                'survival',
              ]
            : data.version === 7
              ? [...interactionKeys, 'recovery', 'specialFloors', 'ending', 'petManagement', 'fusion']
              : data.version === 6
                ? [...interactionKeys, 'recovery', 'specialFloors', 'ending', 'petManagement']
                : data.version === 5
                  ? [...interactionKeys, 'recovery', 'specialFloors', 'ending']
                  : data.version === 4
                    ? [...interactionKeys, 'recovery', 'specialFloors']
                    : [...interactionKeys, 'recovery'],
      ),
    'missing v3 state',
  );
  const byId = new Map(actors.map((a) => [a.id, a])),
    locks = new Map(),
    bodyIds = new Set(
      actors.filter((a) => saved.engine.role !== 'observer' || a.id !== saved.localId).map((a) => a.id),
    ),
    remoteIds = new Set(actors.filter((a) => a.id !== saved.localId).map((a) => a.id)),
    floors = saved.game.所有地牢层数据,
    floor = saved.game.当前层数,
    size = floors[floor].序列化地牢格子.length,
    npcMaps = decodeCheckpointSourceData(data.sourceData),
    npcIds = new Set(),
    carried = checkpointCarriedNpcAliases(saved);
  if ([4, 5, 6, 7, 8].includes(data.version))
    readSpecialFloors(data.specialFloors, saved, { items, owners, worldItems, recordKey });
  else requireSpecialHistory(saved);
  if ([2, 3, 4, 5, 6, 7, 8].includes(data.version))
    readTeamRecoveryCheckpoint(data.recovery, saved, byId, bodyIds, floor, data.version);
  const claim = (id, kind, localAllowed = false) => {
    const actor = byId.get(id);
    check(
      (localAllowed ? bodyIds : remoteIds).has(id) &&
        actor &&
        !actor.downed &&
        actor.state.attributes.当前生命值 > 0 &&
        !locks.has(id),
      'ambiguous or retired movement lock',
    );
    locks.set(id, kind);
  };
  const consumed = (values, step = null) => {
    check(
      array(
        values,
        64,
        (v) =>
          shape(v, ['stepRevision', 'status']) &&
          counter(v.stepRevision) &&
          v.stepRevision > 0 &&
          ['settled', 'partial-failure'].includes(v.status) &&
          (step === null || (v.stepRevision < step && v.status === 'settled')),
      ) && unique(values.map((v) => v.stepRevision)),
      'invalid consumed dialogue steps',
    );
  };
  const npcSource = (entry, kind) => {
    const actor = byId.get(entry.actorId),
      record = items.get(entry.npcId),
      source = entry.source,
      flags = kind === 'feeNpc' ? feeFlags : dialogueFlags;
    check(
      remoteIds.has(entry.actorId) &&
        record &&
        npcMaps.has(entry.npcId) &&
        point(entry.origin, size) &&
        actor.state.position.x === entry.origin.x &&
        actor.state.position.y === entry.origin.y &&
        entry.locked === true &&
        typeof entry.title === 'string' &&
        entry.title.length <= 1024 &&
        shape(source, ['kind', 'floor', 'x', 'y', 'ownerId', 'carried']) &&
        source.floor === floor &&
        point({ x: source.x, y: source.y }, size) &&
        typeof source.carried === 'boolean' &&
        record.配置.x === source.x &&
        record.配置.y === source.y &&
        Math.abs(entry.origin.x - source.x) + Math.abs(entry.origin.y - source.y) <= 1 &&
        array(entry.flags, flags.length) &&
        entry.flags.length === flags.length,
      'NPC cursor disagrees with its body or source',
    );
    for (const [index, flag] of entry.flags.entries()) {
      check(
        shape(flag, ['key', 'defined', 'value']) &&
          flag.key === flags[index] &&
          typeof flag.defined === 'boolean' &&
          primitive(flag.value) &&
          (flag.defined
            ? Object.hasOwn(record.配置, flag.key) &&
              recordKey(record.配置[flag.key]) === recordKey(flag.value)
            : flag.value === null && !Object.hasOwn(record.配置, flag.key)),
        'NPC flag differs from its native record',
      );
    }
    check(
      (kind === 'feeNpc' ? record.配置.名称 : record.配置.名称 || '神秘人') === entry.title &&
        (source.carried
          ? (source.ownerId === null || source.ownerId === entry.actorId) &&
            actor.inventory.includes(entry.npcId) &&
            owners.get(entry.npcId) === entry.actorId
          : (source.ownerId === null || source.ownerId === entry.actorId) &&
            (source.kind === 'tombstone'
              ? (owners.get(entry.npcId) ?? null) === source.ownerId
              : !owners.has(entry.npcId))),
      'invalid NPC execution owner',
    );
    const cell = floors[floor].序列化地牢格子[source.y][source.x],
      map = npcMaps.get(entry.npcId),
      entries = cloneHostData([...map], kind === 'feeNpc' ? feeLimits : npcLimits);
    check(
      typeof entry.dataKey === 'string' &&
        entry.dataKey === JSON.stringify(entries) &&
        recordKey(Object.fromEntries(entries)) === recordKey(record.配置.数据),
      'NPC Map fingerprint differs from its original ordered data',
    );
    if (kind === 'feeNpc') {
      check(
        source.kind === 'ground' &&
          !source.carried &&
          worldItems.has(entry.npcId) &&
          cell.关联物品标识 === entry.npcId &&
          record.类名 === (entry.kind === 'gambler' ? '赌徒' : '佣兵契约') &&
          map.get(entry.kind === 'gambler' ? '抽奖费用' : '雇佣费用') === entry.expectedFee,
        'invalid native fee quote',
      );
    } else {
      check(
        record.类名 === '自定义NPC' &&
          ['ground', 'carried', 'tombstone'].includes(source.kind) &&
          shape(entry.sourceConfiguration, ['npcId', 'key']) &&
          entry.sourceConfiguration.npcId === entry.npcId &&
          entry.sourceConfiguration.key === '对话配置' &&
          JSON.stringify(cloneHostData(map.get('对话配置'), npcLimits)) ===
            JSON.stringify(cloneHostData(entry.configuration, npcLimits)),
        'invalid native dialogue configuration',
      );
      if (source.kind === 'tombstone') {
        check(
          shape(entry.tombstone, ['occupantId']) &&
            !worldItems.has(entry.npcId) &&
            (entry.tombstone.occupantId === null ||
              (itemId(entry.tombstone.occupantId) &&
                entry.tombstone.occupantId !== entry.npcId &&
                items.has(entry.tombstone.occupantId))) &&
            (cell.关联物品标识 == null || cell.关联物品标识 === entry.tombstone.occupantId),
          'invalid dialogue removal tombstone',
        );
      } else
        check(
          entry.tombstone === null &&
            source.carried === (source.kind === 'carried') &&
            worldItems.has(entry.npcId) &&
            cell.关联物品标识 === entry.npcId,
          'dialogue no longer occupies its exact source cell',
        );
    }
    // A live ground/carry cursor cannot invent additional cell/timer aliases.
    let cells = 0,
      timers = 0;
    for (const value of Object.values(floors)) {
      for (const row of value.序列化地牢格子)
        for (const location of row) if (location.关联物品标识 === entry.npcId) cells++;
      timers += value.序列化物品列表.filter((v) => v.唯一标识符串 === entry.npcId).length;
    }
    check(
      cells === (source.kind === 'tombstone' ? 0 : 1) && timers === 0,
      'NPC has an additional world membership',
    );
    npcIds.add(entry.npcId);
    claim(entry.actorId, kind);
  };
  const npcHistory = (value, kind) => {
    check(
      shape(value, ['sequence', 'records', 'closed']) &&
        counter(value.sequence) &&
        array(value.records, 128) &&
        array(value.closed, 64),
      'invalid NPC allocator or history',
    );
    const sessions = new Set(),
      historyActors = new Set();
    for (const record of value.records) {
      check(
        numbered(record.sessionId, kind + ':', value.sequence) && !sessions.has(record.sessionId),
        'duplicate or reused NPC session',
      );
      sessions.add(record.sessionId);
      if (kind === 'feeNpc')
        check(
          shape(record, [
            'actorId',
            'npcId',
            'sessionId',
            'stepRevision',
            'kind',
            'fee',
            'expectedFee',
            'title',
            'origin',
            'locked',
            'source',
            'flags',
            'dataKey',
          ]) &&
            record.stepRevision === 1 &&
            ['gambler', 'mercenary'].includes(record.kind) &&
            counter(record.fee) &&
            record.fee > 0 &&
            record.expectedFee === record.fee,
          'invalid fee NPC record',
        );
      else {
        check(
          shape(record, [
            'actorId',
            'npcId',
            'sessionId',
            'stepRevision',
            'title',
            'origin',
            'locked',
            'source',
            'flags',
            'dataKey',
            'sourceConfiguration',
            'configuration',
            'nodeId',
            'consumed',
            'tombstone',
          ]) &&
            counter(record.stepRevision) &&
            record.stepRevision > 0 &&
            text(record.nodeId) &&
            array(record.configuration, 512, object) &&
            record.configuration.some((v) => v.id === record.nodeId),
          'invalid dialogue cursor',
        );
        consumed(record.consumed, record.stepRevision);
      }
      npcSource(record, kind);
    }
    for (const history of value.closed) {
      check(
        shape(history, ['actorId', 'records']) &&
          remoteIds.has(history.actorId) &&
          !historyActors.has(history.actorId) &&
          array(history.records, 16) &&
          history.records.length > 0,
        'invalid closed NPC history',
      );
      historyActors.add(history.actorId);
      for (const receipt of history.records) {
        check(
          numbered(receipt.sessionId, kind + ':', value.sequence) && !sessions.has(receipt.sessionId),
          'reused closed NPC session',
        );
        sessions.add(receipt.sessionId);
        if (kind === 'feeNpc')
          check(
            shape(receipt, ['sessionId', 'stepRevision', 'consumed']) &&
              receipt.stepRevision === 1 &&
              typeof receipt.consumed === 'boolean',
            'invalid closed fee receipt',
          );
        else {
          check(shape(receipt, ['sessionId', 'consumed']), 'invalid closed dialogue receipt');
          consumed(receipt.consumed);
        }
      }
    }
  };
  npcHistory(data.feeNpc, 'feeNpc');
  npcHistory(data.dialogue, 'dialogue');
  check(
    npcIds.size === npcMaps.size && [...npcMaps.keys()].every((id) => npcIds.has(id)),
    'source table alters an unrelated item',
  );

  // Upgrade effects are already present in actor attributes. Preserve selection,
  // consumed/refused outcomes, the allocator and no-body retired participants.
  const upgrade = data.upgrade;
  check(
    shape(upgrade, ['version', 'sequence', 'awarded', 'receipts', 'phase']) &&
      upgrade.version === 1 &&
      counter(upgrade.sequence) &&
      array(upgrade.awarded, 65536) &&
      array(upgrade.receipts, 65),
    'invalid upgrade state',
  );
  const awarded = new Map(),
    receiptOwners = new Set(),
    upgradeReceipts = new Map();
  for (const reward of upgrade.awarded) {
    check(
      shape(reward, ['rewardId', 'actorIds']) &&
        text(reward.rewardId) &&
        !awarded.has(reward.rewardId) &&
        array(reward.actorIds, 256, text) &&
        unique(reward.actorIds),
      'invalid awarded upgrade ledger',
    );
    awarded.set(reward.rewardId, new Set(reward.actorIds));
  }
  for (const owner of upgrade.receipts) {
    check(
      shape(owner, ['actorId', 'entries']) &&
        byId.has(owner.actorId) &&
        !receiptOwners.has(owner.actorId) &&
        array(owner.entries, 64),
      'invalid upgrade receipt owner',
    );
    receiptOwners.add(owner.actorId);
    const ids = new Set(),
      receipts = new Map();
    for (const receipt of owner.entries) {
      check(
        shape(receipt, ['sessionId', 'phaseId', 'rewardId', 'consumed', 'choiceId', 'status']) &&
          numbered(receipt.phaseId, 'upgrade:', upgrade.sequence) &&
          phaseSession(receipt.sessionId, receipt.phaseId) &&
          !ids.has(receipt.sessionId) &&
          text(receipt.rewardId) &&
          typeof receipt.consumed === 'boolean' &&
          (receipt.choiceId === null || text(receipt.choiceId, 64)) &&
          receipt.consumed === (receipt.choiceId !== null) &&
          stableUpgradeStatuses.has(receipt.status) &&
          (!['settled', 'refused', 'partial-failure'].includes(receipt.status) || receipt.consumed),
        'invalid settled upgrade receipt',
      );
      // The engine local survives an entire single-player reset; its old receipt
      // history can outlive the awarded world's scope. Native extra bodies do not.
      check(
        !receipt.consumed ||
          owner.actorId === saved.localId ||
          awarded.get(receipt.rewardId)?.has(owner.actorId),
        'consumed upgrade receipt is missing its awarded identity',
      );
      ids.add(receipt.sessionId);
      receipts.set(receipt.sessionId, receipt);
    }
    upgradeReceipts.set(owner.actorId, receipts);
  }
  if (upgrade.phase !== null) {
    const phase = upgrade.phase;
    check(
      shape(phase, ['phaseId', 'rewardId', 'floor', 'remaining', 'records']) &&
        numbered(phase.phaseId, 'upgrade:', upgrade.sequence) &&
        text(phase.rewardId) &&
        awarded.has(phase.rewardId) &&
        phase.floor === floor &&
        counter(phase.remaining) &&
        phase.remaining > 0 &&
        array(phase.records, 256) &&
        phase.records.length > 0,
      'invalid upgrade phase',
    );
    const participants = new Set(),
      ids = new Set();
    let remaining = 0;
    for (const record of phase.records) {
      check(
        shape(record, [
          'actorId',
          'sessionId',
          'boundToCurrentBody',
          'selected',
          'consumed',
          'consumedChoice',
          'receiptStatus',
          'retired',
          'locked',
          'choices',
        ]) &&
          text(record.actorId) &&
          !participants.has(record.actorId) &&
          phaseSession(record.sessionId, phase.phaseId) &&
          !ids.has(record.sessionId) &&
          ['boundToCurrentBody', 'consumed', 'retired', 'locked'].every(
            (key) => typeof record[key] === 'boolean',
          ) &&
          stableUpgradeStatuses.has(record.receiptStatus) &&
          array(record.choices, 3) &&
          record.choices.length > 0,
        'invalid upgrade participant',
      );
      participants.add(record.actorId);
      ids.add(record.sessionId);
      const choices = new Set(),
        talents = new Set();
      for (const choice of record.choices) {
        const view = choice.view;
        check(
          shape(choice, ['talentId', 'view']) &&
            text(choice.talentId) &&
            !talents.has(choice.talentId) &&
            shape(view, ['choiceId', 'name', 'description', 'icon', 'rarity']) &&
            text(view.choiceId, 64) &&
            !choices.has(view.choiceId) &&
            text(view.name) &&
            text(view.description, 2048) &&
            text(view.icon, 64) &&
            text(view.rarity, 64),
          'invalid native talent reference',
        );
        choices.add(view.choiceId);
        talents.add(choice.talentId);
      }
      check(
        (record.selected === null || choices.has(record.selected)) &&
          (record.consumedChoice === null || choices.has(record.consumedChoice)) &&
          record.consumed === (record.consumedChoice !== null) &&
          (record.selected === null ||
            (record.consumed &&
              record.selected === record.consumedChoice &&
              record.receiptStatus === 'settled')) &&
          (record.boundToCurrentBody ? bodyIds.has(record.actorId) : record.retired && !record.locked) &&
          (record.retired ? !record.locked : record.locked) &&
          record.consumed === awarded.get(phase.rewardId).has(record.actorId) &&
          (record.receiptStatus !== 'settled' ||
            (record.selected !== null && record.selected === record.consumedChoice)) &&
          (record.retired ||
            (record.consumed
              ? record.selected !== null && record.receiptStatus === 'settled'
              : record.selected === null && record.receiptStatus === 'pending')) &&
          (!['refused', 'partial-failure'].includes(record.receiptStatus) ||
            (record.consumed && record.retired && record.selected === null)),
        'upgrade consumption or lock ownership changed',
      );
      if (!record.retired && record.selected === null) remaining++;
      if (record.boundToCurrentBody) {
        const receipt = upgradeReceipts.get(record.actorId)?.get(record.sessionId);
        check(
          (!record.consumed && !record.retired) || receipt,
          'current upgrade participant lost its first receipt',
        );
        check(
          !receipt ||
            (receipt.phaseId === phase.phaseId &&
              receipt.rewardId === phase.rewardId &&
              receipt.consumed === record.consumed &&
              receipt.choiceId === record.consumedChoice &&
              receipt.status === record.receiptStatus),
          'current upgrade participant has a conflicting receipt',
        );
      }
      if (record.locked) claim(record.actorId, 'upgrade', true);
    }
    check(remaining === phase.remaining, 'upgrade remaining count changed');
  }

  const team = data.teamFloor;
  check(
    shape(team, ['version', 'histories', 'reward']) && team.version === 1 && array(team.histories, 64),
    'invalid personal floor histories',
  );
  const historyOwners = new Set();
  for (const history of team.histories) {
    check(
      shape(history, ['actorId', 'entries']) &&
        remoteIds.has(history.actorId) &&
        !historyOwners.has(history.actorId) &&
        array(history.entries, 64),
      'invalid personal history owner',
    );
    historyOwners.add(history.actorId);
    const visitedFloors = new Set(),
      actor = byId.get(history.actorId);
    for (const entry of history.entries) {
      const grid = floors[entry.floor]?.序列化地牢格子,
        aliases = entry.aliasesCurrent;
      check(
        shape(entry, ['floor', 'position', 'spawn', 'visitedRooms', 'revealedCells', 'aliasesCurrent']) &&
          Number.isSafeInteger(entry.floor) &&
          grid &&
          !visitedFloors.has(entry.floor) &&
          point(entry.position, grid.length) &&
          point(entry.spawn, grid.length) &&
          array(entry.visitedRooms, 262144, Number.isSafeInteger) &&
          unique(entry.visitedRooms) &&
          array(entry.revealedCells, grid.length * grid.length, (key) => {
            const match = typeof key === 'string' && /^(0|[1-9]\d*),(0|[1-9]\d*)$/.exec(key);
            return match && Number(match[1]) < grid.length && Number(match[2]) < grid.length;
          }) &&
          unique(entry.revealedCells) &&
          shape(aliases, ['visitedRooms', 'revealedCells']) &&
          typeof aliases.visitedRooms === 'boolean' &&
          typeof aliases.revealedCells === 'boolean' &&
          (entry.floor === floor || (!aliases.visitedRooms && !aliases.revealedCells)) &&
          (!aliases.visitedRooms || same(entry.visitedRooms, actor.state.visitedRooms)) &&
          (!aliases.revealedCells || same(entry.revealedCells, actor.state.revealedCells)),
        'personal history has a stale floor or exploration alias',
      );
      visitedFloors.add(entry.floor);
    }
  }
  if (team.reward !== null)
    check(
      shape(team.reward, ['rewardId', 'floor', 'actorIds']) &&
        text(team.reward.rewardId) &&
        team.reward.floor === floor &&
        array(team.reward.actorIds, 64, (id) => remoteIds.has(id)) &&
        unique(team.reward.actorIds),
      'invalid deferred floor reward',
    );

  const trade = data.trade;
  check(
    shape(trade, ['format', 'version', 'allocator', 'offers', 'actors']) &&
      trade.format === 'world-party-trade-checkpoint' &&
      trade.version === 1 &&
      shape(trade.allocator, ['generation', 'sequence']) &&
      counter(trade.allocator.generation) &&
      trade.allocator.generation > 0 &&
      counter(trade.allocator.sequence) &&
      array(trade.offers, 128) &&
      array(trade.actors, 64) &&
      trade.actors.length === remoteIds.size,
    'invalid trade allocator or roster',
  );
  // Native party trades belong only to extra bodies; a physical local's existing
  // single-player trade is still outside this host checkpoint protocol.
  check(
    trade.actors.every((a) => remoteIds.has(a.actorId)),
    'trade actor is not a native remote body',
  );
  const tradeId = (id) => {
    const match = typeof id === 'string' && /^host-trade:([1-9]\d*):([1-9]\d*)$/.exec(id);
    return (
      match &&
      text(id) &&
      Number(match[1]) === trade.allocator.generation &&
      counter(Number(match[2])) &&
      Number(match[2]) > 0 &&
      Number(match[2]) <= trade.allocator.sequence
    );
  };
  const tradeActors = new Map(),
    closures = new Map(),
    offers = new Set(),
    entries = new Set();
  for (const actor of trade.actors) {
    check(
      shape(actor, ['actorId', 'receipts', 'lastClosedOfferId']) &&
        !tradeActors.has(actor.actorId) &&
        array(actor.receipts, 64),
      'invalid trade actor receipt',
    );
    tradeActors.set(actor.actorId, actor);
    const ids = new Set();
    for (const receipt of actor.receipts) {
      check(
        shape(receipt, ['offerId', 'offerRevision', 'reason']) &&
          tradeId(receipt.offerId) &&
          counter(receipt.offerRevision) &&
          receipt.offerRevision > 0 &&
          TRADE_CLOSE_REASONS.includes(receipt.reason) &&
          !ids.has(receipt.offerId),
        'invalid closed trade receipt',
      );
      ids.add(receipt.offerId);
      const old = closures.get(receipt.offerId);
      check(
        !old || (old.count < 2 && old.revision === receipt.offerRevision && old.reason === receipt.reason),
        'conflicting closed trade receipt',
      );
      closures.set(receipt.offerId, {
        count: (old?.count ?? 0) + 1,
        revision: receipt.offerRevision,
        reason: receipt.reason,
      });
    }
    check(actor.lastClosedOfferId === null || ids.has(actor.lastClosedOfferId), 'unresolved last trade view');
  }
  for (const offer of trade.offers) {
    check(
      shape(offer, ['id', 'revision', 'phase', 'createdAt', 'expiresAt', 'floor', 'sides']) &&
        tradeId(offer.id) &&
        !offers.has(offer.id) &&
        !closures.has(offer.id) &&
        counter(offer.revision) &&
        offer.revision > 0 &&
        offer.phase === 'pending' &&
        Number.isFinite(offer.createdAt) &&
        Number.isFinite(offer.expiresAt) &&
        offer.expiresAt === offer.createdAt + 60000 &&
        offer.floor === floor &&
        array(offer.sides, 2) &&
        offer.sides.length === 2 &&
        upgrade.phase === null &&
        team.reward === null,
      'invalid live trade',
    );
    offers.add(offer.id);
    let accepted = 0;
    for (const side of offer.sides) {
      check(
        shape(side, ['actorId', 'locked', 'accepted', 'itemIds', 'entryIds', 'views']) &&
          tradeActors.has(side.actorId) &&
          tradeActors.get(side.actorId).lastClosedOfferId === null &&
          side.locked === true &&
          typeof side.accepted === 'boolean' &&
          array(side.itemIds, 20, itemId) &&
          unique(side.itemIds) &&
          array(side.entryIds, 128, itemId) &&
          unique(side.entryIds) &&
          array(side.views, 20) &&
          same(
            side.itemIds,
            side.views.map((v) => v.id),
          ) &&
          same(
            side.entryIds,
            side.views.flatMap((v) => [v.id, ...(v.attachments ?? []).map((p) => p.id)]),
          ),
        'invalid trade quote',
      );
      for (const id of side.entryIds) {
        check(
          items.has(id) &&
            owners.get(id) === side.actorId &&
            byId.get(side.actorId).inventory.includes(id) &&
            !entries.has(id),
          'trade entry has another owner',
        );
        entries.add(id);
      }
      claim(side.actorId, 'trade');
      accepted += Number(side.accepted);
    }
    const view = {
      type: 'trade',
      offerId: offer.id,
      offerRevision: offer.revision,
      you: offer.sides[0].actorId,
      closed: false,
      floor: offer.floor,
      sides: offer.sides.map((side) => ({
        id: side.actorId,
        name: side.actorId,
        accepted: side.accepted,
        items: side.views,
      })),
    };
    check(
      accepted <= 1 &&
        isTradeView(view) &&
        new TextEncoder().encode(JSON.stringify(view)).byteLength <= 65536,
      'invalid trade view or consent state',
    );
  }
  if ([6, 7, 8].includes(data.version)) {
    const petManagement = readPetManagementCheckpoint(data.petManagement);
    for (const session of petManagement.records) {
      const actor = byId.get(session.actorId),
        pet = items.get(session.petId),
        configuration = pet?.配置,
        deployed = session.source === 'deployed';
      check(
        remoteIds.has(session.actorId) &&
          actor &&
          !actor.downed &&
          actor.state.attributes.当前生命值 > 0 &&
          actor.state.attributes.允许移动 === 1 &&
          session.floor === floor &&
          itemId(session.petId) &&
          petTypes.has(pet?.类名) &&
          pet.唯一标识符串 === session.petId &&
          owners.get(session.petId) === session.actorId &&
          !worldItems.has(session.petId) &&
          actor.items.some((item) => item.唯一标识符串 === session.petId) &&
          actor.petState.some((state) => state.id === session.petId) &&
          object(configuration) &&
          configuration.是否已放置 === deployed &&
          actor.inventory.includes(session.petId) === !deployed &&
          actor.pets.includes(session.petId) === deployed,
        'pet management has no exact living private pet owner',
      );
      if (deployed)
        check(
          configuration.层数 === floor &&
            counter(configuration.x) &&
            counter(configuration.y) &&
            configuration.x < size &&
            configuration.y < size &&
            Math.abs(actor.state.position.x - configuration.x) +
              Math.abs(actor.state.position.y - configuration.y) <=
              1,
          'deployed pet management source is no longer reachable on its frame floor',
        );
      claim(session.actorId, 'petManagement');
    }
  }
  if ([5, 6, 7, 8].includes(data.version)) {
    const ending = readHostEnding(data.ending, saved, { actors, items, owners, worldItems, recordKey });
    if (ending.session?.active)
      for (const record of ending.session.records) {
        if (!record.locked) continue;
        check(
          bodyIds.has(record.actorId) && !locks.has(record.actorId),
          'ending movement lock has another owner',
        );
        locks.set(record.actorId, 'ending');
      }
  }
  const survival =
    data.version === 8
      ? readHostSurvival(data.survival, saved, { actors, items, owners, worldItems, recordKey })
      : null;
  if (survival)
    for (const [id, kind] of survival.locks) {
      check(!locks.has(id), 'survival movement lock has another owner');
      locks.set(id, kind);
    }
  else
    check(
      !saved.game.生存挑战激活 && !saved.game.序列化生存挑战备份单元格?.length,
      'old interactions cannot carry an active survival arena',
    );
  const fusion = [7, 8].includes(data.version)
    ? validateHostFusionGraph(saved, { actors, items, owners, worldItems })
    : null;
  for (const actor of actors) {
    const death = actor.id === saved.localId && actor.downed && saved.execution?.gameState === '死亡界面';
    check(
      actor.state.attributes.允许移动 === (locks.has(actor.id) || death ? 1 : 0),
      'movement lock has no exact saved owner',
    );
  }
  return fusion ? { locks, carried, fusion } : { locks, carried };
}
