import { ActorDirectory } from '../core/player-directory.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor, itemDomainsFor, playerBodies } from './actor-rules.js';
import { bindItemContext, getItemOwner, releaseItemContext } from '../features/items/ownership.js';
import { findNearbyPlacement } from '../world/nearby-placement.js';
import { getLocalItemLifecycleDomain } from './item-lifecycle.js';
import { getLocalStatusEffectPorts } from './player-status-effect.js';
import { createInventoryBombWorldEffects, discardTorchWorldEffect } from './world-actor-fire-effects.js';
import { getWorldActorProjectileContext } from './world-actor-projectiles.js';

const lives = new WeakMap(),
  busy = new WeakMap(),
  records = new WeakMap(),
  byContext = new WeakMap();
const gamblerClaims = new WeakSet();
export const isWorldBombBusy = (runtime) => (busy.get(runtime) ?? 0) > 0;

function validData(runtime, item, world) {
  const data = item.自定义数据;
  if (
    !(data instanceof Map) ||
    Object.getPrototypeOf(data) !== Map.prototype ||
    !Number.isSafeInteger(data.get('爆炸时间')) ||
    data.get('爆炸时间') < 0 ||
    !Number.isFinite(data.get('伤害')) ||
    data.get('伤害') < 0 ||
    !Number.isFinite(item.爆炸范围) ||
    item.爆炸范围 < 0 ||
    item.爆炸范围 > world.地牢大小 * 2
  )
    return false;
  const named = runtime.registry?.constructors?.[data.get('药水名称')];
  const potion =
    typeof named === 'function' &&
    typeof runtime.types.药水类 === 'function' &&
    (named === runtime.types.药水类 || named.prototype instanceof runtime.types.药水类);
  if (
    Object.getPrototypeOf(item) === runtime.types.药水弹?.prototype &&
    (potion ||
      ['治疗', '腐蚀', '狂暴', '隐身', '抗火', '中毒', '冻结', '失明'].includes(data.get('药水效果')))
  )
    return (
      Number.isSafeInteger(data.get('药水持续')) &&
      data.get('药水持续') >= 0 &&
      Number.isSafeInteger(data.get('药水强度')) &&
      data.get('药水强度') >= 0
    );
  return true;
}

/** Only the two native prototypes/methods, not an arbitrary subclass or overridden callback. */
export function nativeInventoryBombKind(runtime, item) {
  const base = runtime.types.物品?.prototype,
    bomb = runtime.types.炸弹?.prototype;
  if (
    !item ||
    !base ||
    !bomb ||
    item.使用 !== bomb.使用 ||
    item.更新倒计时 !== bomb.更新倒计时 ||
    item.安全销毁 !== base.安全销毁 ||
    item.取消装备 !== base.取消装备
  )
    return null;
  return (
    ['炸弹', '药水弹'].find((name) => {
      const prototype = runtime.types[name]?.prototype;
      return prototype && Object.getPrototypeOf(item) === prototype && item.触发爆炸 === prototype.触发爆炸;
    }) ?? null
  );
}

function life(runtime) {
  if (!lives.has(runtime)) {
    const state = { active: true };
    lives.set(runtime, state);
    runtime.onDispose?.(() => {
      state.active = false;
    });
  }
  return lives.get(runtime);
}
function runBusy(runtime, operation) {
  busy.set(runtime, (busy.get(runtime) ?? 0) + 1);
  try {
    return operation();
  } finally {
    busy.set(runtime, busy.get(runtime) - 1);
  }
}
export { runBusy as withWorldBombExecution };

