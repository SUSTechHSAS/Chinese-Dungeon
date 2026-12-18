import { deductInventoryGold } from '../features/inventory/currency.js';
import { getItemOwner } from '../features/items/ownership.js';
import { playerBodies } from './actor-rules.js';
import { runActorInventoryOperation } from './player-items.js';
import { adoptWorldActorItem } from './world-actor-capabilities.js';
import {
  bindWorldActorDialogueGrant,
  collectWorldActorDialogueGrant,
} from './world-actor-dialogue-grants.js';
import { createWorldActorDialogueJarCollector } from './world-actor-dialogue-jars.js';
import { cloneNativeDialogueItemConfiguration } from './world-actor-dialogue-actions.js';
import {
  createWorldActorMercenaryLifetime,
  bindWorldActorMercenary,
  canCreateWorldActorMercenary,
} from './world-actor-mercenaries.js';
import { armWorldGamblerBomb } from './item-bomb.js';
import { findMazeDungeonPlacement } from '../features/world/maze-dungeon-placement.js';
import { prepareNativeFeePayment } from './world-actor-fee-npc-refunds.js';
import {
  pendingGamblerPrizeStatus,
  readPendingGamblerPrize,
  retainPaidGamblerPrize,
  restorePendingGamblerPrize,
  commitPaidGamblerPrize,
  placeUncollectedGamblerPrize,
  collectPaidGamblerPrize,
} from './gambler-prize-delivery.js';

const own = (object, key) => {
  const descriptor = object && Object.getOwnPropertyDescriptor(object, key);
  return descriptor && Object.hasOwn(descriptor, 'value') ? descriptor.value : undefined;
};
const inherits = (prototype, base) =>
  prototype === base || Object.prototype.isPrototypeOf.call(base, prototype);
const nativeTables = new WeakMap();
function tableFor(runtime) {
  let table = nativeTables.get(runtime);
  if (table) return table;
  const types = runtime.types,
    Item = own(types, '物品'),
    Monster = own(types, '怪物');
  if (typeof Item !== 'function' || typeof Monster !== 'function')
    throw new TypeError('Fee NPC needs initialized native types');
  const entries = new Map();
  for (const [name, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(types))) {
    const Type = descriptor.value,
      prototype = own(Type, 'prototype');
    if (
      typeof Type === 'function' &&
      prototype &&
      (inherits(prototype, Item.prototype) || inherits(prototype, Monster.prototype)) &&
      !entries.has(Type)
    )
      entries.set(Type, {
        name,
        Type,
        prototype,
        parent: Object.getPrototypeOf(prototype),
        item: inherits(prototype, Item.prototype),
      });
  }
  table = { types, Item, Monster, entries };
  nativeTables.set(runtime, table);
  return table;
}
function entryCurrent(runtime, table, Type) {
  const entry = table.entries.get(Type);
  if (
    !entry ||
    runtime.types !== table.types ||
    own(runtime.types, '物品') !== table.Item ||
    own(runtime.types, '怪物') !== table.Monster ||
    own(runtime.types, entry.name) !== Type ||
    Type.prototype !== entry.prototype ||
    Object.getPrototypeOf(entry.prototype) !== entry.parent
  )
    throw new TypeError('Fee NPC constructor is not the pinned native type');
  return entry;
}

