import { ActorDirectory } from '../core/player-directory.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor, itemDomainsFor, playerBodies } from './actor-rules.js';
import { bindItemContext, getItemOwner } from '../features/items/ownership.js';
import { getActiveEquipment } from '../features/player/equipment-query.js';
import { getLocalItemLifecycleDomain } from './item-lifecycle.js';
import { getLocalStatusEffectPorts } from './player-status-effect.js';
import { destroyActorInventoryItem } from './player-items.js';
import { spendEnergy } from '../features/player/actor-resources.js';
import {
  captureStatusContainer,
  isCurrentStatusContainer,
  getStatusContext,
} from '../features/player/actor-status-effect.js';
import { useFirstAidBandage } from '../features/items/first-aid-bandage.js';
import { useEnergyFurnace } from '../features/items/energy-furnace.js';
import { useSmokeBomb } from '../features/items/smoke-bomb.js';
import { usePoisonGasBottle } from '../features/items/poison-gas-bottle.js';
import { useFlare } from '../features/items/flare.js';
import {
  createConsumableWorldEffects,
  discardConsumableWorldEffect,
} from './world-actor-consumable-effects.js';
import { markLocalIlluminationStale } from './lighting.js';
import { isWorldActorPetPresent } from './world-actor-presence.js';

const names = ['急救绷带', '能量熔炉', '烟雾弹', '毒气瓶', '照明弹'];
const lives = new WeakMap(),
  busy = new WeakMap();
export const isWorldConsumableBusy = (runtime) => (busy.get(runtime) ?? 0) > 0;

