import { isPreparingNetworkState } from './network-construction.js';
import { isRetiredMonsterWork } from './monster-work-lifetime.js';

// The returned graph contains native objects, not a wire capability. Its proof
// remains private; neither an index nor a copied group can acquire that proof.
const proofs = new WeakMap();
const giantOffsets = Object.freeze([
  Object.freeze({ dx: 1, dy: 0 }),
  Object.freeze({ dx: 0, dy: 1 }),
  Object.freeze({ dx: 1, dy: 1 }),
]);
const own = (value, key) => {
  const field = value && Object.getOwnPropertyDescriptor(value, key);
  return field && Object.hasOwn(field, 'value') ? field.value : undefined;
};
const requireValue = (value, message) => {
  if (!value)
    throw Object.assign(new TypeError('Native survival compound: ' + message), {
      code: 'SURVIVAL_INVALID_COMPOUND',
    });
  return value;
};
const plain = (value) => value && [Object.prototype, null].includes(Object.getPrototypeOf(value));
const shape = (value, keys) =>
  plain(value) &&
  Reflect.ownKeys(value).length === keys.length &&
  keys.every((key) => Object.hasOwn(Object.getOwnPropertyDescriptor(value, key) ?? {}, 'value'));
const coordinate = (value, size) => Number.isSafeInteger(value) && value >= 0 && value < size;
const previousCoordinate = (value, size) => value === null || coordinate(value, size);
function nativeArray(value, maximum) {
  if (
    !Array.isArray(value) ||
    Object.getPrototypeOf(value) !== Array.prototype ||
    value.length > maximum ||
    Reflect.ownKeys(value).length !== value.length + 1
  )
    return false;
  for (let index = 0; index < value.length; index++)
    if (!Object.hasOwn(Object.getOwnPropertyDescriptor(value, index) ?? {}, 'value')) return false;
  return true;
}

function nativeEntry(runtime, table, name) {
  requireValue(
    table &&
      runtime.types === table.types &&
      Object.getPrototypeOf(table.entries) === Map.prototype &&
      Object.getPrototypeOf(table.prototypes) === Map.prototype &&
      own(table.types, '怪物') === table.Monster &&
      own(table.types, '物品') === table.Item,
    'type table is not this runtime native table',
  );
  const Type = own(table.types, name),
    entry = Map.prototype.get.call(table.entries, Type),
    prototype = own(Type, 'prototype');
  requireValue(
    typeof Type === 'function' &&
      entry?.name === name &&
      entry.Type === Type &&
      entry.monster === true &&
      entry.prototype === prototype &&
      Map.prototype.get.call(table.prototypes, prototype) === entry &&
      Object.getPrototypeOf(prototype) === entry.parent &&
      Object.prototype.isPrototypeOf.call(table.Monster.prototype, prototype),
    name + ' lost its exact registered prototype',
  );
  return entry;
}

function nativeType(runtime, name, entity) {
  const Type = own(runtime.types, name),
    prototype = own(Type, 'prototype');
  return typeof Type === 'function' && entity != null && Object.getPrototypeOf(entity) === prototype;
}

function prototypePin(entry) {
  return { entry, fields: Object.getOwnPropertyDescriptors(entry.prototype) };
}
function sameDescriptors(object, fields) {
  const current = Object.getOwnPropertyDescriptors(object);
  return (
    Reflect.ownKeys(current).length === Reflect.ownKeys(fields).length &&
    Reflect.ownKeys(fields).every((key) => {
      const before = fields[key],
        after = current[key];
      return (
        after &&
        ['value', 'get', 'set', 'writable', 'enumerable', 'configurable'].every((field) =>
          Object.is(before[field], after[field]),
        )
      );
    })
  );
}

function coveredTypes(runtime, head) {
  const states = own(head, '覆盖的单元格状态'),
    values = Object.values(runtime.data.单元格类型);
  requireValue(nativeArray(states, 4) && states.length === 4, 'giant covered-cell table is incomplete');
  return states.map((state) => {
    requireValue(
      state === null ||
        (shape(state, ['类型']) && (own(state, '类型') === null || values.includes(own(state, '类型')))),
      'giant covered-cell type is not original native data',
    );
    return state === null ? null : own(state, '类型');
  });
}