function notice(runtime, actor, message, level = '警告') {
  try {
    if (actor === getLocalActor(runtime)) runtime.rules.notifications.显示通知.call(void 0, message, level);
    else runtime.events?.emit?.('actor:notification', { id: actor.id, message, level });
  } catch (error) {
    runtime.platform.console?.warn?.('Bomb notification failed', error);
  }
}
function registerSource(runtime, context, bomb, origin = null) {
  if (!nativeInventoryBombKind(runtime, bomb)) return;
  if (records.has(bomb)) throw new TypeError('Bomb source already has an execution lifetime');
  const record = {
    runtime,
    context,
    bomb,
    data: bomb.自定义数据,
    x: origin?.x ?? bomb.x,
    y: origin?.y ?? bomb.y,
    origin,
    pending: origin !== null,
    detached: false,
    depth: 0,
    retired: false,
  };
  records.set(bomb, record);
  if (!byContext.has(context)) byContext.set(context, new Set());
  byContext.get(context).add(record);
  return record;
}
function retire(record, bomb) {
  record.retired = true;
  // Keep a disarmed, collectible bomb; remove only our exact old world object otherwise.
  const cell = record.context.dungeon[record.y]?.[record.x];
  if (!bomb.能否拾起 && cell?.关联物品 === bomb) {
    cell.关联物品 = null;
    if (cell.类型 === record.runtime.data.单元格类型.物品) cell.类型 = null;
  }
  discardTorchWorldEffect(record.context, bomb);
  if (!record.depth) byContext.get(record.context)?.delete(record);
}

/** A frost-disarmed native bomb is ordinary collectible content, not an armed pending effect. */
export function isCollectibleRetiredInventoryBomb(runtime, item) {
  const record = records.get(item);
  return (
    record?.runtime === runtime &&
    nativeInventoryBombKind(runtime, item) &&
    item.能否拾起 === true &&
    !runtime.state.world.所有计时器.includes(item)
  );
}

function gamblerSourceCurrent(record) {
  const { bomb, origin, data } = record;
  if (!origin) return true;
  return (
    ['唯一标识', '自定义数据', '强化', '堆叠数量', '能否拾起', 'x', 'y'].every((key) => {
      const field = Object.getOwnPropertyDescriptor(bomb, key);
      return field && Object.hasOwn(field, 'value');
    }) &&
    record.runtime.types.炸弹 === origin.Bomb &&
    record.runtime.types.物品 === origin.Item &&
    !Object.hasOwn(bomb, '爆炸范围') &&
    Object.getOwnPropertyDescriptor(origin.Bomb.prototype, '爆炸范围')?.get === origin.radiusGetter &&
    origin.methods.every(([name, method]) => {
      const field = Object.getOwnPropertyDescriptor(bomb, name);
      const native =
        Object.getOwnPropertyDescriptor(origin.Bomb.prototype, name) ??
        Object.getOwnPropertyDescriptor(origin.Item.prototype, name);
      return (
        (!field || (Object.hasOwn(field, 'value') && field.value === method)) &&
        native &&
        Object.hasOwn(native, 'value') &&
        native.value === method
      );
    }) &&
    nativeInventoryBombKind(record.runtime, bomb) === '炸弹' &&
    bomb.唯一标识 === origin.id &&
    bomb.自定义数据 === data &&
    Object.getPrototypeOf(data) === Map.prototype &&
    ['get', 'set', 'has', 'entries', 'size'].every((key) => !Object.hasOwn(data, key)) &&
    data.get === Map.prototype.get &&
    data.set === Map.prototype.set &&
    data.has === Map.prototype.has &&
    data.entries === Map.prototype.entries &&
    data.size === origin.values.size &&
    [...origin.values].every(
      ([key, value]) => key === '倒计时' || (data.has(key) && Object.is(data.get(key), value)),
    ) &&
    Number.isSafeInteger(data.get('倒计时')) &&
    data.get('倒计时') >= -1 &&
    data.get('倒计时') <= 1 &&
    bomb.强化 === true &&
    bomb.堆叠数量 === 0 &&
    !getItemOwner(bomb)
  );
}

function sourcePresent(record) {
  if (record.depth > 0) return true;
  if (record.pending) return false;
  if (!record.detached) return record.context.dungeon[record.y]?.[record.x]?.关联物品 === record.bomb;
  const { origin } = record;
  return (
    record.context.dungeon[record.y] === origin.row &&
    origin.row[record.x] === origin.cell &&
    origin.world.所有计时器.filter((item) => item === record.bomb).length === 1
  );
}