/** All ports are private to one quote. Only getFee/confirm can run before its consent is consumed. */
export function createWorldActorFeeNpcPorts(record) {
  const { runtime, actor, npc } = record;
  const table = tableFor(runtime),
    minted = new WeakMap(),
    pendingUnits = new Set();
  let scope = null,
    collectJar = null,
    payment = null,
    paymentAttempted = false,
    gamblerPaid = false;
  const checked = (operation, mutating = true) => {
    (mutating ? record.effect : record.check)();
    const result = operation();
    record.check();
    return result;
  };
  const selected = (owner) => {
    if (owner !== actor) throw new TypeError('Fee NPC port belongs to another body');
    record.effect();
  };
  const mintedItem = (item, phase = null) => {
    record.effect();
    const entry = minted.get(item);
    if (
      !entry ||
      (phase && entry.phase !== phase) ||
      entryCurrent(runtime, table, entry.type.Type) !== entry.type ||
      Object.getPrototypeOf(item) !== entry.type.prototype ||
      own(item, '唯一标识') !== entry.id ||
      own(item, '自定义数据') !== entry.data
    )
      throw new TypeError('Fee NPC reward must be its own fresh native instance');
    return entry;
  };
  function construct(Type, configuration) {
    record.effect();
    const entry = entryCurrent(runtime, table, Type);
    const item = Reflect.construct(Type, [cloneNativeDialogueItemConfiguration(configuration)]);
    record.check();
    if (Object.getPrototypeOf(item) !== entry.prototype)
      throw new TypeError('Native constructor changed its instance prototype');
    if (entry.item) {
      const id = own(item, '唯一标识'),
        data = own(item, '自定义数据');
      if (
        id == null ||
        getItemOwner(item) ||
        playerBodies(runtime).some((body) => body.inventory.get(id) === item)
      )
        throw new TypeError('Fee NPC reward is not a fresh unowned item');
      minted.set(item, { type: entry, id, data, phase: 'fresh' });
    }
    return item;
  }
  const actionScope = (item) => {
    const entry = mintedItem(item);
    return {
      runtime,
      actor,
      npc,
      world: record.world,
      dungeon: record.dungeon,
      data: record.runtimeData,
      attributes: record.attributes,
      inventory: record.inventory,
      equipment: record.equipment,
      sessionId: record.sessionId,
      stepRevision: record.stepRevision,
      action: { type: 'giveItem', itemClass: entry.type.name, itemConfig: {} },
    };
  };
  const collect = (owner, item, direct) => {
    selected(owner);
    const entry = mintedItem(item, 'fresh');
    if (!entry.type.item || !item.能否拾起 || ['地形', 'NPC', '陷阱', '楼梯'].includes(item.类型))
      throw new TypeError('Fee NPC reward is not collectible native content');
    entry.phase = 'collecting';
    scope = actionScope(item);
    const activeScope = scope;
    const check = () => {
      record.effect();
      mintedItem(item, 'collecting');
      if (scope !== activeScope) throw new TypeError('Reward collection scope expired');
    };
    try {
      bindWorldActorDialogueGrant(runtime, actor, item, check);
      collectJar ??= createWorldActorDialogueJarCollector(runtime);
      let result, failure;
      try {
        const nativeCollect = () =>
          collectWorldActorDialogueGrant(
            runtime,
            actor,
            item,
            direct,
            (fresh, immediate) =>
              collectJar(
                actor,
                fresh,
                {
                  scope: activeScope,
                  check,
                  cloneConfiguration: cloneNativeDialogueItemConfiguration,
                  onContentPlaced: (current, receipt) => record.allowPlacement(current, receipt),
                },
                () => runActorInventoryOperation(runtime, actor, 'collectItem', fresh, immediate),
              ),
            (fresh, domains) => adoptWorldActorItem(runtime, actor, fresh, domains),
          );
        result =
          record.kind === 'gambler'
            ? collectPaidGamblerPrize(runtime, actor, item, nativeCollect, check)
            : nativeCollect();
      } catch (error) {
        failure = error;
      }
      if (entry.refund === true) {
        if (!payment) throw new TypeError('Refund has no actual payment ledger');
        payment.settleRefund(result, failure, item);
        entry.phase = 'refunded';
        record.check();
        return true;
      }
      // Actual admission is an irreversible delivery, even if a later native
      // log/refresh reports failure. Never retain/drop a second copy of it.
      if (record.kind === 'gambler' && record.inventory.get(entry.id) === item) {
        entry.phase = 'collected';
        record.check();
        if (failure)
          runtime.platform?.console?.warn?.('Gambler prize delivered before presentation failed', failure);
        return true;
      }
      entry.phase = result ? 'collected' : 'uncollected';
      record.check();
      if (failure) throw failure;
      return result;
    } finally {
      scope = null;
    }
  };
  function checkCoin(coin, id) {
    record.effect();
    if (coin == null || !(coin instanceof record.Gold)) return;
    if (id === undefined) id = own(coin, '唯一标识');
    const Gold = entryCurrent(runtime, table, record.Gold);
    const quantity = Object.getOwnPropertyDescriptor(coin, '堆叠数量');
    if (
      Object.getPrototypeOf(coin) !== Gold.prototype ||
      own(coin, '唯一标识') !== id ||
      !quantity ||
      !Object.hasOwn(quantity, 'value') ||
      !quantity.writable ||
      !Number.isSafeInteger(quantity.value) ||
      typeof own(coin, '是否隐藏') !== 'boolean' ||
      (getItemOwner(coin) != null && getItemOwner(coin) !== actor)
    )
      throw new TypeError('Native spendable gold has an invalid descriptor or owner');
    record.check();
  }
  function checkCoins() {
    record.effect();
    for (const [id, coin] of Map.prototype.entries.call(record.inventory)) {
      checkCoin(coin, id);
    }
    record.check();
  }
  const ports = {
    getPendingPrizeStatus(owner, target) {
      record.check();
      if (owner !== actor || target !== npc || record.kind !== 'gambler')
        throw new TypeError('Paid prize status belongs to another native quote');
      return pendingGamblerPrizeStatus(runtime, actor, npc);
    },
    reportPrizeReservation(owner, target) {
      record.check();
      if (owner !== actor || target !== npc || record.kind !== 'gambler' || !record.opening)
        throw new TypeError('Prize reservation report is outside native opening');
      runtime.events.emit('actor:notification', {
        id: actor.id,
        message: '赌徒处有另一位玩家已付费的待领奖品，暂不能再次抽奖。',
        level: '警告',
      });
      record.check();
    },
    restorePendingPrize(owner, target) {
      selected(owner);
      if (target !== npc || record.kind !== 'gambler')
        throw new TypeError('Only this gambler can resume its paid prize');
      const saved = readPendingGamblerPrize(runtime, npc);
      if (!saved) return null;
      const item = restorePendingGamblerPrize(runtime, actor, npc),
        type = entryCurrent(runtime, table, own(runtime.types, saved.item.类名));
      record.check();
      if (Object.getPrototypeOf(item) !== type.prototype || getItemOwner(item))
        throw new TypeError('Retained prize is not its original unowned native instance');
      minted.set(item, { type, id: own(item, '唯一标识'), data: own(item, '自定义数据'), phase: 'fresh' });
      gamblerPaid = true;
      return item;
    },
    retainPaidPrize(owner, target, item, fee) {
      selected(owner);
      const entry = mintedItem(item);
      if (
        target !== npc ||
        record.kind !== 'gambler' ||
        !gamblerPaid ||
        fee !== record.fee ||
        !['fresh', 'uncollected'].includes(entry.phase)
      )
        throw new TypeError('Only this already-paid native prize may be retained');
      return retainPaidGamblerPrize(runtime, actor, npc, item, fee, record.retainPrize);
    },
    placeUncollectedPrize(owner, target, item) {
      selected(owner);
      const entry = mintedItem(item, 'uncollected');
      if (target !== npc || record.kind !== 'gambler' || !gamblerPaid)
        throw new TypeError('Only this paid uncollected prize has a ground fallback');
      const placed = placeUncollectedGamblerPrize(
        runtime,
        actor,
        item,
        (fresh, x, y) => checked(() => Reflect.apply(record.placeItem, undefined, [fresh, x, y])),
        () => record.effect(),
      );
      if (placed) entry.phase = 'placed';
      return placed;
    },
    commitPaidPrize(owner, target, item) {
      selected(owner);
      const entry = mintedItem(item);
      if (
        target !== npc ||
        record.kind !== 'gambler' ||
        !gamblerPaid ||
        !['collected', 'placed'].includes(entry.phase)
      )
        throw new TypeError('Native prize must be physically delivered before its receipt closes');
      const committed = commitPaidGamblerPrize(runtime, actor, npc, item, record.commitPrize);
      gamblerPaid = false;
      return committed;
    },
    getFee(target) {
      record.check();
      if (target !== npc) throw new TypeError('Fee requested for another NPC');
      return Map.prototype.get.call(record.data, record.kind === 'gambler' ? '抽奖费用' : '雇佣费用');
    },
    setFee(target, value) {
      if (target !== npc) throw new TypeError('Another NPC price cannot be changed');
      record.updateFee(value);
    },
    confirm(owner, message, callback) {
      record.check();
      if (
        owner !== actor ||
        !record.opening ||
        record.callback ||
        typeof callback !== 'function' ||
        typeof message !== 'string' ||
        message.length > 16384
      )
        throw new TypeError('A native fee NPC may author exactly one private confirmation');
      record.callback = callback;
      record.view = Object.freeze({
        type: 'feeNpc',
        sessionId: record.sessionId,
        stepRevision: record.stepRevision,
        title: record.title,
        text: message,
        mode: 'options',
        choices: Object.freeze([Object.freeze({ id: 'accept', label: '确认' })]),
      });
    },
    deductGold(owner, amount) {
      selected(owner);
      if (amount !== record.fee || !Number.isSafeInteger(amount) || amount <= 0)
        throw new TypeError('Payment does not match its host quote');
      if (paymentAttempted) throw new TypeError('Fee NPC payment was already attempted');
      if (record.kind === 'mercenary' && !canCreateWorldActorMercenary(runtime, actor))
        throw Object.assign(new RangeError('Native mercenary capacity reached before payment'), {
          code: 'NO_CAPACITY',
        });
      checkCoins();
      const ledger =
        record.kind === 'mercenary'
          ? prepareNativeFeePayment(runtime, actor, record.Gold, amount, () => record.effect())
          : null;
      paymentAttempted = true;
      const paid = deductInventoryGold(actor, amount, () => record.Gold, checkCoin);
      if (paid && record.kind === 'gambler') gamblerPaid = true;
      if (paid && ledger) {
        ledger.commitPayment();
        payment = ledger;
      }
      return paid;
    },
    random(owner) {
      selected(owner);
      return checked(() => Reflect.apply(record.random, undefined, []));
    },
    getCurrentFloor(owner) {
      selected(owner);
      return record.floor;
    },
    getAvailableDefinitions(owner) {
      selected(owner);
      const definitions = checked(() => Reflect.apply(record.catalog, undefined, []));
      if (!definitions || !Array.isArray(definitions.items) || definitions.items.length > 2048)
        throw new TypeError('Native fee NPC catalogue is too large');
      for (const definition of definitions.items) {
        if (
          !definition ||
          typeof definition !== 'object' ||
          Array.isArray(definition) ||
          !Object.hasOwn(Object.getOwnPropertyDescriptor(definition, '类') ?? {}, 'value')
        )
          throw new TypeError('Invalid native catalogue definition');
        entryCurrent(runtime, table, own(definition, '类'));
        const floor = Object.getOwnPropertyDescriptor(definition, '最小层');
        if (floor && !Object.hasOwn(floor, 'value'))
          throw new TypeError('Native catalogue floor must not be a getter');
      }
      return definitions;
    },
    createItem(owner, Type, configuration) {
      selected(owner);
      return construct(Type, configuration);
    },
    createGold(owner, quantity) {
      selected(owner);
      if (record.kind !== 'mercenary' || quantity !== record.fee || !payment)
        throw new TypeError('Refund must match its actual consumed payment');
      payment.claimRefund();
      const item = construct(record.Gold, { 数量: quantity });
      mintedItem(item, 'fresh').refund = true;
      return item;
    },
    createBomb(owner, configuration) {
      selected(owner);
      return construct(record.Bomb, configuration);
    },
    placeItem(owner, item, x, y) {
      selected(owner);
      const entry = mintedItem(item, 'fresh');
      if (entry.type.Type !== record.Bomb || x !== record.x || y !== record.y)
        throw new TypeError('Only this quote bomb can attempt its NPC cell');
      let result, failure;
      try {
        result = Reflect.apply(record.placeItem, undefined, [item, x, y]);
      } catch (error) {
        failure = error;
      }
      if (record.cell.关联物品 === item) record.occupants.add(item);
      record.check();
      if (failure) throw failure;
      return result;
    },
    useBomb(owner, bomb, x, y) {
      selected(owner);
      const entry = mintedItem(bomb, 'fresh');
      if (entry.type.Type !== record.Bomb || x !== record.x || y !== record.y)
        throw new TypeError('Bomb is outside this consumed quote');
      entry.phase = 'armed';
      const result = armWorldGamblerBomb(runtime, actor, bomb, x, y, () => record.effect());
      record.check();
      if (result !== true && result !== 0) throw new TypeError('Native gambler bomb was not committed');
      return result;
    },
    collect,
    getItemName(item) {
      const entry = mintedItem(item);
      if (!['collected', 'uncollected', 'placed'].includes(entry.phase))
        throw new TypeError('Only the attempted native prize can be named');
      return checked(() => Reflect.apply(item.获取名称, item, []));
    },
    notify(owner, message, level) {
      selected(owner);
      checked(() => runtime.events.emit('actor:notification', { id: actor.id, message, level }));
    },
    findPlacement(owner, x, y) {
      selected(owner);
      if (x !== record.x || y !== record.y) throw new TypeError('Contract position changed');
      // The original cardinal-neighbor maze kernel, with this body's own explored
      // rooms and physical occupants instead of the observer's local selectors.
      return checked(() =>
        findMazeDungeonPlacement(
          {
            world: { dungeonSize: record.size, roomMap: record.roomMap, visitedRooms: record.visitedRooms },
            placement: {
              isAvailable: (px, py) =>
                checked(
                  () =>
                    runtime.rules.placement.位置是否可用.call(undefined, px, py, false) &&
                    !playerBodies(runtime).some(
                      (body) =>
                        (body.position.x === px && body.position.y === py) ||
                        body.activePets.some(
                          (pet) =>
                            pet.是否已放置 && pet.层数 === record.floor && pet.x === px && pet.y === py,
                        ),
                    ),
                ),
            },
          },
          x,
          y,
        ),
      );
    },
    getActiveState(owner) {
      selected(owner);
      return runtime.data.怪物状态.活跃;
    },
    createMercenary(owner, configuration) {
      selected(owner);
      if (
        record.kind !== 'mercenary' ||
        configuration.主人 !== record.position ||
        configuration.强化 !== own(npc, '强化')
      )
        throw new TypeError('Mercenary configuration changed its quoted owner');
      const lifetime = createWorldActorMercenaryLifetime(runtime, actor);
      const unit = Reflect.construct(record.Mercenary, [configuration]);
      record.check();
      const binding = bindWorldActorMercenary(runtime, actor, unit, lifetime);
      pendingUnits.add(binding);
      return unit;
    },
    placeMonster(owner, unit, x, y) {
      selected(owner);
      const binding = [...pendingUnits].find((candidate) => candidate.minion === unit);
      if (
        !binding ||
        !binding.current() ||
        unit.x !== x ||
        unit.y !== y ||
        playerBodies(runtime).some((body) => body.position.x === x && body.position.y === y)
      )
        throw new TypeError('Mercenary cannot overlap a player or use another draft');
      let result, failure;
      try {
        result = Reflect.apply(record.placeMonster, undefined, [unit, x, y]);
      } catch (error) {
        failure = error;
      }
      record.check();
      if (failure) throw failure;
      if (record.dungeon[y]?.[x]?.关联怪物 !== unit || !record.world.所有怪物.includes(unit))
        throw new TypeError('Mercenary was not actually placed');
      return result;
    },
    getSummons(owner) {
      selected(owner);
      return record.summons;
    },
    clearContractCell(owner, target) {
      selected(owner);
      if (target !== npc || record.kind !== 'mercenary')
        throw new TypeError('Only this native contract can be consumed');
      const binding = [...pendingUnits].find((candidate) => record.summons.includes(candidate.minion));
      if (!binding || record.summons.filter((unit) => unit === binding.minion).length !== 1)
        throw new TypeError('Mercenary has no unique native summon admission');
      binding.commit();
      if (!binding.committed) throw new TypeError('Mercenary binding was not committed');
      pendingUnits.delete(binding);
      record.effect();
      if (record.cell.关联物品 !== npc) throw new TypeError('Contract cell was replaced');
      record.occupants.add(null);
      record.cell.关联物品 = null;
      record.cell.类型 = null;
      record.check();
    },
    removeContractTimer(owner, target) {
      selected(owner);
      if (target !== npc) throw new TypeError('Only the consumed contract timer may be removed');
      checked(() => {
        record.world.所有计时器 = record.world.所有计时器.filter((timer) => timer !== npc);
      });
    },
    finish() {
      for (const binding of pendingUnits) binding.finish();
      pendingUnits.clear();
      scope = null;
    },
  };
  return Object.freeze(ports);
}