function rosterIndex(roster) {
  requireValue(nativeArray(roster, 512 * 512), 'native monster roster is not a bounded dense array');
  const indexes = new Map(),
    counts = new Map();
  for (let index = 0; index < roster.length; index++) {
    const entity = own(roster, index);
    indexes.set(entity, index);
    counts.set(entity, (counts.get(entity) ?? 0) + 1);
  }
  return { roster, length: roster.length, indexes, counts };
}

function validateClosure(runtime, kind, head, members, indexes, size, entries) {
  const headEntry = entries[0],
    partEntry = entries[1];
  requireValue(
    Object.getPrototypeOf(head) === headEntry.prototype && indexes.counts.get(head) === 1,
    'head is not one exact native roster root',
  );
  const children = own(head, kind === 'giant' ? '部位列表' : '身体部位');
  requireValue(
    nativeArray(children, size * size - 1) && children.length + 1 === members.length,
    'body list is not the complete original closure',
  );
  const identities = new Map();
  if (kind === 'centipede') {
    const childSet = new Set(children);
    requireValue(
      own(head, '长度') === members.length &&
        typeof own(head, '是分裂体') === 'boolean' &&
        ['N', 'E', 'S', 'W'].includes(own(head, '朝向')),
      'centipede length, split identity or direction changed',
    );
    for (const entity of indexes.roster) {
      const id = own(entity, '存档ID');
      if (id === undefined || id === null) continue;
      requireValue(typeof id === 'string' && id.length > 0, 'centipede identity is not an existing string');
      requireValue(!identities.has(id), 'current-floor centipede save identity is duplicated');
      identities.set(id, entity);
      if (nativeType(runtime, '蜈蚣部位', entity) && own(entity, '主体') === head)
        requireValue(childSet.has(entity), 'head has an omitted native body member');
    }
  } else {
    const offsets = own(head, '部位偏移');
    requireValue(
      nativeArray(offsets, 3) && offsets.length === 3 && children.length === 3,
      'giant body is not four cells',
    );
    offsets.forEach((offset, index) =>
      requireValue(
        shape(offset, ['dx', 'dy']) &&
          own(offset, 'dx') === giantOffsets[index].dx &&
          own(offset, 'dy') === giantOffsets[index].dy,
        'giant child ordinal lost its native fixed offset',
      ),
    );
    const health = Object.getOwnPropertyDescriptor(partEntry.prototype, '当前生命值');
    requireValue(
      typeof health?.get === 'function' && typeof health?.set === 'function',
      'giant child health is not a native head proxy',
    );
    coveredTypes(runtime, head);
  }
  const seen = new Set(),
    points = new Set();
  members.forEach((member, index) => {
    const entity = member.entity;
    requireValue(
      !seen.has(entity) &&
        Object.getPrototypeOf(entity) === (index === 0 ? headEntry : partEntry).prototype &&
        own(entity, 'x') === member.x &&
        own(entity, 'y') === member.y &&
        coordinate(member.x, size) &&
        coordinate(member.y, size) &&
        !points.has(`${member.x}:${member.y}`) &&
        !isRetiredMonsterWork(runtime, entity),
      'member lost its exact native position or lifetime',
    );
    seen.add(entity);
    points.add(`${member.x}:${member.y}`);
    if (index > 0)
      requireValue(
        children[index - 1] === entity && own(entity, '主体') === head,
        'body ordinal or reverse head link changed',
      );
    if (kind === 'giant' && index > 0) {
      const offset = giantOffsets[index - 1];
      requireValue(
        member.partIndex === index - 1 &&
          indexes.counts.has(entity) === false &&
          Object.getOwnPropertyDescriptor(entity, '当前生命值') === undefined &&
          Object.getOwnPropertyDescriptor(entity, '生命值') === undefined &&
          member.x === own(head, 'x') + offset.dx &&
          member.y === own(head, 'y') + offset.dy,
        'giant child is not its unlisted head-owned footprint member',
      );
    } else {
      requireValue(
        member.partIndex === null &&
          indexes.counts.get(entity) === 1 &&
          Number.isFinite(own(entity, '当前生命值')) &&
          own(entity, '当前生命值') > 0,
        'member is not a unique living native roster root',
      );
    }
    if (kind === 'centipede')
      requireValue(
        typeof own(entity, '存档ID') === 'string' &&
          identities.get(own(entity, '存档ID')) === entity &&
          previousCoordinate(own(entity, '前置X'), size) &&
          previousCoordinate(own(entity, '前置Y'), size) &&
          (index === 0 || own(entity, '跟随') === members[index - 1].entity),
        'centipede chain, save identity or previous coordinate is incomplete',
      );
  });
  return seen;
}