// A gust may move a lit inventory bomb. Admit only the original live cell and timer,
// and advance the source coordinates after the very same instance arrives.
export function prepareWindBombMove(runtime, bomb, x, y, toX, toY) {
  const record = records.get(bomb);
  if (!record || (record.retired && bomb.能否拾起)) return null;
  const world = runtime.state.world;
  if (
    record.runtime !== runtime || record.retired || record.pending || record.detached || record.depth ||
    record.context.dungeon !== world.地牢 || !record.context.current() ||
    record.x !== x || record.y !== y || bomb.x !== x || bomb.y !== y ||
    bomb.自定义数据 !== record.data || !sourcePresent(record) || !world.所有计时器.includes(bomb)
  ) return false;
  return () => {
    if (world.地牢[toY]?.[toX]?.关联物品 !== bomb || bomb.x !== toX || bomb.y !== toY ||
        world.地牢[y]?.[x]?.关联物品 === bomb || !record.context.current()) return;
    record.x = toX;
    record.y = toY;
  };
}

/** Tombstones remain weakly attached: a removed/changed source never falls back to local effects. */
export function withInventoryBombExecution(runtime, bomb, operation) {
  const record = records.get(bomb);
  if (!record) return operation();
  if (record.runtime !== runtime) throw new TypeError('Bomb belongs to another runtime');
  const valid =
    !record.retired &&
    record.context.current() &&
    gamblerSourceCurrent(record) &&
    bomb.自定义数据 === record.data &&
    bomb.x === record.x &&
    bomb.y === record.y &&
    !bomb.能否拾起 &&
    sourcePresent(record);
  if (!valid) {
    retire(record, bomb);
    return;
  }
  return runBusy(runtime, () => {
    record.depth++;
    try {
      return operation();
    } finally {
      record.depth--;
      if (
        !record.depth &&
        (!record.context.current() ||
          !gamblerSourceCurrent(record) ||
          bomb.自定义数据 !== record.data ||
          bomb.x !== record.x ||
          bomb.y !== record.y ||
          bomb.能否拾起 ||
          !sourcePresent(record))
      )
        retire(record, bomb);
    }
  });
}

function freshGamblerSource(runtime, bomb, x, y, world) {
  if (gamblerClaims.has(bomb) || records.has(bomb) || getItemOwner(bomb)) return false;
  if (getWorldActorProjectileContext(runtime, bomb)) return false;
  for (const actor of playerBodies(runtime)) {
    for (const map of [actor.inventory, actor.equipment])
      for (const item of map.values()) if (item === bomb || item?.唯一标识 === bomb.唯一标识) return false;
    if (actor.activePets.includes(bomb) || actor.summons.includes(bomb)) return false;
  }
  const floors = world.所有地牢层;
  if (
    !(floors instanceof Map) ||
    Object.getPrototypeOf(floors) !== Map.prototype ||
    floors.values !== Map.prototype.values
  )
    return false;
  for (const floor of new Set([world, ...Map.prototype.values.call(floors)])) {
    if (!Array.isArray(floor.所有计时器) || floor.所有计时器.includes(bomb)) return false;
    if (floor !== world && floor.地牢数组?.[y]?.[x]?.关联物品 === bomb) return false;
  }
  for (let rowIndex = 0; rowIndex < world.地牢.length; rowIndex++) {
    const row = world.地牢[rowIndex];
    if (!Array.isArray(row) || row.length !== world.地牢大小) return false;
    for (let column = 0; column < row.length; column++)
      if (row[column]?.关联物品 === bomb && (rowIndex !== y || column !== x)) return false;
  }
  return true;
}

/**
 * A paid gambler may emit a fresh native bomb at its occupied NPC origin. Placement
 * still runs first and can fail; this one trusted source may live only as a timer.
 * The consent check is synchronous. Its launched effects retain the body/floor,
 * not the NPC or the quote, and never become an inventory transfer.
 */
