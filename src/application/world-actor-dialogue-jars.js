import { assertWorldActorDialogueGrantCollecting } from './world-actor-dialogue-grants.js';
import { getItemOwner } from '../features/items/ownership.js';

// Retired parents keep a weak tombstone: their old native break method must not regain the
// ordinary registry fallback. Copies/world jars that never entered this path remain ordinary.
const parents = new WeakMap();
const nativeTables = new WeakMap();
const retiredNoopPorts = Object.freeze({});
const ownValue = (value, key) => {
  const descriptor = value && Object.getOwnPropertyDescriptor(value, key);
  return descriptor && Object.hasOwn(descriptor, 'value') ? descriptor.value : undefined;
};
const inherits = (prototype, parent) =>
  Boolean(parent && (prototype === parent || Object.prototype.isPrototypeOf.call(parent, prototype)));
const mapGet = Map.prototype.get;

function captureTypes(runtime) {
  const captured = nativeTables.get(runtime);
  if (captured) return captured;
  const types = runtime.types;
  const Item = ownValue(types, '物品');
  const Monster = ownValue(types, '怪物');
  const itemPrototype = ownValue(Item, 'prototype');
  const monsterPrototype = ownValue(Monster, 'prototype');
  if (typeof Item !== 'function' || !itemPrototype)
    throw new TypeError('Dialogue jar requires initialized native item types');
  const entries = new Map();
  for (const [name, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(types))) {
    const Type = descriptor.value;
    const prototype = ownValue(Type, 'prototype');
    if (typeof Type !== 'function' || !prototype) continue;
    const kind = inherits(prototype, itemPrototype)
      ? 'item'
      : inherits(prototype, monsterPrototype)
        ? 'monster'
        : null;
    // Jar contents are world releases, not backpack grants: retain native terrain/trap types.
    if (kind) entries.set(name, { Type, prototype, parent: Object.getPrototypeOf(prototype), kind });
  }
  const native = { types, Item, Monster, itemPrototype, monsterPrototype, entries };
  nativeTables.set(runtime, native);
  return native;
}

function entryFor(runtime, native, name) {
  const entry = typeof name === 'string' ? native.entries.get(name) : null;
  return entry &&
    runtime.types === native.types &&
    ownValue(runtime.types, '物品') === native.Item &&
    ownValue(runtime.types, '怪物') === native.Monster &&
    ownValue(native.Item, 'prototype') === native.itemPrototype &&
    ownValue(native.Monster, 'prototype') === native.monsterPrototype &&
    ownValue(runtime.types, name) === entry.Type &&
    ownValue(entry.Type, 'prototype') === entry.prototype &&
    Object.getPrototypeOf(entry.prototype) === entry.parent &&
    inherits(entry.prototype, entry.kind === 'item' ? native.itemPrototype : native.monsterPrototype)
    ? entry
    : null;
}

function current(record) {
  if (record.phase !== 'collecting') throw new TypeError('Dialogue jar collection has retired');
  assertWorldActorDialogueGrantCollecting(record.runtime, record.actor, record.parentJar);
  record.check();
  const { scope, runtime, actor, parentJar } = record;
  if (
    scope.runtime !== runtime ||
    scope.actor !== actor ||
    scope.action !== record.action ||
    scope.world !== runtime.state.world ||
    scope.dungeon !== scope.world.地牢 ||
    scope.data !== runtime.data ||
    parentJar.自定义数据 !== record.data ||
    Object.getPrototypeOf(record.data) !== Map.prototype ||
    record.data.get !== mapGet ||
    entryFor(runtime, record.native, record.action.itemClass) !== record.parentType ||
    Object.getPrototypeOf(parentJar) !== record.parentType.prototype
  )
    throw new TypeError('Dialogue jar source or host step changed');
  return record;
}

function guarded(record, action) {
  return (...args) => {
    current(record);
    const result = Reflect.apply(action, undefined, args);
    current(record);
    return result;
  };
}