const memberFields = Object.freeze([
  'x',
  'y',
  '层数',
  '房间ID',
  '当前生命值',
  '基础生命值',
  '基础攻击力',
  '状态',
  '强化',
  '移动率',
  '基础移动距离',
  '基础攻击范围',
  '跟踪距离',
  '攻击冷却',
  '攻击冷却回合剩余',
  '受伤冻结回合',
  '受伤冻结回合剩余',
  '本回合行动次数',
  '目标',
  '仇恨',
  '当前格',
  '前置X',
  '前置Y',
  '存档ID',
  '主体',
  '跟随',
  '长度',
  '朝向',
  '是分裂体',
]);
const statusFields = Object.freeze([
  '类型',
  '颜色',
  '图标',
  '持续时间',
  '剩余回合',
  '强度',
  '来源',
  '关联怪物',
]);
const valuesOf = (entity, names) => names.map((name) => own(entity, name));
const valuesCurrent = (entity, names, values) =>
  names.every((name, index) => Object.is(own(entity, name), values[index]));

/** Resolve any touched native member to its complete, ordered native component.
 * Grid attachment is a separate coordinator proof: during detached hydration
 * the original members already exist, while their cells are protected walls. */
export function collectSurvivalCompound(runtime, table, entity) {
  let kind;
  if (nativeType(runtime, '巨人怪物', entity) || nativeType(runtime, '巨人部位', entity)) kind = 'giant';
  else if (nativeType(runtime, '蜈蚣怪物', entity) || nativeType(runtime, '蜈蚣部位', entity))
    kind = 'centipede';
  else return null;
  const state = runtime.state,
    world = state.world,
    dungeon = world.地牢,
    size = world.地牢大小,
    names = kind === 'giant' ? ['巨人怪物', '巨人部位'] : ['蜈蚣怪物', '蜈蚣部位'],
    entries = names.map((name) => nativeEntry(runtime, table, name)),
    head = Object.getPrototypeOf(entity) === entries[0].prototype ? entity : own(entity, '主体'),
    children = own(head, kind === 'giant' ? '部位列表' : '身体部位');
  requireValue(
    !runtime.disposed && coordinate(size - 1, 512) && nativeArray(children, size * size - 1),
    'native floor or body is missing',
  );
  const members = [head, ...children].map((member, index) =>
    Object.freeze({
      entity: member,
      x: own(member, 'x'),
      y: own(member, 'y'),
      partIndex: kind === 'giant' && index > 0 ? index - 1 : null,
    }),
  );
  requireValue(
    members.some((member) => member.entity === entity),
    'touched part is not in its head body list',
  );
  const indexes = rosterIndex(world.所有怪物),
    entities = validateClosure(runtime, kind, head, members, indexes, size, entries),
    cells = members.map((member) => {
      const row = dungeon[member.y],
        cell = row?.[member.x];
      requireValue(
        cell &&
          Object.getPrototypeOf(cell) === table.Cell?.prototype &&
          own(cell, 'x') === member.x &&
          own(cell, 'y') === member.y,
        'footprint is not complete native floor geometry',
      );
      return { row, cell };
    }),
    pins = members.map((member) => {
      const status = world.怪物状态表.get(member.entity);
      return Object.freeze({
        entity: member.entity,
        values: Object.freeze(valuesOf(member.entity, memberFields)),
        status,
        statusValues: status ? Object.freeze(valuesOf(status, statusFields)) : null,
      });
    });
  const group = Object.freeze({
    runtime,
    kind,
    head,
    members: Object.freeze(members),
    entities,
    pins: Object.freeze(pins),
  });
  proofs.set(group, {
    table,
    state,
    world,
    dungeon,
    size,
    floor: world.当前层数,
    statuses: world.怪物状态表,
    entries,
    cells,
    pins,
    indexes,
    prototypePins: entries.map(prototypePin),
    memberMap: new Map(members.map((member) => [member.entity, member])),
    children,
    offsets: kind === 'giant' ? own(head, '部位偏移') : null,
    covered: kind === 'giant' ? own(head, '覆盖的单元格状态') : null,
    coveredSlots: kind === 'giant' ? [...own(head, '覆盖的单元格状态')] : null,
    coveredValues: kind === 'giant' ? coveredTypes(runtime, head) : null,
  });
  requireValue(survivalCompoundCurrent(runtime, table, group), 'new component proof is already stale');
  return group;
}

