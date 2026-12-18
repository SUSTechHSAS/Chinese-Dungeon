import { restoreItem } from '../features/items/restoration.js';
import { restoreMonster } from '../persistence/monster-codec.js';
import { restoreCell } from '../features/persistence/cells.js';
import { restoreActorStatusEffect, restoreActorArmorCharge } from '../features/player/actor-status-effect.js';
import { decodeArmorCharges } from '../features/player/armor-charge-data.js';
import { getLocalStatusEffectPorts } from './player-status-effect.js';
import {
  restoreItemPresentation,
  restoreInvisibleGasTrapPresentation,
} from '../ui/items/restored-item-presentation.js';
import { isNetworkStatusRecord } from '../features/network/state-messages.js';
import {
  classifyStairPlaceholderIdentity,
  isNamedStairPlaceholderIdentity,
  customMapStairIdentity,
} from '../features/world/stair-placeholder-identity.js';

const namedStairIds = { has: isNamedStairPlaceholderIdentity };

/** Strict, single-identity decoding. Legacy codecs are reused only with explicit detached ports. */
export function createNetworkStateCodec(runtime, actor, state, initial = new Map()) {
  const instances = new Map(initial),
    records = new Map(),
    retained = new Map(),
    symbols = new Map(),
    decoded = new Set();
  const namedStairSources = new Map();
  const statusPorts = getLocalStatusEffectPorts(runtime);
  const fail = (...args) => {
    throw new TypeError(args.map((v) => v?.message ?? String(v)).join(' '));
  };
  const console = { log() {}, warn: fail, error: fail };
  const type = (name, Base) => {
    const Type = runtime.registry.constructors[name];
    if (typeof Type !== 'function' || (Type !== Base && !(Type.prototype instanceof Base)))
      throw new TypeError(`Unsupported network entity type: ${name}`);
    return Type;
  };
  function makeStatus(record, target = null, source = null, resolveChargeSource = null) {
    if (!isNetworkStatusRecord(record)) throw new TypeError('Invalid network status record');
    const charges = decodeArmorCharges(record, (id) => {
      if (!resolveChargeSource) throw new TypeError('Armor charge requires the private item graph');
      return resolveChargeSource(id);
    });
    if (charges !== null && target !== actor)
      throw new TypeError('Only player statuses can contain armor charges');
    const status = restoreActorStatusEffect(
      runtime.types.状态效果,
      actor,
      target,
      record,
      statusPorts,
      source,
    );
    if (charges !== null) restoreActorArmorCharge(status, charges);
    return status;
  }
  const types = {
    ...runtime.types,
    状态效果: function (类型, 颜色, 图标, 持续时间, 剩余回合, 来源, target, 强度) {
      const value = makeStatus({ 类型, 颜色, 图标, 持续时间, 剩余回合, 强度 }, target, 来源);
      state.world.怪物状态表.set(target, value);
      return value;
    },
  };
  const ports = {
    actor,
    types,
    data: runtime.data,
    world: state.world,
    render: state.render,
    constructors: runtime.registry.constructors,
    icons: state.render.图标映射,
    customLevel: state.game.是否是自定义关卡,
    console,
    effects: {
      getRandom: () => state.game.prng,
      getRestoreItem: () => decodeItem,
      getRestoreCell: () => decodeCell,
      getRestoreMonster: () => decodeMonster,
      getSwitchFloor: () => runtime.rules.floors.切换楼层,
    },
  };
  const itemPorts = {
    types: runtime.types,
    constructors: runtime.registry.constructors,
    console,
    now: () => 0,
    effects: {
      restorePresentation: (item) => restoreItemPresentation(item, ports),
      restoreTrapPresentation: (item) => restoreInvisibleGasTrapPresentation(item, ports),
    },
  };
  // Only a full/dirty floor decoder may qualify an original named placeholder.
  // It stays outside the shared true-item/inventory identity maps.
  function registerNativeStairSource(record, cell, x, y, floor, generationMode) {
    const configuration = record?.配置,
      size = ports.world.地牢大小,
      id = record?.唯一标识符串,
      kind = cell?.类型,
      identityKind = classifyStairPlaceholderIdentity(
        id,
        kind,
        floor,
        generationMode,
        ports.data.单元格类型.楼梯上楼,
        ports.data.单元格类型.楼梯下楼,
      );
    if (
      !namedStairIds.has(id) ||
      !identityKind ||
      identityKind === 'numeric' ||
      (identityKind === 'custom' && id !== customMapStairIdentity(kind, floor, x, y)) ||
      namedStairSources.has(id) ||
      ports.world.当前层数 !== floor ||
      ports.world.地牢生成方式 !== generationMode ||
      !Number.isSafeInteger(size) ||
      size < 1 ||
      size > 512 ||
      !Number.isSafeInteger(x) ||
      !Number.isSafeInteger(y) ||
      x < 0 ||
      y < 0 ||
      x >= size ||
      y >= size ||
      record.类名 !== 'Object' ||
      configuration?.类型 !== '楼梯' ||
      configuration.能否拾起 !== false ||
      configuration.是否正常物品 !== false ||
      configuration.已装备 !== false ||
      configuration.装备槽位 !== null ||
      !configuration.数据 ||
      typeof configuration.数据 !== 'object' ||
      Array.isArray(configuration.数据) ||
      Object.keys(configuration.数据).length !== 0 ||
      configuration.x !== x ||
      configuration.y !== y ||
      cell.关联物品标识 !== id ||
      cell.关联物品图标 !== configuration.图标 ||
      instances.has(id) ||
      retained.has(id) ||
      records.has(id)
    )
      throw new TypeError('A named native stair requires one qualified mode/direction floor source');
    namedStairSources.set(id, {
      record,
      cell,
      x,
      y,
      size,
      id,
      kind,
      floor,
      generationMode,
      world: ports.world,
      recordKey: JSON.stringify(record),
      cellKey: JSON.stringify(cell),
      used: false,
    });
  }
  function registerMazeStairSource(record, cell, x, y, floor) {
    return registerNativeStairSource(record, cell, x, y, floor, ports.world.地牢生成方式);
  }
  function retainKnownItem(record, item) {
    const id = record?.唯一标识符串;
    if (!record || namedStairIds.has(id) || instances.get(id) !== item || retained.has(id))
      throw new TypeError('A retained network item must be its exact initial instance');
    const Type = type(record.类名, runtime.types.物品);
    const fields = Object.getOwnPropertyDescriptors(item);
    if (
      Object.getPrototypeOf(item) !== Type.prototype ||
      !['唯一标识', 'x', 'y'].every((key) => Object.hasOwn(fields[key] ?? {}, 'value')) ||
      String(fields.唯一标识.value) !== id ||
      !Number.isSafeInteger(fields.x.value) ||
      !Number.isSafeInteger(fields.y.value)
    )
      throw new TypeError('Invalid retained network item identity or coordinates');
    const serialized = JSON.stringify(record);
    if (records.has(id) && records.get(id) !== serialized)
      throw new TypeError('Conflicting retained network item record');
    records.set(id, serialized);
    retained.set(id, { item, x: fields.x.value, y: fields.y.value });
    return item;
  }
  // A compact monster slot can keep its unplaced loot. Register its record in the
  // same identity map so another reference in this update resolves to that item.
  function retainMonsterDrop(record, item) {
    const id = record.唯一标识符串;
    if (
      !item ||
      instances.get(id) !== item ||
      item.x !== null ||
      item.y !== null ||
      record.配置.x != null ||
      record.配置.y != null ||
      item.自定义数据?.has('库存') ||
      item.自定义数据?.has('装备') ||
      records.has(id)
    )
      return false;
    records.set(id, record);
    retained.set(id, { item, x: null, y: null });
    return true;
  }
  function decodeItem(record) {
    if (!record) throw new TypeError('Missing network item record');
    if (namedStairIds.has(record.唯一标识符串))
      throw new TypeError('A named native stair source cannot enter a true-item identity map');
    const stair = record.类名 === 'Object' && record.配置?.类型 === '楼梯';
    if (!stair) type(record.类名, runtime.types.物品);
    const id = record.唯一标识符串;
    if (typeof id !== 'string' || !id.startsWith('Symbol(') || !id.endsWith(')'))
      throw new TypeError('Invalid network item identity');
    const existingRecord = records.get(id);
    if (existingRecord !== undefined) {
      const serialized = typeof existingRecord === 'string' ? existingRecord : JSON.stringify(existingRecord);
      if (existingRecord !== record && serialized !== JSON.stringify(record))
        throw new TypeError(`Conflicting network item records: ${id}`);
      return instances.get(id);
    }
    const previous = instances.get(id);
    if (previous && !stair && previous.constructor !== runtime.registry.constructors[record.类名])
      throw new TypeError(`Network item identity changed type: ${id}`);
    records.set(id, JSON.stringify(record));
    const prepared = structuredClone(record);
    // Restoring does not generate merchant stock, deploy centipedes or run other placement rules.
    prepared.配置.库存物品 = true;
    prepared.配置.玩家放置 = true;
    let item;
    if (stair) {
      const kind = [ports.data.单元格类型.楼梯下楼, ports.data.单元格类型.楼梯上楼].find(
        (value) => id === `Symbol(楼梯_${value})`,
      );
      if (kind === undefined) throw new TypeError('Invalid network stair identity');
      item = decodeCell(
        { 类型: kind, 关联物品图标: record.配置.图标 },
        record.配置.x,
        record.配置.y,
      ).关联物品;
      item.x = record.配置.x;
      item.y = record.配置.y;
    } else item = restoreItem(itemPorts, prepared, symbols);
    if (!item) throw new TypeError(`Unable to decode network item: ${id}`);
    instances.set(id, item);
    decoded.add(item);
    return item;
  }
  function decodeMonster(record, _instances, indexes = new Map()) {
    type(record.类名, runtime.types.怪物);
    // The constructor receives mutable configuration. Drops clone their own configuration
    // when decoded, and status restoration only reads the original scalar fields.
    const configuration = structuredClone(record.配置);
    configuration.玩家放置 = true;
    const prepared = { ...record, 配置: configuration };
    const monster = restoreMonster(ports, prepared, instances, indexes);
    if (!monster) throw new TypeError(`Unable to decode network monster: ${record.类名}`);
    return monster;
  }
  function decodeCell(record, x, y, all = instances, indexes = new Map(), doors = new Map()) {
    if (namedStairIds.has(record?.关联物品标识)) {
      const id = record.关联物品标识,
        source = namedStairSources.get(id);
      if (
        !source ||
        source.used ||
        record !== source.cell ||
        x !== source.x ||
        y !== source.y ||
        state.world !== source.world ||
        ports.world.当前层数 !== source.floor ||
        ports.world.地牢生成方式 !== source.generationMode ||
        ports.world.地牢大小 !== source.size ||
        record.类型 !== source.kind ||
        JSON.stringify(source.record) !== source.recordKey ||
        JSON.stringify(record) !== source.cellKey ||
        all.has(id) ||
        instances.has(id) ||
        retained.has(id)
      )
        throw new TypeError('Named native stair cell does not match its qualified source');
      source.used = true;
      const cell = restoreCell({ ...record, 关联物品标识: null }, x, y, all, indexes, doors, ports);
      const stairs = cell.关联物品;
      if (cell.类型 !== source.kind || Object.getPrototypeOf(stairs ?? {}) !== Object.prototype)
        throw new TypeError('Named native stair restoration did not produce a floor placeholder');
      stairs.唯一标识 = Symbol.for(id.slice(7, -1));
      stairs.x = source.x;
      stairs.y = source.y;
      stairs.使用 = () => false;
      stairs.当被收集 = () => false;
      stairs.可堆叠于 = () => false;
      return cell;
    }
    const pinned = retained.get(record?.关联物品标识);
    if (pinned) {
      if (x !== pinned.x || y !== pinned.y || all.get(record.关联物品标识) !== pinned.item)
        throw new TypeError('A retained network item cannot be relocated during preparation');
      // restoreCell normally assigns item.x/y. For a published retained instance
      // decode only the detached cell, then attach the old item without any write.
      const cell = restoreCell({ ...record, 关联物品标识: null }, x, y, all, indexes, doors, ports);
      if (cell.关联物品 !== null)
        throw new TypeError('A retained network item cannot replace a native stair');
      cell.关联物品 = pinned.item;
      return cell;
    }
    return restoreCell(record, x, y, all, indexes, doors, ports);
  }
  return {
    ports,
    instances,
    symbols,
    decoded,
    retainKnownItem,
    retainMonsterDrop,
    registerNativeStairSource,
    registerMazeStairSource,
    decodeItem,
    decodeMonster,
    decodeCell,
    makeStatus,
  };
}
