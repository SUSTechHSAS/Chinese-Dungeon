// Inert compound-footprint proofs. This module never imports a runtime, creates
// a monster, follows a native getter, attaches a cell or advances a random cursor.
const MAX_SIZE = 512;
const MAX_CELLS = MAX_SIZE * MAX_SIZE;
const MAX_GROUPS = 51 * 51;
const counter = (value) => Number.isSafeInteger(value) && value >= 0;
const coordinate = (value) => counter(value) && value < MAX_SIZE;
const cellType = (value) => counter(value) && value <= 8;
const text = (value) => typeof value === 'string' && value.length > 0 && value.length <= 256;
const previous = (value) => value === null || Number.isFinite(value);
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
      const field = descriptors[key];
      return field && Object.hasOwn(field, 'value') && field.enumerable;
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
    const field = descriptors[index];
    if (!field || !Object.hasOwn(field, 'value') || !field.enumerable || !test(field.value)) return false;
  }
  return true;
}

const point = (value) => object(value) && coordinate(value.x) && coordinate(value.y);
const pointKey = (value) => `${value.x}:${value.y}`;
const samePoint = (left, right) => left.x === right.x && left.y === right.y;
const samePart = (left, right) =>
  left && right && left.headIndex === right.headIndex && left.partIndex === right.partIndex;
const memberKey = (value) =>
  value.giantPart === null
    ? `list:${value.monsterIndex}`
    : `giant:${value.giantPart.headIndex}:${value.giantPart.partIndex}`;
const offsets = Object.freeze([
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: 1, y: 1 },
]);

export function isHostSurvivalGiantPart(value) {
  return (
    shape(value, ['headIndex', 'partIndex']) &&
    counter(value.headIndex) &&
    counter(value.partIndex) &&
    value.partIndex < 3
  );
}

function memberShape(value, centipede = false) {
  return (
    shape(
      value,
      centipede
        ? ['monsterIndex', 'giantPart', 'x', 'y', 'previousX', 'previousY']
        : ['monsterIndex', 'giantPart', 'x', 'y'],
    ) &&
    coordinate(value.x) &&
    coordinate(value.y) &&
    (centipede
      ? counter(value.monsterIndex) &&
        value.giantPart === null &&
        previous(value.previousX) &&
        previous(value.previousY)
      : (counter(value.monsterIndex) && value.giantPart === null) ||
        (value.monsterIndex === null && isHostSurvivalGiantPart(value.giantPart)))
  );
}

function groupShape(group) {
  if (!object(group)) return false;
  const fields = Object.getOwnPropertyDescriptors(group),
    kind = fields.kind,
    headIndex = fields.headIndex;
  if (
    !kind ||
    !headIndex ||
    !Object.hasOwn(kind, 'value') ||
    !Object.hasOwn(headIndex, 'value') ||
    !counter(headIndex.value)
  )
    return false;
  if (kind.value === 'giant') {
    if (
      !shape(group, ['kind', 'headIndex', 'coveredTypes', 'members']) ||
      !array(group.coveredTypes, 4, (value) => value === null || cellType(value)) ||
      group.coveredTypes.length !== 4 ||
      !array(group.members, 4, (value) => memberShape(value)) ||
      group.members.length !== 4
    )
      return false;
    const head = group.members[0];
    return (
      head.monsterIndex === group.headIndex &&
      head.giantPart === null &&
      group.members.every(
        (member, index) =>
          member.x === head.x + offsets[index].x &&
          member.y === head.y + offsets[index].y &&
          (index === 0 ||
            (member.monsterIndex === null &&
              member.giantPart &&
              member.giantPart.headIndex === group.headIndex &&
              member.giantPart.partIndex === index - 1)),
      )
    );
  }
  return (
    kind.value === 'centipede' &&
    shape(group, ['kind', 'headIndex', 'split', 'members']) &&
    typeof group.split === 'boolean' &&
    array(group.members, MAX_CELLS, (value) => memberShape(value, true)) &&
    group.members.length > 0 &&
    group.members[0].monsterIndex === group.headIndex &&
    new Set(group.members.map((member) => member.monsterIndex)).size === group.members.length
  );
}

/** The surrounding reader owns the complete v2 backup shape. Only inert group
 * records and their bounded additional-cell table are accepted by this helper. */
export function validateHostSurvivalCompoundsShape(arena) {
  try {
    if (!object(arena)) return false;
    const fields = Object.getOwnPropertyDescriptors(arena),
      compounds = fields.compounds,
      extras = fields.extraBackups;
    return Boolean(
      compounds &&
        extras &&
        Object.hasOwn(compounds, 'value') &&
        Object.hasOwn(extras, 'value') &&
        array(compounds.value, MAX_GROUPS, groupShape) &&
        array(extras.value, MAX_CELLS, object),
    );
  } catch {
    return false;
  }
}