export function survivalCompoundCurrent(runtime, table, group) {
  try {
    const proof = proofs.get(group);
    if (
      !proof ||
      proof.table !== table ||
      group.runtime !== runtime ||
      runtime.disposed ||
      runtime.state !== proof.state ||
      runtime.state.world !== proof.world ||
      proof.world.地牢 !== proof.dungeon ||
      proof.world.地牢大小 !== proof.size ||
      proof.world.当前层数 !== proof.floor ||
      proof.world.怪物状态表 !== proof.statuses
    )
      return false;
    if (!proof.entries.every((entry) => nativeEntry(runtime, table, entry.name) === entry)) return false;
    if (
      !proof.prototypePins.every((pin) => sameDescriptors(pin.entry.prototype, pin.fields)) ||
      own(group.head, group.kind === 'giant' ? '部位列表' : '身体部位') !== proof.children
    )
      return false;
    const indexes = rosterIndex(proof.world.所有怪物),
      entities = validateClosure(
        runtime,
        group.kind,
        group.head,
        group.members,
        indexes,
        proof.size,
        proof.entries,
      );
    if (group.entities.size !== entities.size || [...entities].some((entity) => !group.entities.has(entity)))
      return false;
    if (
      group.kind === 'giant' &&
      (own(group.head, '部位偏移') !== proof.offsets ||
        own(group.head, '覆盖的单元格状态') !== proof.covered ||
        !proof.covered.every((value, index) => value === proof.coveredSlots[index]) ||
        !coveredTypes(runtime, group.head).every((value, index) => value === proof.coveredValues[index]))
    )
      return false;
    const wall = runtime.data.单元格类型.墙壁;
    if (
      !group.members.every((member, index) => {
        const { row, cell } = proof.cells[index],
          pin = proof.pins[index],
          occupant = own(cell, '关联怪物');
        // A native item may overlay an occupied monster cell. Do not assume that
        // its original type was "monster"; the journal preserves the actual type.
        const attached = occupant === member.entity,
          reserved =
            occupant === null &&
            own(cell, '关联物品') === null &&
            own(cell, '类型') === wall &&
            own(cell, '背景类型') === wall;
        return (
          proof.dungeon[member.y] === row &&
          row[member.x] === cell &&
          own(cell, 'x') === member.x &&
          own(cell, 'y') === member.y &&
          (attached || reserved) &&
          valuesCurrent(member.entity, memberFields, pin.values) &&
          proof.statuses.get(member.entity) === pin.status &&
          (!pin.status || valuesCurrent(pin.status, statusFields, pin.statusValues))
        );
      })
    )
      return false;
    proof.indexes = indexes;
    return true;
  } catch {
    return false;
  }
}

/** A reference is a projection only. The coordinator proves the whole group
 * once before projecting its many backup cells; do not rescan a long chain for
 * every cell. Replaced/shifted roster indexes are reproved before reuse. */