/** Recognition is separate from permission: an old native reference cannot fall back locally. */
export function nativeConsumableKind(runtime, item) {
  if (!item) return null;
  return (
    names.find(
      (name) => runtime.types?.[name] && Object.getPrototypeOf(item) === runtime.types[name].prototype,
    ) ?? null
  );
}
export function routesNativeConsumable(runtime, item) {
  return runtime.players instanceof ActorDirectory && nativeConsumableKind(runtime, item) !== null;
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
function exclusive(runtime, run) {
  busy.set(runtime, (busy.get(runtime) ?? 0) + 1);
  try {
    return run();
  } finally {
    busy.set(runtime, busy.get(runtime) - 1);
  }
}
const integer = (value, minimum = 0) => Number.isSafeInteger(value) && value >= minimum;
const finite = (value, minimum = 0) => Number.isFinite(value) && value >= minimum;
function validPayload(kind, item, actor, size) {
  const data = item.自定义数据;
  if (
    !(data instanceof Map) ||
    Object.getPrototypeOf(data) !== Map.prototype ||
    typeof item.强化 !== 'boolean'
  )
    return false;
  if (kind === '急救绷带') {
    return (
      finite(data.get('恢复量')) &&
      finite(actor.attributes.当前生命值) &&
      finite(actor.attributes.最大生命值加成 ?? 0) &&
      Number.isFinite(actor.attributes.当前生命值 + data.get('恢复量')) &&
      actor.statuses
        .filter((status) => ['中毒', '火焰'].includes(status.类型))
        .every((status) => getStatusContext(status)?.actor === actor && typeof status.移除状态 === 'function')
    );
  }
  if (kind === '能量熔炉')
    return (
      finite(data.get('能量消耗')) &&
      finite(actor.attributes.当前能量值) &&
      finite(data.get('修复比例')) &&
      data.get('修复比例') <= 1 &&
      integer(data.get('固定修复量'))
    );
  if (kind === '烟雾弹')
    return (
      integer(data.get('扩散范围'), 1) &&
      data.get('扩散范围') <= size * size &&
      integer(data.get('持续时间'), 1)
    );
  if (kind === '照明弹') return integer(data.get('耐久'), 1) && integer(data.get('原耐久'), 1);
  return true;
}

/** Native combat/support utilities use one selected private stack and independent world sources. */
export function useActorConsumable(runtime, suppliedActor, item) {
  const actor = suppliedActor ?? getItemOwner(item) ?? getLocalActor(runtime);
  const directory = runtime.players,
    world = runtime.state.world,
    state = life(runtime);
  const local = directory instanceof ActorDirectory && directory.has(actor?.id) && directory.local === actor;
  const host = runtime.nativeHost;
  const ordinaryLocal = local && directory.localIsObserver !== true && !host;
  // A normal single-player inventory window owns a local pause counter, not an item-use lock.
  // Native bodies still require authoritative zero; no UI counter is cleared or rewritten here.
  const movementReady = () =>
    ordinaryLocal ? integer(actor.attributes.允许移动) : actor.attributes.允许移动 === 0;
  const kind = nativeConsumableKind(runtime, item),
    prototype = runtime.types?.[kind]?.prototype;
  const base = runtime.types?.物品?.prototype;
  if (
    !state.active ||
    isWorldConsumableBusy(runtime) ||
    runtime.state.network?.联机模式 ||
    !(directory instanceof ActorDirectory) ||
    (!local && !isWorldActor(runtime, actor)) ||
    !kind ||
    item.使用 !== prototype.使用 ||
    item.安全销毁 !== base?.安全销毁 ||
    item.取消装备 !== base?.取消装备 ||
    actor.inventory.get(item.唯一标识) !== item ||
    (getItemOwner(item) && getItemOwner(item) !== actor) ||
    !integer(item.堆叠数量, 1) ||
    item.是否隐藏 ||
    !item.能否拾起 ||
    !(actor.attributes.当前生命值 > 0) ||
    !movementReady() ||
    item.自定义数据?.get('静默回合') > 0 ||
    !integer(world.地牢大小, 1) ||
    world.地牢?.length !== world.地牢大小 ||
    !integer(actor.position.x) ||
    !integer(actor.position.y) ||
    actor.position.x >= world.地牢大小 ||
    actor.position.y >= world.地牢大小 ||
    !validPayload(kind, item, actor, world.地牢大小)
  )
    return { used: false, code: 'INVALID_ITEM' };

  const domains = local
    ? getLocalItemLifecycleDomain(runtime).ports
    : itemDomainsFor(runtime, actor)?.inventory;
  if (!domains) return { used: false, code: 'INVALID_OWNER' };
  if (!getItemOwner(item)) bindItemContext(item, actor, { inventory: domains });
  const snapshot = {
    dungeon: world.地牢,
    floor: world.当前层数,
    timers: world.所有计时器,
    size: world.地牢大小,
    attributes: actor.attributes,
    position: actor.position,
    inventory: actor.inventory,
    equipment: actor.equipment,
    statuses: actor.statuses,
    statusContainer: captureStatusContainer(actor.statuses),
    pets: actor.activePets,
    petStatuses: actor.petStatuses,
    x: actor.position.x,
    y: actor.position.y,
    data: item.自定义数据,
    values: new Map(item.自定义数据),
    id: item.唯一标识,
    quantity: item.堆叠数量,
    enhanced: item.强化,
  };
  let paymentPhase = 'pending';
  const rootsCurrent = () =>
    state.active &&
    !runtime.state.network?.联机模式 &&
    runtime.nativeHost === host &&
    runtime.players === directory &&
    directory.has(actor.id) &&
    directory.require(actor.id) === actor &&
    runtime.state.world === world &&
    world.地牢 === snapshot.dungeon &&
    world.当前层数 === snapshot.floor &&
    world.地牢大小 === snapshot.size &&
    world.所有计时器 === snapshot.timers &&
    actor.attributes === snapshot.attributes &&
    actor.position === snapshot.position &&
    actor.position.x === snapshot.x &&
    actor.position.y === snapshot.y &&
    actor.inventory === snapshot.inventory &&
    actor.equipment === snapshot.equipment &&
    actor.activePets === snapshot.pets &&
    actor.petStatuses === snapshot.petStatuses &&
    isCurrentStatusContainer(snapshot.statusContainer, snapshot.statuses, actor.statuses);
  const unchanged = () =>
    rootsCurrent() &&
    actor.inventory.get(snapshot.id) === item &&
    item.唯一标识 === snapshot.id &&
    getItemOwner(item) === actor &&
    item.自定义数据 === snapshot.data &&
    item.自定义数据.size === snapshot.values.size &&
    [...snapshot.values].every(
      ([key, value]) => Object.is(item.自定义数据.get(key), value) && item.自定义数据.has(key),
    ) &&
    item.堆叠数量 === snapshot.quantity &&
    item.强化 === snapshot.enhanced &&
    actor.attributes.当前生命值 > 0 &&
    movementReady();
  const requireRoots = () => {
    if (!rootsCurrent()) throw new TypeError('Consumable actor or world lifetime changed');
  };
  const requireUnchanged = () => {
    if (!unchanged()) throw new TypeError('Consumable selected stack changed');
  };
  const selected = (value) => {
    if (value !== actor) throw new TypeError('Consumable belongs to another actor');
    requireRoots();
  };
  const present = (callback) => {
    requireRoots();
    const result = callback();
    requireRoots();
    return result;
  };
  const notify = (value, message, level) => {
    selected(value);
    requireSourcePhase();
    const result = present(() =>
      local
        ? runtime.rules.notifications.显示通知.call(void 0, message, level)
        : runtime.events?.emit?.('actor:notification', { id: actor.id, message, level }),
    );
    requireSourcePhase();
    return result;
  };
  const refreshInventory = (value) => {
    selected(value);
    if (local) present(() => runtime.rules.inventory.更新背包显示.call(void 0));
  };
  const refreshEquipment = (value) => {
    selected(value);
    if (local) present(() => runtime.rules.equipment.更新装备显示.call(void 0));
  };
  const destroy = (value, id, direct) => {
    selected(value);
    if (
      id !== snapshot.id ||
      actor.inventory.get(id) !== item ||
      item.自定义数据 !== snapshot.data ||
      direct !== true
    )
      throw new TypeError('Consumable payment is stale');
    // The native feature has already applied exactly one quantity/durability payment.
    if (
      kind === '照明弹'
        ? item.自定义数据.get('耐久') !== snapshot.values.get('耐久') - 1
        : item.堆叠数量 !== snapshot.quantity - 1
    )
      throw new TypeError('Consumable payment amount changed');
    const result = destroyActorInventoryItem(runtime, actor, id, true);
    requireRoots();
    if (actor.inventory.has(id) || [...actor.equipment.values()].includes(item))
      throw new TypeError('Consumable destruction was not committed');
    return result;
  };

  const created = new Set(),
    positions = new WeakMap();
  let context;
  const clearUnplaced = (source) => {
    if (!source) return;
    discardConsumableWorldEffect(runtime, source);
    const position = positions.get(source);
    const cell = position && snapshot.dungeon[position.y]?.[position.x];
    if (cell?.关联物品 === source) {
      cell.关联物品 = null;
      if (cell.类型 === runtime.data.单元格类型.物品) cell.类型 = null;
    }
    // Constructor registration is known by exact identity; do not replace a new world's timer root.
    for (let index = snapshot.timers.length - 1; index >= 0; index--)
      if (snapshot.timers[index] === source) snapshot.timers.splice(index, 1);
    created.delete(source);
  };
  const available = (x, y) => {
    if (!unchanged() || !integer(x) || !integer(y) || x >= snapshot.size || y >= snapshot.size) return false;
    const cell = snapshot.dungeon[y]?.[x];
    if (
      !cell ||
      cell.关联物品 ||
      cell.关联怪物 ||
      !runtime.rules.placement.位置是否可用.call(void 0, x, y, false)
    )
      return false;
    return (
      unchanged() &&
      !playerBodies(runtime).some((body) =>
        body.activePets.some(
          (pet) => isWorldActorPetPresent(runtime, body, pet) && pet.x === x && pet.y === y,
        ),
      )
    );
  };
  const createSource = (name, configuration) => {
    requireUnchanged();
    const source = new runtime.types[name](configuration);
    created.add(source);
    requireUnchanged();
    return source;
  };
  const place = (source, x, y) => {
    requireUnchanged();
    positions.set(source, { x, y });
    if (!created.has(source) || !available(x, y)) {
      clearUnplaced(source);
      return false;
    }
    const result = runtime.rules.placement.放置物品到单元格.call(void 0, source, x, y);
    if (
      !unchanged() ||
      result !== true ||
      snapshot.dungeon[y]?.[x]?.关联物品 !== source ||
      source.x !== x ||
      source.y !== y
    ) {
      clearUnplaced(source);
      return false;
    }
    if (!context)
      context = createConsumableWorldEffects(
        runtime,
        actor,
        local ? { localDomains: { weapon: { status: getLocalStatusEffectPorts(runtime) } } } : {},
      );
    context.bind(source);
    markLocalIlluminationStale(runtime);
    return true;
  };
  const timers = {
    push(source) {
      requireUnchanged();
      if (!snapshot.timers.includes(source)) snapshot.timers.push(source);
    },
  };
  const worldPorts = { timers };
  const paidReceipt = () => {
    const remains = actor.inventory.get(snapshot.id) === item;
    const expected = kind === '照明弹' ? snapshot.values.get('耐久') - 1 : snapshot.quantity - 1;
    if (kind !== '能量熔炉' && expected === 0)
      return (
        !remains &&
        item.唯一标识 === null &&
        item.堆叠数量 === (kind === '照明弹' ? snapshot.quantity : 0) &&
        ![...actor.equipment.values()].includes(item)
      );
    if (
      !remains ||
      item.唯一标识 !== snapshot.id ||
      getItemOwner(item) !== actor ||
      item.自定义数据 !== snapshot.data ||
      item.自定义数据.size !== snapshot.values.size ||
      item.强化 !== snapshot.enhanced
    )
      return false;
    return (
      item.堆叠数量 === (['急救绷带', '烟雾弹', '毒气瓶'].includes(kind) ? expected : snapshot.quantity) &&
      [...snapshot.values].every(
        ([key, value]) =>
          item.自定义数据.has(key) &&
          Object.is(item.自定义数据.get(key), kind === '照明弹' && key === '耐久' ? expected : value),
      )
    );
  };
  const paymentApplied = () =>
    actor.inventory.get(snapshot.id) === item &&
    item.唯一标识 === snapshot.id &&
    getItemOwner(item) === actor &&
    item.自定义数据 === snapshot.data &&
    item.自定义数据.size === snapshot.values.size &&
    item.强化 === snapshot.enhanced &&
    item.堆叠数量 ===
      (['急救绷带', '烟雾弹', '毒气瓶'].includes(kind) ? snapshot.quantity - 1 : snapshot.quantity) &&
    [...snapshot.values].every(
      ([key, value]) =>
        item.自定义数据.has(key) &&
        Object.is(item.自定义数据.get(key), kind === '照明弹' && key === '耐久' ? value - 1 : value),
    );
  const commitPayment = (value, selectedItem) => {
    selected(value);
    if (paymentPhase !== 'pending' || selectedItem !== item || !paymentApplied())
      throw new TypeError('Consumable native payment receipt changed');
    paymentPhase = 'paid';
  };
  const requireSourcePhase = () => {
    if (paymentPhase === 'pending') requireUnchanged();
    else if (!paymentApplied() && !paidReceipt())
      throw new TypeError('Consumable source changed after payment');
  };

  return exclusive(runtime, () => {
    let result = false,
      committed = false;
    try {
      if (kind === '急救绷带')
        result = useFirstAidBandage(actor, item, {
          assertActor: selected,
          destroyItem: destroy,
          commitPayment,
          notify,
          refreshInventory,
          refreshEquipment,
          removeStatus(value, status) {
            selected(value);
            if (!actor.statuses.includes(status) || getStatusContext(status)?.actor !== actor)
              throw new TypeError('Foreign bandage status');
            Reflect.apply(status.移除状态, status, []);
            requireUnchanged();
          },
          showHud(value) {
            selected(value);
            if (local) present(() => runtime.rules.input.触发HUD显示.call(void 0));
          },
        });
      else if (kind === '能量熔炉') {
        const equipment = getActiveEquipment(actor).filter(Boolean);
        const records = equipment.map((entry) => ({
          entry,
          data: entry.自定义数据,
          current: entry.自定义数据?.get('耐久'),
          maximum: entry.自定义数据?.get('原耐久'),
          expected: entry.自定义数据?.get('耐久'),
        }));
        if (
          new Set(equipment).size !== equipment.length ||
          records.some(
            ({ entry, data, current, maximum }) =>
              actor.inventory.get(entry.唯一标识) !== entry ||
              (getItemOwner(entry) && getItemOwner(entry) !== actor) ||
              (data?.has('耐久') && data?.has('原耐久') && (!integer(current, -1) || !integer(maximum, -1))),
          )
        )
          return { used: false, code: 'INVALID_EQUIPMENT' };
        const equipmentCurrent = () =>
          rootsCurrent() &&
          getActiveEquipment(actor).filter(Boolean).length === equipment.length &&
          getActiveEquipment(actor)
            .filter(Boolean)
            .every((entry, index) => entry === equipment[index]) &&
          records.every(
            ({ entry, data, maximum, expected }) =>
              entry.自定义数据 === data &&
              actor.inventory.get(entry.唯一标识) === entry &&
              (!getItemOwner(entry) || getItemOwner(entry) === actor) &&
              Object.is(data?.get('原耐久'), maximum) &&
              Object.is(data?.get('耐久'), expected),
          );
        result = useEnergyFurnace(actor, item, {
          assertActor: selected,
          spendEnergy(value, amount) {
            selected(value);
            requireUnchanged();
            const paid = spendEnergy(actor, amount, false, {
              getInfiniteEnergy: () =>
                (actor.attributes.开发者模式 === true && actor.attributes.调试无限能量 === true) ||
                (local && runtime.state.editor?.调试无限能量 === true),
              getInitialEnergy: () => runtime.state.game.自定义全局设置.初始能量值,
              getRefreshEquipment: () => () => refreshEquipment(actor),
              getNotify: () => (message, level) => notify(actor, message, level),
            });
            requireUnchanged();
            if (!equipmentCurrent()) throw new TypeError('Furnace equipment was replaced');
            if (paid) commitPayment(actor, item);
            return paid;
          },
          getActiveEquipment(value) {
            selected(value);
            if (!equipmentCurrent()) throw new TypeError('Furnace equipment changed');
            return equipment;
          },
          assertEquipment(value) {
            selected(value);
            requireUnchanged();
            if (!equipmentCurrent()) throw new TypeError('Furnace equipment changed');
          },
          recordRepair(value, entry, next) {
            selected(value);
            const record = records.find((candidate) => candidate.entry === entry);
            if (
              !record ||
              record.expected !== record.current ||
              !Object.is(entry.自定义数据, record.data) ||
              next !==
                Math.min(
                  record.maximum,
                  record.current +
                    Math.max(
                      snapshot.values.get('固定修复量'),
                      Math.ceil(record.maximum * snapshot.values.get('修复比例')),
                    ),
                )
            )
              throw new TypeError('Furnace repair receipt changed');
            record.expected = next;
            if (!equipmentCurrent()) throw new TypeError('Furnace equipment changed');
          },
          getItemName(value, entry) {
            selected(value);
            requireUnchanged();
            if (!equipmentCurrent()) throw new TypeError('Furnace equipment changed');
            const name = present(() => Reflect.apply(entry.获取名称, entry, []));
            requireUnchanged();
            if (!equipmentCurrent()) throw new TypeError('Furnace equipment changed');
            return name;
          },
          log(value, message, level) {
            selected(value);
            if (!equipmentCurrent()) throw new TypeError('Furnace equipment changed');
            return present(() =>
              local
                ? runtime.rules.notifications.添加日志.call(void 0, message, level)
                : runtime.events?.emit?.('actor:log', { id: actor.id, message, level }),
            );
          },
          notify,
          refreshEquipment,
        });
      } else if (kind === '烟雾弹')
        result = useSmokeBomb(actor, item, {
          assertActor: selected,
          world: { size: () => snapshot.size },
          placement: {
            isAvailable: (_actor, x, y) => available(x, y),
            placeItem: (_actor, source, x, y) => place(source, x, y),
          },
          createSmoke: (_actor, configuration) => createSource('烟雾', configuration),
          discardSmoke: (_actor, source) => clearUnplaced(source),
          random(value) {
            selected(value);
            requireUnchanged();
            const valueOut = runtime.state.game.prng.call(void 0);
            requireUnchanged();
            return valueOut;
          },
          notify,
          destroyItem: destroy,
          commitPayment,
        });
      else if (kind === '毒气瓶')
        result = usePoisonGasBottle(actor, item, {
          assertActor: selected,
          world: worldPorts,
          placement: { isAvailable: available, placeItem: place },
          createGas: (_actor, configuration) => createSource('毒气', configuration),
          inventory: { destroyItem: destroy, commitPayment, refresh: refreshInventory },
          equipment: { refresh: refreshEquipment },
          notifications: { notify },
          render: () => present(() => runtime.rules.renderer.绘制.call(void 0)),
        });
      else
        result = useFlare(item, actor, {
          assertActor: selected,
          world: worldPorts,
          createLightSource: (_actor, enhanced) => createSource('照明弹光源', { 强化: enhanced }),
          placeItem: place,
          destroyItem: destroy,
          commitPayment,
          refreshInventory,
          refreshEquipment,
          notify,
          render: () => present(() => runtime.rules.renderer.绘制.call(void 0)),
        });
      requireRoots();
      if (result === true && (paymentPhase !== 'paid' || !paidReceipt()))
        throw new TypeError('Consumable payment receipt changed');
      committed = result === true;
      return { used: result === true };
    } catch (error) {
      runtime.platform.console?.warn?.('Native consumable operation failed', error);
      return { used: false, code: 'STALE_ITEM' };
    } finally {
      if (!committed) for (const source of [...created]) clearUnplaced(source);
    }
  });
}