function createPorts(record, base) {
  const world = {};
  for (const name of ['dungeon', 'dungeonSize', 'monsterPool', 'itemPool'])
    Object.defineProperty(world, name, {
      enumerable: true,
      get: () => (current(record), base.world[name]),
    });
  const data = {};
  for (const name of ['itemCellType', 'colorPalette', 'activeMonsterState'])
    Object.defineProperty(data, name, {
      enumerable: true,
      get: () => (current(record), base.data[name]),
    });

  function constructorFor(name) {
    current(record);
    const storedName = mapGet.call(record.data, '内容物类名');
    const storedKind = mapGet.call(record.data, '内容物类型') === '怪物' ? 'monster' : 'item';
    const entry = entryFor(record.runtime, record.native, name);
    if (name !== storedName || !entry || entry.kind !== storedKind) return undefined;
    if (record.constructor) {
      if (record.constructor.name !== name || record.constructor.entry !== entry)
        throw new TypeError('Dialogue jar has already selected its native content');
      return record.constructor.wrapper;
    }
    const configuration = mapGet.call(record.data, '内容物配置');
    let used = false;
    function NativeDialogueJarContent() {
      current(record);
      if (
        new.target !== NativeDialogueJarContent ||
        used ||
        entryFor(record.runtime, record.native, name) !== entry ||
        mapGet.call(record.data, '内容物类名') !== name ||
        mapGet.call(record.data, '内容物配置') !== configuration ||
        (mapGet.call(record.data, '内容物类型') === '怪物' ? 'monster' : 'item') !== storedKind
      )
        throw new TypeError('Jar content constructor belongs to one native host release');
      used = true;
      // Only this native parent's own data supplies config. Keep the original null birth
      // coordinates, then let the native jar's placement policy acquire its actual position.
      const content = Reflect.construct(entry.Type, [
        { ...record.cloneConfiguration(configuration), x: null, y: null },
      ]);
      current(record);
      if (
        entryFor(record.runtime, record.native, name) !== entry ||
        Object.getPrototypeOf(content) !== entry.prototype ||
        content === record.parentJar ||
        getItemOwner(content)
      )
        throw new TypeError('Jar content must be a fresh native world entity');
      record.children.set(content, {
        entry,
        name,
        kind: storedKind,
        id: content.唯一标识,
        data: content.自定义数据,
        phase: 'draft',
      });
      return content;
    }
    record.constructor = { name, entry, wrapper: NativeDialogueJarContent };
    return NativeDialogueJarContent;
  }

  function place(kind, content, x, y) {
    current(record);
    const child = record.children.get(content);
    if (
      !child ||
      child.kind !== kind ||
      child.phase !== 'draft' ||
      child.placing ||
      entryFor(record.runtime, record.native, child.name) !== child.entry ||
      Object.getPrototypeOf(content) !== child.entry.prototype ||
      content.唯一标识 !== child.id ||
      content.自定义数据 !== child.data ||
      getItemOwner(content)
    )
      throw new TypeError('Jar placement requires this parent native child');
    if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y)) return false;
    const { scope, runtime, parentJar } = record;
    const world = scope.world;
    const dungeon = scope.dungeon;
    const cell = dungeon[y]?.[x];
    if (!cell) return false;
    child.placing = true;
    let result;
    let failure;
    try {
      result = Reflect.apply(
        kind === 'monster' ? base.placement.placeMonster : base.placement.placeItem,
        undefined,
        [content, x, y],
      );
    } catch (error) {
      failure = error;
    }
    const placed = Boolean(
      runtime.state.world === world &&
        world.地牢 === dungeon &&
        dungeon[y]?.[x] === cell &&
        cell[kind === 'monster' ? '关联怪物' : '关联物品'] === content &&
        content.x === x &&
        content.y === y,
    );
    if (placed) child.phase = 'placed';
    // Native jar fallback can try several cells. Failed attempts remain drafts; an actual
    // write consumes this child and is reported before any root guard, including on a throw.
    if (record.onContentPlaced) {
      try {
        record.onContentPlaced(
          scope,
          Object.freeze({ parentJar, content, kind, world, dungeon, cell, x, y, placed }),
        );
      } catch (error) {
        if (!failure) failure = error;
      }
    }
    child.placing = false;
    if (!result && placed && !failure) failure = new TypeError('Jar placement failed after native admission');
    if (failure) throw failure;
    current(record);
    return result;
  }

  const notify = (message, level) => {
    current(record);
    record.runtime.events.emit('actor:notification', { id: record.actor.id, message, level });
  };
  const presentation = () => void current(record);
  return Object.freeze({
    world: Object.freeze(world),
    data: Object.freeze(data),
    actor: Object.freeze({
      getInventoryCapability(selected) {
        current(record);
        if (selected !== record.actor) throw new TypeError('Jar collection received a foreign actor');
        const inventory = base.actor.getInventoryCapability(selected);
        return Object.freeze({
          has: guarded(
            record,
            (id) => id === record.parentJar.唯一标识 && record.actor.inventory.get(id) === record.parentJar,
          ),
          delete: guarded(record, (id) =>
            id === record.parentJar.唯一标识 && record.actor.inventory.get(id) === record.parentJar
              ? Reflect.apply(inventory.delete, undefined, [id])
              : false,
          ),
          refresh: guarded(record, inventory.refresh),
        });
      },
    }),
    random: guarded(record, base.random),
    spawning: Object.freeze({
      weightedRandomChoice: guarded(record, base.spawning.weightedRandomChoice),
    }),
    registry: Object.freeze({
      constructors: new Proxy(Object.freeze(Object.create(null)), {
        get: (_target, name) => constructorFor(name),
      }),
    }),
    placement: Object.freeze({
      isAvailable: guarded(record, base.placement.isAvailable),
      placeMonster: (content, x, y) => place('monster', content, x, y),
      placeItem: (content, x, y) => place('item', content, x, y),
    }),
    notifications: Object.freeze({ display: notify, addLog: notify }),
    effects: Object.freeze({ planCellEffects: presentation, draw: presentation }),
  });
}