export function survivalCompoundMemberRef(runtime, group, entity) {
  const proof = requireValue(proofs.get(group), 'group has no native proof');
  requireValue(
    group.runtime === runtime &&
      runtime.state === proof.state &&
      runtime.state.world === proof.world &&
      proof.world.地牢 === proof.dungeon,
    'member reference belongs to an expired world',
  );
  const member = requireValue(proof.memberMap.get(entity), 'reference is not a group member'),
    roster = proof.world.所有怪物;
  let indexes = proof.indexes;
  const indexed = member.partIndex === null ? entity : group.head;
  if (
    indexes.roster !== roster ||
    indexes.length !== roster.length ||
    roster[indexes.indexes.get(indexed)] !== indexed
  )
    indexes = proof.indexes = rosterIndex(roster);
  requireValue(indexes.counts.get(indexed) === 1, 'member reference lost its unique native index');
  if (member.partIndex !== null) {
    requireValue(
      !indexes.counts.has(entity) &&
        own(entity, '主体') === group.head &&
        proof.children[member.partIndex] === entity,
      'giant child reference became a roster alias',
    );
    return {
      monsterIndex: null,
      giantPart: { headIndex: indexes.indexes.get(group.head), partIndex: member.partIndex },
    };
  }
  return { monsterIndex: indexes.indexes.get(entity), giantPart: null };
}

export function snapshotSurvivalCompound(runtime, group) {
  const proof = requireValue(proofs.get(group), 'snapshot group has no native proof');
  requireValue(survivalCompoundCurrent(runtime, proof.table, group), 'snapshot component is not current');
  const headIndex = proof.indexes.indexes.get(group.head),
    members = group.members.map((member) => ({
      ...survivalCompoundMemberRef(runtime, group, member.entity),
      x: member.x,
      y: member.y,
      ...(group.kind === 'centipede'
        ? {
            previousX: own(member.entity, '前置X'),
            previousY: own(member.entity, '前置Y'),
          }
        : {}),
    }));
  return group.kind === 'giant'
    ? { kind: 'giant', headIndex, coveredTypes: coveredTypes(runtime, group.head), members }
    : { kind: 'centipede', headIndex, split: own(group.head, '是分裂体'), members };
}

function nativeRosterEntity(runtime, floor, index) {
  requireValue(
    Number.isSafeInteger(index) && index >= 0 && index < floor.所有怪物.length,
    'monster index is outside its floor',
  );
  const entity = own(floor.所有怪物, index),
    prototype = entity && Object.getPrototypeOf(entity),
    Type = own(prototype, 'constructor'),
    Monster = own(runtime.types, '怪物');
  requireValue(
    typeof Monster === 'function' &&
      (prototype === Monster.prototype ||
        Object.prototype.isPrototypeOf.call(Monster.prototype, prototype)) &&
      ((typeof Type === 'function' &&
        own(Type, 'prototype') === prototype &&
        own(runtime.types, own(Type, 'name')) === Type) ||
        Object.values(Object.getOwnPropertyDescriptors(runtime.types)).some(
          (field) => typeof field.value === 'function' && own(field.value, 'prototype') === prototype,
        )),
    'reference is not an exact registered native monster',
  );
  return entity;
}