const check = (value, message) => {
  if (!value)
    throw Object.assign(new TypeError('Host checkpoint: survival compound ' + message), {
      code: 'CHECKPOINT_SURVIVAL_DATA',
    });
};

/** Prove complete native DATA components and the exact non-ring reservation.
 * Listed monsters retain real floor indexes. Giant children name an existing
 * head's fixed native ordinal, never another manufactured list record. */
export function readHostSurvivalCompounds(arena, floor) {
  check(
    validateHostSurvivalCompoundsShape(arena) &&
      object(floor) &&
      Array.isArray(floor.序列化怪物列表) &&
      Array.isArray(floor.序列化地牢格子) &&
      point(arena) &&
      Array.isArray(arena.backups),
    'missing inert arena or floor data',
  );
  const size = floor.序列化地牢格子.length,
    monsters = floor.序列化怪物列表;
  check(
    counter(size) && size > 0 && size <= MAX_SIZE && arena.x < size && arena.y < size,
    'arena has no actual bounded floor',
  );
  const ringKeys = new Set();
  for (let y = Math.max(0, arena.y - 25); y <= Math.min(size - 1, arena.y + 25); y++)
    for (let x = Math.max(0, arena.x - 25); x <= Math.min(size - 1, arena.x + 25); x++)
      if (Math.abs(Math.hypot(x - arena.x, y - arena.y) - 25) < 1) ringKeys.add(`${x}:${y}`);
  const allBackups = [...arena.backups, ...arena.extraBackups],
    journal = new Map(),
    members = new Map(),
    componentCells = new Map(),
    componentMonsterIndices = new Set(),
    giantCells = new Map(),
    giantPartRefs = [];
  for (const backup of allBackups) {
    check(
      point(backup) && backup.x < size && backup.y < size && !journal.has(pointKey(backup)),
      'journal has a duplicate or foreign coordinate',
    );
    journal.set(pointKey(backup), backup);
  }
  const source = (index, className = null) => {
    const record = monsters[index],
      configuration = record?.配置;
    check(
      counter(index) &&
        object(record) &&
        record.怪物索引 === index &&
        text(record.类名) &&
        (className === null || record.类名 === className) &&
        object(configuration) &&
        point(configuration) &&
        configuration.x < size &&
        configuration.y < size &&
        Number.isFinite(configuration.当前生命值) &&
        configuration.当前生命值 > 0 &&
        (configuration.层数 == null || configuration.层数 === arena.floor),
      'member lost its real living current-floor record',
    );
    return record;
  };
  const claim = (group, member, slot, record) => {
    const key = memberKey(member),
      coordinateKey = pointKey(member),
      backup = journal.get(coordinateKey);
    check(
      member.x < size &&
        member.y < size &&
        !members.has(key) &&
        !componentCells.has(coordinateKey) &&
        backup &&
        (backup.类型 === null || cellType(backup.类型)) &&
        backup.monsterIndex === member.monsterIndex &&
        (member.giantPart === null
          ? backup.giantPart === null
          : samePart(backup.giantPart, member.giantPart)),
      'member has an overlapping, omitted, non-native or mismatched journal root',
    );
    if (member.monsterIndex !== null) {
      check(
        !componentMonsterIndices.has(member.monsterIndex) && samePoint(record.配置, member),
        'listed member is duplicated or displaced',
      );
      componentMonsterIndices.add(member.monsterIndex);
    } else
      giantPartRefs.push({ headIndex: member.giantPart.headIndex, partIndex: member.giantPart.partIndex });
    const proof = { group, member, slot, record };
    members.set(key, proof);
    componentCells.set(coordinateKey, proof);
    if (group.kind === 'giant')
      giantCells.set(coordinateKey, { ...proof, coveredType: group.coveredTypes[slot] });
  };
  const centipedeIds = new Map(),
    bodyClaims = new Map();
  if (arena.compounds.some((group) => group.kind === 'centipede')) {
    monsters.forEach((record, index) => {
      if (!['蜈蚣怪物', '蜈蚣部位'].includes(record?.类名)) return;
      const configuration = record.配置;
      check(
        object(configuration) && text(configuration.存档ID) && !centipedeIds.has(configuration.存档ID),
        'centipede save IDs are missing or duplicate on this floor',
      );
      centipedeIds.set(configuration.存档ID, { record, index });
      if (record.类名 !== '蜈蚣怪物') return;
      check(
        array(configuration.身体部位ID列表, MAX_CELLS, text) &&
          new Set(configuration.身体部位ID列表).size === configuration.身体部位ID列表.length,
        'native centipede body ID list is malformed',
      );
      for (const id of configuration.身体部位ID列表) {
        const owners = bodyClaims.get(id) ?? [];
        owners.push(index);
        bodyClaims.set(id, owners);
      }
    });
  }
  const heads = new Set();
  for (const group of arena.compounds) {
    check(!heads.has(group.headIndex), 'one head has two component claims');
    heads.add(group.headIndex);
    const head = source(group.headIndex, group.kind === 'giant' ? '巨人怪物' : '蜈蚣怪物');
    check(
      group.members.some((member) => ringKeys.has(pointKey(member))),
      'component has no original perimeter contact',
    );
    if (group.kind === 'giant') {
      const covered = head.配置.覆盖的单元格状态;
      check(
        array(
          covered,
          4,
          (value) =>
            value === null || (shape(value, ['类型']) && (value.类型 === null || cellType(value.类型))),
        ) &&
          covered.length === 4 &&
          covered.every((value, index) => (value === null ? null : value.类型) === group.coveredTypes[index]),
        'giant covered types differ from its original native state',
      );
      group.members.forEach((member, slot) => claim(group, member, slot, head));
    } else {
      const configuration = head.配置,
        ids = [configuration.存档ID, ...configuration.身体部位ID列表];
      check(
        configuration.身体部位ID列表.length + 1 === group.members.length &&
          counter(configuration.长度) &&
          configuration.长度 === group.members.length &&
          typeof configuration.是分裂体 === 'boolean' &&
          configuration.是分裂体 === group.split &&
          new Set(ids).size === ids.length,
        'centipede length, split or ordered body differs from its native source',
      );
      group.members.forEach((member, slot) => {
        const record = source(member.monsterIndex, slot === 0 ? '蜈蚣怪物' : '蜈蚣部位'),
          config = record.配置,
          identity = centipedeIds.get(ids[slot]);
        check(
          identity?.record === record &&
            identity.index === member.monsterIndex &&
            Object.hasOwn(config, '前置X') &&
            Object.hasOwn(config, '前置Y') &&
            previous(config.前置X) &&
            previous(config.前置Y) &&
            config.前置X === member.previousX &&
            config.前置Y === member.previousY,
          'centipede previous position or actual save-ID/index binding changed',
        );
        if (slot > 0) {
          const owners = bodyClaims.get(ids[slot]);
          check(
            config.主体ID === configuration.存档ID &&
              config.跟随ID === ids[slot - 1] &&
              owners?.length === 1 &&
              owners[0] === group.headIndex,
            'centipede part has a second head, foreign predecessor or missing body claim',
          );
        }
        claim(group, member, slot, record);
      });
      const indexes = new Set(group.members.map((member) => member.monsterIndex)),
        idSet = new Set(ids);
      monsters.forEach((record, index) => {
        if (record?.类名 !== '蜈蚣部位') return;
        const config = record.配置;
        if (config.主体ID === configuration.存档ID || idSet.has(config.跟随ID))
          check(indexes.has(index), 'centipede closure omits a real linked part');
      });
    }
  }
  const expectedExtra = [...componentCells.values()]
    .map((proof) => proof.member)
    .filter((member) => !ringKeys.has(pointKey(member)))
    .sort((left, right) => left.y - right.y || left.x - right.x);
  check(
    expectedExtra.length === arena.extraBackups.length &&
      expectedExtra.every((member, index) => samePoint(member, arena.extraBackups[index])),
    'additional reservation is not the exact row-major non-ring component footprint',
  );
  for (const backup of allBackups) {
    const key =
      backup.giantPart === null
        ? `list:${backup.monsterIndex}`
        : `giant:${backup.giantPart.headIndex}:${backup.giantPart.partIndex}`;
    if (backup.giantPart !== null || componentMonsterIndices.has(backup.monsterIndex))
      check(
        members.has(key) && samePoint(members.get(key).member, backup),
        'component member has an additional or foreign journal alias',
      );
    else if (backup.monsterIndex !== null) {
      const record = source(backup.monsterIndex);
      check(
        !['巨人怪物', '巨人部位', '蜈蚣怪物', '蜈蚣部位'].includes(record.类名),
        'compound monster is missing its complete component table',
      );
    }
    if (backup.itemValue && backup.itemValue.kind !== backup.类型) {
      const giant = giantCells.get(pointKey(backup));
      check(
        giant && giant.coveredType === backup.itemValue.kind,
        'covered stair has no exact native giant-slot type proof',
      );
    }
  }
  return {
    allBackups,
    ringKeys,
    members,
    componentCells,
    componentMonsterIndices,
    giantCells,
    giantPartRefs,
  };
}
