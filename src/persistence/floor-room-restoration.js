import { isPlacedChallengeMonster } from '../features/challenges/monster-cohort.js';
import { matchesNetworkChallengeRooms } from '../features/network/challenge-state.js';

const invalidWaveReference = (
  reason = 'invalid-wave-reference',
  reference = null,
  owner = null,
  className = null,
) => {
  const detail = { reason, reference, roomId: owner?.id ?? null, className };
  throw Object.assign(
    new TypeError(
      `Challenge wave requires unique, resolved native monster indexes (${reason}; room=${detail.roomId}; ref=${reference}; type=${className})`,
    ),
    { code: 'CHALLENGE_MONSTER_REFERENCE_INVALID', challengeReference: detail },
  );
};

function waveResolver(floor, records, indexes, types, attached = null) {
  if (attached !== null && !(attached instanceof Set)) invalidWaveReference('invalid-network-attachment-set');
  const saved = new Map(),
    owners = new Map();
  for (const record of records || []) {
    const index = record?.怪物索引;
    if (!Number.isSafeInteger(index) || index < 0 || saved.has(index)) invalidWaveReference();
    saved.set(index, record);
  }
  return (references, owner) => {
    if (!Array.isArray(references)) invalidWaveReference();
    const seen = new Set();
    return references.map((reference) => {
      const match = typeof reference === 'string' && /^怪物_(0|[1-9]\d*)$/.exec(reference),
        index = match && Number(match[1]),
        record = saved.get(index),
        monster = indexes instanceof Map && indexes.get(index),
        Constructor = record && types?.[record.类名];
      const problem =
        !match || !Number.isSafeInteger(index)
          ? 'invalid-index'
          : !record
            ? 'missing-record'
            : !monster
              ? 'missing-instance'
              : !floor.所有怪物.includes(monster)
                ? 'instance-not-in-roster'
                : typeof Constructor !== 'function'
                  ? 'missing-native-type'
                  : Object.getPrototypeOf(monster) !== Constructor.prototype
                    ? 'native-type-mismatch'
                    : ['巨人部位', '蜈蚣部位'].includes(record.类名)
                      ? 'body-part-is-not-wave-root'
                      : record.配置?.存档ID != null && monster.存档ID !== record.配置.存档ID
                        ? 'save-id-mismatch'
                        : monster.x !== record.配置?.x || monster.y !== record.配置?.y
                          ? 'coordinates-changed'
                          : seen.has(monster)
                            ? 'duplicate-wave-member'
                            : owners.has(monster) && owners.get(monster) !== owner
                              ? 'member-belongs-to-another-room'
                              : null;
      if (problem) invalidWaveReference(problem, reference, owner, record?.类名 ?? null);
      // Native execution/save restore requires a living root's actual footprint.
      // A network presentation can retain a server-indexed wave source that the
      // authoritative grid has already detached. Membership must not re-place it.
      if (
        monster.当前生命值 > 0 &&
        (attached === null || attached.has(monster)) &&
        !isPlacedChallengeMonster(
          { 地牢: floor.地牢数组, 所有怪物: floor.所有怪物 },
          monster,
          types,
          Constructor,
        )
      )
        invalidWaveReference('living-root-not-placed', reference, owner, record.类名);
      seen.add(monster);
      owners.set(monster, owner);
      return monster;
    });
  };
}

// Preserve shallow room identity and the separate reward/challenge reconstruction stages.
export function restoreFloorRewardData(楼层数据, 楼层存档数据) {
  if (楼层存档数据.房间列表) {
    楼层存档数据.房间列表.forEach((存档房间, 索引) => {
      if (存档房间 && 存档房间.自定义奖励 && 楼层数据.房间列表[索引]) {
        楼层数据.房间列表[索引].自定义奖励 = 存档房间.自定义奖励.map((reward) => {
          const newReward = { ...reward };
          if (newReward.配置 && newReward.配置.数据 && !(newReward.配置.数据 instanceof Map)) {
            newReward.配置.数据 = new Map(Object.entries(newReward.配置.数据));
          }
          return newReward;
        });
      }
    });
  }
}
function restoreChallengeData(
  楼层数据,
  楼层存档数据,
  全局物品标识映射,
  当前楼层怪物映射,
  types,
  attached = null,
) {
  if (楼层存档数据.挑战状态列表 && Array.isArray(楼层存档数据.挑战状态列表)) {
    const resolveWave = waveResolver(
        楼层数据,
        楼层存档数据.序列化怪物列表,
        当前楼层怪物映射,
        types,
        attached,
      ),
      rooms = new Set();
    楼层存档数据.挑战状态列表.forEach((存档的挑战状态) => {
      const matches = 楼层数据.房间列表.filter((r) => r.id === 存档的挑战状态.id),
        对应房间 = matches[0];
      if (matches.length !== 1 || !存档的挑战状态.状态) invalidWaveReference();
      if (对应房间 && 存档的挑战状态.状态) {
        if (rooms.has(对应房间)) invalidWaveReference();
        rooms.add(对应房间);
        对应房间.类型 = '挑战房间';
        对应房间.挑战状态 = JSON.parse(JSON.stringify(存档的挑战状态.状态));

        对应房间.挑战状态.波次内怪物 = resolveWave(对应房间.挑战状态.波次内怪物, 对应房间);

        if (对应房间.挑战状态.原始门数据 && Array.isArray(对应房间.挑战状态.原始门数据)) {
          对应房间.挑战状态.原始门数据.forEach((门数据) => {
            if (门数据.原标识 && typeof 门数据.原标识 === 'string') {
              let 门符号 = 全局物品标识映射.get(门数据.原标识);
              if (!门符号 && 门数据.原标识.startsWith('Symbol(')) {
                const description = 门数据.原标识.slice(7, -1);
                门符号 = Symbol.for(description);
                全局物品标识映射.set(门数据.原标识, 门符号);
              }
              门数据.原标识 = 门符号 || 门数据.原标识;
            }
          });
        }
      }
    });
  }
}