export function resolveSurvivalCompoundRef(runtime, floor, backup) {
  // Full density/uniqueness is proved once by the group/floor reader. A single
  // reference checks its actual indexed native object without an O(body^2)
  // rescan while projecting/restoring every cell of a long component.
  requireValue(
    floor &&
      Array.isArray(floor.所有怪物) &&
      Object.getPrototypeOf(floor.所有怪物) === Array.prototype &&
      floor.所有怪物.length <= 512 * 512,
    'reference floor has no native roster',
  );
  const index = own(backup, 'monsterIndex'),
    part = own(backup, 'giantPart'),
    hasPosition = Object.hasOwn(backup, 'x') || Object.hasOwn(backup, 'y');
  if (part == null) {
    if (index === null) return null;
    const entity = nativeRosterEntity(runtime, floor, index);
    requireValue(
      !hasPosition || (own(entity, 'x') === own(backup, 'x') && own(entity, 'y') === own(backup, 'y')),
      'ordinary member reference coordinates changed',
    );
    return entity;
  }
  requireValue(
    index === null &&
      shape(part, ['headIndex', 'partIndex']) &&
      Number.isSafeInteger(own(part, 'partIndex')) &&
      own(part, 'partIndex') >= 0 &&
      own(part, 'partIndex') < 3,
    'giant child reference is not its separate ordinal domain',
  );
  const head = nativeRosterEntity(runtime, floor, own(part, 'headIndex')),
    ordinal = own(part, 'partIndex'),
    children = own(head, '部位列表'),
    offsets = own(head, '部位偏移'),
    entity = own(children, ordinal),
    offset = own(offsets, ordinal);
  requireValue(
    nativeType(runtime, '巨人怪物', head) &&
      nativeArray(children, 3) &&
      children.length === 3 &&
      nativeArray(offsets, 3) &&
      offsets.length === 3 &&
      nativeType(runtime, '巨人部位', entity) &&
      own(entity, '主体') === head &&
      !floor.所有怪物.includes(entity) &&
      own(offset, 'dx') === giantOffsets[ordinal].dx &&
      own(offset, 'dy') === giantOffsets[ordinal].dy &&
      own(entity, 'x') === own(head, 'x') + giantOffsets[ordinal].dx &&
      own(entity, 'y') === own(head, 'y') + giantOffsets[ordinal].dy &&
      (!hasPosition || (own(entity, 'x') === own(backup, 'x') && own(entity, 'y') === own(backup, 'y'))),
    'giant child reference lost its actual head-owned object or coordinate',
  );
  return entity;
}

/** This is strictly detached hydration: rebind saved scalar state on objects
 * already decoded by the native codec, never place, construct, split or roll. */
export function restoreSurvivalCompoundState(runtime, floor, savedGroup) {
  requireValue(
    isPreparingNetworkState(runtime) &&
      !runtime.disposed &&
      floor?.地牢数组 === runtime.state.world.地牢 &&
      floor.所有怪物 === runtime.state.world.所有怪物,
    'compound state may only hydrate the detached native candidate',
  );
  const kind = own(savedGroup, 'kind'),
    expectedKeys =
      kind === 'giant'
        ? ['kind', 'headIndex', 'coveredTypes', 'members']
        : ['kind', 'headIndex', 'split', 'members'];
  requireValue(
    ['giant', 'centipede'].includes(kind) && shape(savedGroup, expectedKeys),
    'saved group shape is not a native compound',
  );
  const size = runtime.state.world.地牢大小,
    savedMembers = own(savedGroup, 'members'),
    head = nativeRosterEntity(runtime, floor, own(savedGroup, 'headIndex')),
    children = own(head, kind === 'giant' ? '部位列表' : '身体部位');
  requireValue(
    nativeType(runtime, kind === 'giant' ? '巨人怪物' : '蜈蚣怪物', head) &&
      nativeArray(savedMembers, size * size) &&
      nativeArray(children, size * size - 1) &&
      savedMembers.length === children.length + 1 &&
      (kind !== 'giant' || savedMembers.length === 4),
    'saved group is not its complete already-decoded native body',
  );
  const members = savedMembers.map((member, index) => {
    requireValue(
      shape(
        member,
        kind === 'giant'
          ? ['monsterIndex', 'giantPart', 'x', 'y']
          : ['monsterIndex', 'giantPart', 'x', 'y', 'previousX', 'previousY'],
      ),
      'saved member shape changed',
    );
    const entity = resolveSurvivalCompoundRef(runtime, floor, member);
    requireValue(
      entity === (index === 0 ? head : children[index - 1]) &&
        nativeType(
          runtime,
          index === 0
            ? kind === 'giant'
              ? '巨人怪物'
              : '蜈蚣怪物'
            : kind === 'giant'
              ? '巨人部位'
              : '蜈蚣部位',
          entity,
        ) &&
        coordinate(own(member, 'x'), size) &&
        coordinate(own(member, 'y'), size),
      'saved body order or coordinates changed',
    );
    if (kind === 'centipede')
      requireValue(
        own(member, 'giantPart') === null &&
          previousCoordinate(own(member, 'previousX'), size) &&
          previousCoordinate(own(member, 'previousY'), size) &&
          (index === 0 ||
            (own(entity, '主体') === head &&
              own(entity, '跟随') === (index === 1 ? head : children[index - 2]))),
        'saved centipede previous position or complete chain is invalid',
      );
    return { entity, saved: member };
  });
  requireValue(
    new Set(members.map((member) => member.entity)).size === members.length &&
      new Set(members.map((member) => `${own(member.saved, 'x')}:${own(member.saved, 'y')}`)).size ===
        members.length,
    'saved footprint duplicated a member or a cell',
  );
  validateClosure(
    runtime,
    kind,
    head,
    members.map(({ entity }, index) => ({
      entity,
      x: own(entity, 'x'),
      y: own(entity, 'y'),
      partIndex: kind === 'giant' && index > 0 ? index - 1 : null,
    })),
    rosterIndex(floor.所有怪物),
    size,
    [
      { prototype: runtime.types[kind === 'giant' ? '巨人怪物' : '蜈蚣怪物'].prototype },
      { prototype: runtime.types[kind === 'giant' ? '巨人部位' : '蜈蚣部位'].prototype },
    ],
  );
  if (kind === 'giant') {
    const types = own(savedGroup, 'coveredTypes'),
      values = Object.values(runtime.data.单元格类型);
    requireValue(
      nativeArray(types, 4) &&
        types.length === 4 &&
        types.every((value) => value === null || values.includes(value)),
      'saved giant underlying types changed',
    );
    head.覆盖的单元格状态 = types.map((value) => (value === null ? null : { 类型: value }));
  } else {
    requireValue(
      typeof own(savedGroup, 'split') === 'boolean' && own(head, '长度') === members.length,
      'saved centipede split identity or length changed',
    );
    head.是分裂体 = own(savedGroup, 'split');
    for (const { entity, saved } of members) {
      entity.前置X = own(saved, 'previousX');
      entity.前置Y = own(saved, 'previousY');
    }
  }
  return head;
}