/** Capture native provenance once, then lend only the selected fresh parent its collect phase. */
export function createWorldActorDialogueJarCollector(runtime) {
  const native = captureTypes(runtime);
  return (actor, parentJar, { scope, check, cloneConfiguration, onContentPlaced = null }, collect) => {
    if (typeof collect !== 'function') throw new TypeError('Dialogue jar collector is required');
    const parent = ['罐子', '空罐子']
      .map((name) => ({ name, entry: native.entries.get(name) }))
      .find(({ entry }) => entry && Object.getPrototypeOf(parentJar) === entry.prototype);
    if (!parent) return Reflect.apply(collect, undefined, []);
    if (entryFor(runtime, native, parent.name) !== parent.entry)
      throw new TypeError('Dialogue jar native provenance changed');
    if (
      typeof check !== 'function' ||
      typeof cloneConfiguration !== 'function' ||
      (onContentPlaced !== null && typeof onContentPlaced !== 'function') ||
      parents.has(parentJar)
    )
      throw new TypeError('Dialogue jar requires one fresh host collection');
    check();
    assertWorldActorDialogueGrantCollecting(runtime, actor, parentJar);
    const record = {
      runtime,
      actor,
      parentJar,
      parentType: parent.entry,
      native,
      scope,
      action: scope.action,
      check,
      cloneConfiguration,
      onContentPlaced,
      data: parentJar.自定义数据,
      children: new WeakMap(),
      phase: 'collecting',
      opened: false,
      constructor: null,
      ports: null,
    };
    parents.set(parentJar, record);
    try {
      current(record);
      return Reflect.apply(collect, undefined, []);
    } finally {
      record.phase = 'retired';
      // Old cached ports still close over this inert record, not new authority or a new step.
      for (const name of [
        'scope',
        'action',
        'check',
        'cloneConfiguration',
        'onContentPlaced',
        'native',
        'ports',
        'children',
        'constructor',
        'actor',
        'parentJar',
        'parentType',
      ])
        record[name] = null;
    }
  };
}

/** Only fresh dialogue collection overrides native jar ports; ordinary jars use their old path. */
export function resolveWorldActorDialogueJarPorts(runtime, parentJar, actor, base, opening = false) {
  const record = parents.get(parentJar);
  if (!record) return null;
  if (record.runtime !== runtime) throw new TypeError('Dialogue jar belongs to another runtime');
  if (
    opening &&
    record.phase === 'retired' &&
    ownValue(parentJar, '自定义数据') === record.data &&
    Object.getPrototypeOf(record.data) === Map.prototype &&
    record.data.get === mapGet &&
    mapGet.call(record.data, '已破碎')
  )
    // The native rule immediately returns for an already-broken jar. No registry, actor or
    // world capability is lent here; old cached callbacks still fail their retired guard.
    return retiredNoopPorts;
  current(record);
  if (opening && (actor !== record.actor || record.opened))
    throw new TypeError('Dialogue jar opening requires its single native collector');
  if (!record.ports) record.ports = createPorts(record, base);
  if (opening) record.opened = true;
  return record.ports;
}