export function useActorGamblerBomb(runtime, actor, bomb, x, y, check, useNative) {
  if (typeof check !== 'function' || typeof useNative !== 'function') return false;
  check();
  const state = life(runtime),
    directory = runtime.players,
    world = runtime.state.world,
    size = world.地牢大小,
    data = bomb?.自定义数据;
  if (
    !state.active ||
    isWorldBombBusy(runtime) ||
    runtime.state.network?.联机模式 ||
    !isWorldActor(runtime, actor) ||
    !(actor.attributes.当前生命值 > 0) ||
    nativeInventoryBombKind(runtime, bomb) !== '炸弹' ||
    !Number.isSafeInteger(size) ||
    size <= 0 ||
    size > 512 ||
    !Array.isArray(world.地牢) ||
    world.地牢.length !== size ||
    !Number.isSafeInteger(x) ||
    !Number.isSafeInteger(y) ||
    x < 0 ||
    y < 0 ||
    x >= size ||
    y >= size ||
    !world.地牢[y]?.[x] ||
    !Array.isArray(world.当前天气效果) ||
    !(data instanceof Map) ||
    Object.getPrototypeOf(data) !== Map.prototype ||
    data.get !== Map.prototype.get ||
    data.set !== Map.prototype.set ||
    data.has !== Map.prototype.has ||
    data.entries !== Map.prototype.entries ||
    !validData(runtime, bomb, world) ||
    data.get('倒计时') !== 1 ||
    bomb.强化 !== true ||
    bomb.堆叠数量 !== 1 ||
    bomb.能否拾起 !== true ||
    bomb.唯一标识 == null ||
    (bomb.x !== null && bomb.x !== x) ||
    (bomb.y !== null && bomb.y !== y) ||
    !['堆叠数量', '能否拾起', 'x', 'y'].every((key) => {
      const field = Object.getOwnPropertyDescriptor(bomb, key);
      return field && Object.hasOwn(field, 'value') && field.writable === true;
    }) ||
    !freshGamblerSource(runtime, bomb, x, y, world)
  )
    return false;
  const methods = [
    '使用',
    '更新倒计时',
    '触发爆炸',
    '计算爆炸范围',
    '检查路径可行性',
    '显示爆炸效果',
    '处理爆炸效果',
    '移除自身',
    '安全销毁',
    '取消装备',
  ].map((name) => [name, runtime.types.炸弹.prototype[name]]);
  if (methods.some(([name, method]) => typeof method !== 'function' || bomb[name] !== method)) return false;
  const rootState = runtime.state,
    types = runtime.types,
    rules = runtime.rules,
    domains = itemDomainsFor(runtime, actor),
    roots = ['inventory', 'equipment', 'attributes', 'position', 'statuses', 'petStatuses'].map((key) => [
      key,
      actor[key],
    ]),
    floor = world.当前层数,
    dungeon = world.地牢,
    timers = world.所有计时器,
    row = dungeon[y],
    cell = row[x],
    cold = world.当前天气效果.includes('严寒');
  let context,
    record,
    synchronous = true,
    completed = false;
  const current = () =>
    state.active &&
    !runtime.disposed &&
    !runtime.state.network?.联机模式 &&
    runtime.state === rootState &&
    runtime.types === types &&
    runtime.rules === rules &&
    runtime.players === directory &&
    isWorldActor(runtime, actor) &&
    itemDomainsFor(runtime, actor) === domains &&
    runtime.state.world === world &&
    world.当前层数 === floor &&
    world.地牢 === dungeon &&
    dungeon[y] === row &&
    row[x] === cell &&
    roots.every(([key, root]) => actor[key] === root) &&
    (!synchronous || world.所有计时器 === timers) &&
    (!record?.depth || gamblerSourceCurrent(record));
  return runBusy(runtime, () => {
    gamblerClaims.add(bomb);
    try {
      check();
      if (!current()) return false;
      context = createInventoryBombWorldEffects(runtime, actor, {
        current,
        bind(scope, source) {
          if (source !== bomb) return registerSource(runtime, scope, source);
          record = registerSource(runtime, scope, source, {
            x,
            y,
            world,
            row,
            cell,
            Bomb: runtime.types.炸弹,
            Item: runtime.types.物品,
            id: bomb.唯一标识,
            values: new Map(Map.prototype.entries.call(data)),
            radiusGetter: Object.getOwnPropertyDescriptor(runtime.types.炸弹.prototype, '爆炸范围').get,
            methods,
          });
        },
      });
      context.bind(bomb);
      if (!record) throw new TypeError('Gambler bomb source was not bound');
      // The legacy false-use path leaves this new bomb collectible, so it never
      // detonates. Ignite this exact paid source only; native severe cold wins.
      if (!cold) bomb.能否拾起 = false;
      const used = useNative(context, methods.find(([name]) => name === '使用')[1]);
      check();
      if (!current() || record.retired) return false;
      if (cold) {
        if (used !== 0 || bomb.能否拾起 !== true || bomb.堆叠数量 !== 1 || world.所有计时器.includes(bomb))
          return false;
        retire(record, bomb);
        completed = true;
        return 0;
      }
      if (
        used !== true ||
        bomb.x !== x ||
        bomb.y !== y ||
        bomb.能否拾起 !== false ||
        !gamblerSourceCurrent(record) ||
        world.所有计时器.filter((item) => item === bomb).length !== 1
      )
        return false;
      record.pending = false;
      record.detached = cell.关联物品 !== bomb;
      completed = true;
      return true;
    } finally {
      synchronous = false;
      if (!completed && record) retire(record, bomb);
    }
  });
}