export function isLivingSurvivalCompoundMember(runtime, table, entity, group) {
  try {
    const proof = proofs.get(group),
      member = proof?.memberMap.get(entity);
    if (
      !proof ||
      proof.table !== table ||
      group.runtime !== runtime ||
      !member ||
      runtime.disposed ||
      runtime.state !== proof.state ||
      runtime.state.world !== proof.world ||
      proof.world.地牢 !== proof.dungeon ||
      proof.world.当前层数 !== proof.floor ||
      !proof.prototypePins.every((pin) => sameDescriptors(pin.entry.prototype, pin.fields))
    )
      return false;
    const entry = nativeEntry(runtime, table, member.partIndex === null ? proof.entries[0].name : '巨人部位');
    // Centipede body members also have a null partIndex, but their own native
    // prototype and health are independent from the head.
    if (group.kind === 'centipede') {
      const expected = entity === group.head ? proof.entries[0] : proof.entries[1];
      nativeEntry(runtime, table, expected.name);
      return (
        Object.getPrototypeOf(entity) === expected.prototype &&
        !isRetiredMonsterWork(runtime, entity) &&
        own(entity, '当前生命值') > 0 &&
        proof.world.所有怪物.filter((value) => value === entity).length === 1 &&
        (entity === group.head || own(entity, '主体') === group.head)
      );
    }
    if (member.partIndex === null)
      return (
        Object.getPrototypeOf(entity) === entry.prototype &&
        !isRetiredMonsterWork(runtime, entity) &&
        own(entity, '当前生命值') > 0 &&
        proof.world.所有怪物.filter((value) => value === entity).length === 1
      );
    const health = Object.getOwnPropertyDescriptor(entry.prototype, '当前生命值');
    return (
      Object.getPrototypeOf(entity) === entry.prototype &&
      typeof health?.get === 'function' &&
      typeof health?.set === 'function' &&
      Object.getOwnPropertyDescriptor(entity, '当前生命值') === undefined &&
      own(entity, '主体') === group.head &&
      proof.children[member.partIndex] === entity &&
      !isRetiredMonsterWork(runtime, entity) &&
      !isRetiredMonsterWork(runtime, group.head) &&
      own(group.head, '当前生命值') > 0 &&
      !proof.world.所有怪物.includes(entity) &&
      proof.world.所有怪物.filter((value) => value === group.head).length === 1
    );
  } catch {
    return false;
  }
}