/** Native saves/execution never accept a placement exemption from serialized data. */
export function restoreFloorChallengeData(floor, data, symbols, indexes, types) {
  restoreChallengeData(floor, data, symbols, indexes, types);
}

/** Attachment membership is prepared from the network grid, never supplied by a wave DTO. */
export function restoreNetworkFloorChallengeData(floor, data, symbols, indexes, types, attached) {
  if (!(attached instanceof Set)) invalidWaveReference('missing-network-attachment-set');
  restoreChallengeData(floor, data, symbols, indexes, types, attached);
}

/** An unchanged metadata delta retains indexes, not the previous native monster instances. */
export function rebindNetworkChallengeMonsters(
  world,
  previousWorld,
  indexes,
  records,
  types,
  attached = null,
) {
  if (!previousWorld.房间列表.some((room) => room?.挑战状态)) return;
  const floor = { 地牢数组: world.地牢, 所有怪物: world.所有怪物 },
    resolveWave = waveResolver(floor, records, indexes, types, attached),
    replacements = new Map();
  world.房间列表 = previousWorld.房间列表.map((room) => {
    const state = room?.挑战状态;
    if (!state) return room;
    if (!Array.isArray(state.波次内怪物)) invalidWaveReference();
    const references = state.波次内怪物.map((monster) => {
      const index = previousWorld.所有怪物.indexOf(monster);
      if (index < 0) invalidWaveReference();
      return `怪物_${index}`;
    });
    const next = Object.assign(Object.create(Object.getPrototypeOf(room)), room, {
      挑战状态: { ...state, 波次内怪物: resolveWave(references, room) },
    });
    replacements.set(room, next);
    return next;
  });
  world.上锁房间列表 = (previousWorld.上锁房间列表 || []).map((room) => replacements.get(room) ?? room);
}

/** Hydrate complete current-index metadata on detached room copies; never run native wave effects. */
export function restoreNetworkChallengeState(
  world,
  previousWorld,
  data,
  symbols,
  indexes,
  types,
  attached = null,
) {
  const states = data.挑战状态列表,
    rooms = previousWorld.房间列表;
  if (
    world.当前层数 !== previousWorld.当前层数 ||
    world.地牢生成方式 !== previousWorld.地牢生成方式 ||
    !matchesNetworkChallengeRooms(states, rooms, previousWorld.地牢大小) ||
    rooms.some((room) => room.类型 === '挑战房间' && !room.挑战状态)
  )
    throw new TypeError('Challenge delta requires the existing same-floor room layout');
  const replacements = new Map();
  world.房间列表 = rooms.map((room) => {
    if (room.类型 !== '挑战房间') return room;
    const next = Object.assign(Object.create(Object.getPrototypeOf(room)), room);
    replacements.set(room.id, next);
    return next;
  });
  world.上锁房间列表 = (previousWorld.上锁房间列表 || []).map((room) => {
    const next = replacements.get(room.id);
    if (!next) return room;
    if (!['id', 'x', 'y', 'w', 'h', '类型'].every((key) => room[key] === next[key]))
      throw new TypeError('Challenge delta locked-room layout is inconsistent');
    return next;
  });
  restoreChallengeData(
    { 地牢数组: world.地牢, 所有怪物: world.所有怪物, 房间列表: world.房间列表 },
    { 挑战状态列表: states, 序列化怪物列表: data.活跃怪物 },
    symbols,
    indexes,
    types,
    attached,
  );
}