export function useActorInventoryBomb(runtime, actor, item) {
  const state = life(runtime),
    directory = runtime.players;
  const local = directory instanceof ActorDirectory && directory.has(actor?.id) && directory.local === actor;
  const kind = nativeInventoryBombKind(runtime, item),
    world = runtime.state.world;
  if (
    !state.active ||
    isWorldBombBusy(runtime) ||
    runtime.state.network?.联机模式 ||
    !(directory instanceof ActorDirectory) ||
    (!local && !isWorldActor(runtime, actor)) ||
    !kind ||
    actor.inventory.get(item.唯一标识) !== item ||
    (getItemOwner(item) && getItemOwner(item) !== actor) ||
    !Number.isSafeInteger(item.堆叠数量) ||
    item.堆叠数量 <= 0 ||
    item.是否隐藏 ||
    !item.能否拾起 ||
    !(actor.attributes.当前生命值 > 0) ||
    actor.attributes.允许移动 !== 0 ||
    !validData(runtime, item, world) ||
    item.自定义数据.get('静默回合') > 0 ||
    !Number.isSafeInteger(world.地牢大小) ||
    world.地牢大小 <= 0 ||
    world.地牢.length !== world.地牢大小 ||
    !Number.isSafeInteger(actor.position.x) ||
    !Number.isSafeInteger(actor.position.y)
  )
    return { used: false, code: 'INVALID_ITEM' };
  if (world.当前天气效果.includes('严寒')) {
    notice(runtime, actor, '温度过低，炸弹打不着火了！');
    return { used: false, code: 'COLD' };
  }
  const inventoryPorts = local
    ? getLocalItemLifecycleDomain(runtime).ports
    : itemDomainsFor(runtime, actor).inventory;
  if (!getItemOwner(item)) bindItemContext(item, actor, { inventory: inventoryPorts });
  const snapshot = {
    directory,
    world,
    dungeon: world.地牢,
    floor: world.当前层数,
    timers: world.所有计时器,
    inventory: actor.inventory,
    equipment: actor.equipment,
    attributes: actor.attributes,
    position: actor.position,
    x: actor.position.x,
    y: actor.position.y,
    id: item.唯一标识,
    data: item.自定义数据,
    quantity: item.堆叠数量,
    enhanced: item.强化,
    values: new Map(item.自定义数据),
  };
  const sameData = (data) =>
    data?.size === snapshot.values.size &&
    [...snapshot.values].every(([key, value]) => data.has(key) && Object.is(data.get(key), value));
  const current = () =>
    state.active &&
    !runtime.state.network?.联机模式 &&
    runtime.players === directory &&
    directory.has(actor.id) &&
    directory.require(actor.id) === actor &&
    runtime.state.world === world &&
    world.地牢 === snapshot.dungeon &&
    world.当前层数 === snapshot.floor &&
    world.所有计时器 === snapshot.timers &&
    actor.inventory === snapshot.inventory &&
    actor.equipment === snapshot.equipment &&
    actor.attributes === snapshot.attributes &&
    actor.position === snapshot.position &&
    actor.position.x === snapshot.x &&
    actor.position.y === snapshot.y &&
    actor.inventory.get(snapshot.id) === item &&
    item.唯一标识 === snapshot.id &&
    getItemOwner(item) === actor &&
    item.自定义数据 === snapshot.data &&
    sameData(item.自定义数据) &&
    item.堆叠数量 === snapshot.quantity &&
    item.强化 === snapshot.enhanced &&
    !item.是否隐藏 &&
    actor.attributes.当前生命值 > 0 &&
    actor.attributes.允许移动 === 0;
  const available = (x, y, checkOwner = true) => {
    if (
      !current() ||
      !Number.isSafeInteger(x) ||
      !Number.isSafeInteger(y) ||
      x < 0 ||
      y < 0 ||
      x >= world.地牢大小 ||
      y >= world.地牢大小
    )
      return false;
    const cell = snapshot.dungeon[y]?.[x];
    if (
      !cell ||
      cell.关联物品 ||
      cell.关联怪物 ||
      !runtime.rules.placement.位置是否可用.call(void 0, x, y, false)
    )
      return false;
    return (
      current() &&
      !playerBodies(runtime).some(
        (body) =>
          (body.attributes.当前生命值 > 0 &&
            (body !== actor || checkOwner) &&
            body.position.x === x &&
            body.position.y === y) ||
          body.activePets.some(
            (pet) =>
              pet.是否已放置 &&
              !pet.自定义数据.get('休眠中') &&
              pet.层数 === snapshot.floor &&
              pet.x === x &&
              pet.y === y,
          ),
      )
    );
  };
  return runBusy(runtime, () => {
    let placed, target;
    try {
      target = findNearbyPlacement({
        getOrigin: () => ({ x: snapshot.x, y: snapshot.y }),
        getSize: () => world.地牢大小,
        isAvailable: available,
      });
      if (!target || !current()) return { used: false, code: 'NO_POSITION' };
      placed = runtime.rules.cloning.克隆物品.call(void 0, item);
      if (
        !current() ||
        nativeInventoryBombKind(runtime, placed) !== kind ||
        placed === item ||
        placed.唯一标识 == null ||
        placed.唯一标识 === snapshot.id ||
        placed.自定义数据 === snapshot.data ||
        Object.getPrototypeOf(placed.自定义数据) !== Map.prototype ||
        !sameData(placed.自定义数据) ||
        !validData(runtime, placed, world) ||
        placed.强化 !== snapshot.enhanced ||
        (getItemOwner(placed) && getItemOwner(placed) !== actor) ||
        !available(target.x, target.y, target.x !== snapshot.x || target.y !== snapshot.y)
      )
        return { used: false, code: 'STALE_ITEM' };
      placed.堆叠数量 = 1;
      releaseItemContext(placed, actor);
      placed.能否拾起 = false;
      placed.x = target.x;
      placed.y = target.y;
      placed.自定义数据.set('倒计时', snapshot.data.get('爆炸时间'));
      placed.自定义数据.set('来源', '玩家');
      runtime.rules.placement.放置物品到单元格.call(void 0, placed, target.x, target.y);
      if (!current() || snapshot.dungeon[target.y][target.x].关联物品 !== placed)
        return { used: false, code: 'NOT_PLACED' };
      const context = createInventoryBombWorldEffects(runtime, actor, {
        current: () =>
          state.active &&
          !runtime.state.network?.联机模式 &&
          ![...(byContext.get(context) ?? [])].some(
            (record) =>
              record.depth > 0 &&
              (record.bomb.自定义数据 !== record.data ||
                record.bomb.x !== record.x ||
                record.bomb.y !== record.y),
          ),
        ...(local ? { localDomains: { weapon: { status: getLocalStatusEffectPorts(runtime) } } } : {}),
        bind: (scope, source) => registerSource(runtime, scope, source),
      });
      context.bind(placed);
      world.所有计时器.push(placed);
      // Native base use has no callback: payment happens only after the exact clone is delivered.
      Reflect.apply(runtime.types.物品.prototype.使用, item, []);
      if (item.堆叠数量 <= 0) {
        actor.inventory.delete(snapshot.id);
        Reflect.apply(runtime.types.物品.prototype.安全销毁, item, []);
      }
      placed = null; // The committed clone now belongs to its independent world lifetime.
      return { used: true };
    } catch (error) {
      runtime.platform.console?.warn?.('Bomb placement failed', error);
      return { used: false, code: 'FAILED' };
    } finally {
      if (placed && placed !== item && target) {
        for (const dungeon of new Set([snapshot.dungeon, runtime.state.world.地牢])) {
          const cell = dungeon[target.y]?.[target.x];
          if (cell?.关联物品 === placed) {
            cell.关联物品 = null;
            if (cell.类型 === runtime.data.单元格类型.物品) cell.类型 = null;
          }
        }
        if (world.地牢 === snapshot.dungeon)
          world.所有计时器 = world.所有计时器.filter((source) => source !== placed);
      }
    }
  });
}
