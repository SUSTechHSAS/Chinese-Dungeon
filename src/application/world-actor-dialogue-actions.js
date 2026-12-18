import { isWorldActor } from './actor-rules.js';
import { runActorInventoryOperation } from './player-items.js';
import { adoptWorldActorItem } from './world-actor-capabilities.js';
import { getItemOwner } from '../features/items/ownership.js';
import { createWorldActorDialogueJarCollector } from './world-actor-dialogue-jars.js';
import { createActorDialogueActionCapabilityProvider } from './player-dialogue-action-selectors.js';
import {
  createActorDialogueWorldCapabilityProvider,
  dialogueWorldProviderCapabilityNames,
} from './player-dialogue-world-selectors.js';
import {
  bindWorldActorDialogueGrant,
  collectWorldActorDialogueGrant,
} from './world-actor-dialogue-grants.js';
import { selfDestructDialogueNpc, toggleDialogueSwitchState } from '../features/dialogue/world-actions.js';

const nativeTypes = new WeakMap();
const ownValue = (value, key) => {
  const descriptor = value && Object.getOwnPropertyDescriptor(value, key);
  return descriptor && Object.hasOwn(descriptor, 'value') ? descriptor.value : undefined;
};
const inherits = (prototype, parent) =>
  prototype === parent || Object.prototype.isPrototypeOf.call(parent, prototype);

// These are native world/NPC/trap families, not a small reward allowlist. All other native
// item constructors remain eligible, including pets, exploration equipment, keys and potions.
// Reject fixtures before constructing them: some ground-item constructors register timers.
const nonRewardFamilies = Object.freeze([
  '门',
  '楼梯',
  '栅栏',
  '红砖块',
  '蓝砖块',
  '绿砖块',
  '紫砖块',
  '临时墙壁计时器',
  '祭坛类',
  '许愿井',
  '陷阱基类',
  '自定义NPC',
  '神秘商人',
  '探险家',
  '赌徒',
  '佣兵契约',
  '护卫植物',
  '远射植物',
  '书架',
  '传送门',
  '刷怪笼',
  '卷轴滚动墙',
  '告示牌',
  '垃圾桶',
  '奖杯物品',
  '存档点',
  '岩浆',
  '已放置的障碍物',
  '折跃门',
  '推箱子目标',
  '挑战石碑',
  '旗帜',
  '文本展示框',
  '旋风物品',
  '推箱子箱子',
  '毒气',
  '毒液物品',
  '泉水',
  '沉浸式传送门',
  '照明弹光源',
  '洗身砚',
  '火焰物品',
  '烟雾',
  '神龛',
  '符文圈',
  '箭头',
  '荆棘丛',
  '药水液',
  '黑曜石',
  '魔法水晶',
  '侦测器',
  '压感开关',
  '发生器',
  '开关脉冲器',
  '传送带',
  '红蓝开关',
  '绿紫开关',
]);

function typesFor(runtime) {
  let record = nativeTypes.get(runtime);
  if (record) return record;
  const types = runtime.types;
  const Item = ownValue(types, '物品');
  const prototype = ownValue(Item, 'prototype');
  if (typeof Item !== 'function' || !prototype)
    throw new TypeError('Dialogue rewards require initialized native item types');
  const forbidden = nonRewardFamilies
    .map((name) => ownValue(ownValue(types, name), 'prototype'))
    .filter(Boolean);
  const entries = new Map();
  for (const [name, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(types))) {
    const Type = descriptor.value;
    const candidate = ownValue(Type, 'prototype');
    if (
      typeof Type === 'function' &&
      candidate &&
      inherits(candidate, prototype) &&
      !forbidden.some((family) => inherits(candidate, family))
    )
      entries.set(name, { Type, prototype: candidate, parent: Object.getPrototypeOf(candidate) });
  }
  record = { types, Item, prototype, entries };
  nativeTypes.set(runtime, record);
  return record;
}

function nativeEntry(runtime, name) {
  if (typeof name !== 'string') return null;
  const record = typesFor(runtime);
  const entry = record.entries.get(name);
  return entry &&
    runtime.types === record.types &&
    ownValue(runtime.types, '物品') === record.Item &&
    ownValue(record.Item, 'prototype') === record.prototype &&
    ownValue(runtime.types, name) === entry.Type &&
    ownValue(entry.Type, 'prototype') === entry.prototype &&
    Object.getPrototypeOf(entry.prototype) === entry.parent &&
    inherits(entry.prototype, record.prototype)
    ? entry
    : null;
}

/** Host configuration validation uses the same pinned native table as actual construction. */
export function supportsWorldActorDialogueItemClass(runtime, name) {
  return Boolean(nativeEntry(runtime, name));
}

/** A writable host copy preserves native constructors such as keys that modify their config. */
function mutableConfiguration(source) {
  const copies = new WeakMap();
  let count = 0;
  function copy(value, depth = 0) {
    if (++count > 16384 || depth > 64) throw new TypeError('Dialogue item configuration is too large');
    if (typeof value === 'function' || typeof value === 'symbol')
      throw new TypeError('Dialogue item configuration must contain data, not capabilities');
    if (!value || typeof value !== 'object') return value;
    if (copies.has(value)) return copies.get(value);
    const prototype = Object.getPrototypeOf(value);
    if (prototype === Map.prototype) {
      const result = new Map();
      copies.set(value, result);
      for (const [key, entry] of Map.prototype.entries.call(value))
        result.set(copy(key, depth + 1), copy(entry, depth + 1));
      return result;
    }
    if (prototype === Set.prototype) {
      const result = new Set();
      copies.set(value, result);
      for (const entry of Set.prototype.values.call(value)) result.add(copy(entry, depth + 1));
      return result;
    }
    if (!Array.isArray(value) && prototype !== Object.prototype && prototype !== null)
      throw new TypeError('Dialogue item configuration requires plain host data');
    const result = Array.isArray(value) ? [] : Object.create(prototype);
    copies.set(value, result);
    for (const key of Reflect.ownKeys(value)) {
      if (Array.isArray(value) && key === 'length') continue;
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (typeof key !== 'string' || !descriptor || !Object.hasOwn(descriptor, 'value'))
        throw new TypeError('Dialogue item configuration must not contain accessors');
      Object.defineProperty(result, key, {
        value: copy(descriptor.value, depth + 1),
        writable: true,
        configurable: true,
        enumerable: descriptor.enumerable,
      });
    }
    if (Array.isArray(value)) result.length = value.length;
    return result;
  }
  return copy(source || {});
}

// Fixed native fee-NPC construction uses the same bounded, writable host-data clone.
export { mutableConfiguration as cloneNativeDialogueItemConfiguration };

/**
 * Build two stable per-actor providers. Their host step guard, not registration or a client
 * payload, authorizes each call. Presence/session providers are assembled by the host separately.
 */
export function createWorldActorDialogueActionProviders(
  runtime,
  actor,
  { requireActionScope, onNpcSelfDestruct, onItemPlaced = null, onJarContentPlaced = null },
) {
  if (typeof requireActionScope !== 'function' || typeof onNpcSelfDestruct !== 'function')
    throw new TypeError('Dialogue actions require the trusted host session hooks');
  if (onItemPlaced !== null && typeof onItemPlaced !== 'function')
    throw new TypeError('Dialogue item placement receipt hook must be a function');
  if (onJarContentPlaced !== null && typeof onJarContentPlaced !== 'function')
    throw new TypeError('Dialogue jar placement receipt hook must be a function');
  if (!isWorldActor(runtime, actor)) throw new TypeError('Dialogue actions require a registered world actor');
  const directory = runtime.players;
  const id = actor.id;
  typesFor(runtime);
  const collectJar = createWorldActorDialogueJarCollector(runtime);
  const minted = new WeakMap();

  function current(selected = actor, expectedScope = null, expectedAction = null) {
    if (
      selected !== actor ||
      actor.id !== id ||
      runtime.disposed ||
      runtime.players !== directory ||
      !isWorldActor(runtime, actor)
    )
      throw new TypeError('Dialogue action actor is no longer current');
    const scope = requireActionScope(actor);
    if (
      !scope ||
      scope.runtime !== runtime ||
      scope.actor !== actor ||
      scope.world !== runtime.state.world ||
      scope.dungeon !== scope.world.地牢 ||
      scope.data !== runtime.data ||
      scope.attributes !== actor.attributes ||
      scope.inventory !== actor.inventory ||
      scope.equipment !== actor.equipment ||
      !scope.action ||
      typeof scope.action !== 'object' ||
      (expectedScope && scope !== expectedScope) ||
      (expectedAction && scope.action !== expectedAction)
    )
      throw new TypeError('Dialogue action requires its current consumed host step');
    return scope;
  }

  function grant(item, scope, action, phase = null) {
    current(actor, scope, action);
    const record = minted.get(item);
    if (
      !record ||
      record.scope !== scope ||
      record.action !== action ||
      (phase !== null && record.phase !== phase) ||
      nativeEntry(runtime, action.itemClass) !== record.entry ||
      Object.getPrototypeOf(item) !== record.entry.prototype ||
      item.唯一标识 !== record.id ||
      item.自定义数据 !== record.data
    )
      throw new TypeError('Dialogue action requires its own fresh native reward');
    return record;
  }

  const presentation = (selected) => {
    const scope = current(selected);
    const action = scope.action;
    return () => void current(actor, scope, action);
  };
  const notify = (selected) => {
    const scope = current(selected);
    const action = scope.action;
    return (message, level) => {
      current(actor, scope, action);
      runtime.events.emit('actor:notification', { id, message, level });
    };
  };

  const actionProvider = createActorDialogueActionCapabilityProvider(actor, {
    getConstructor(selected, name) {
      const scope = current(selected);
      const action = scope.action;
      if (action?.type !== 'giveItem' || action.itemClass !== name)
        throw new TypeError('Dialogue constructor is not selected by this host action');
      const entry = nativeEntry(runtime, name);
      if (!entry) throw new TypeError('Dialogue rewards require an eligible native item class');
      let used = false;
      function NativeDialogueGrant() {
        current(actor, scope, action);
        if (new.target !== NativeDialogueGrant || used || nativeEntry(runtime, name) !== entry)
          throw new TypeError('Dialogue constructor belongs to one host grant');
        used = true;
        // Ignore any caller-provided config. Only the host's immutable selected action supplies
        // data; Reflect.construct returns the exact native prototype, not a wrapper subclass.
        const item = Reflect.construct(entry.Type, [mutableConfiguration(action.itemConfig)]);
        current(actor, scope, action);
        if (
          Object.getPrototypeOf(item) !== entry.prototype ||
          !item.能否拾起 ||
          ['地形', 'NPC', '陷阱', '楼梯'].includes(item.类型)
        )
          throw new TypeError('Dialogue reward must be a real collectible native item');
        minted.set(item, {
          scope,
          action,
          entry,
          id: item.唯一标识,
          data: item.自定义数据,
          phase: 'minted',
        });
        return item;
      }
      return NativeDialogueGrant;
    },
    bindItem(selected, item) {
      const scope = current(selected);
      const action = scope.action;
      const record = grant(item, scope, action, 'minted');
      record.phase = 'binding';
      bindWorldActorDialogueGrant(runtime, actor, item, () => grant(item, scope, action));
      record.phase = 'bound';
    },
    getCollectItem(selected) {
      const scope = current(selected);
      const action = scope.action;
      return (item, direct) => {
        const record = grant(item, scope, action, 'bound');
        record.phase = 'collecting';
        const result = collectWorldActorDialogueGrant(
          runtime,
          actor,
          item,
          direct,
          (fresh, immediate) =>
            collectJar(
              actor,
              fresh,
              {
                scope,
                check: () => grant(fresh, scope, action),
                cloneConfiguration: mutableConfiguration,
                onContentPlaced: onJarContentPlaced,
              },
              () => runActorInventoryOperation(runtime, actor, 'collectItem', fresh, immediate),
            ),
          (fresh, domains) => adoptWorldActorItem(runtime, actor, fresh, domains),
        );
        record.phase = result ? 'collected' : 'uncollected';
        return result;
      };
    },
    getPlaceItem(selected) {
      const scope = current(selected);
      const action = scope.action;
      return (item, x, y) => {
        const record = grant(item, scope, action, 'uncollected');
        if (
          getItemOwner(item) ||
          actor.inventory.get(item.唯一标识) === item ||
          x !== actor.position.x ||
          y !== actor.position.y
        )
          throw new TypeError('Dialogue drop requires its uncollected reward at this actor');
        // Consume before the native placement: a draw exception can follow the actual cell write.
        record.phase = 'placed';
        const world = scope.world;
        const dungeon = scope.dungeon;
        const cell = dungeon[y]?.[x];
        let result;
        let failure;
        try {
          result = Reflect.apply(runtime.rules.placement.放置物品到单元格, undefined, [item, x, y]);
        } catch (error) {
          failure = error;
        }
        const placed = Boolean(
          runtime.state.world === world &&
            world.地牢 === dungeon &&
            dungeon[y]?.[x] === cell &&
            cell?.关联物品 === item &&
            item.x === x &&
            item.y === y,
        );
        // A full backpack can place this session's own reward on its just-retired NPC cell.
        // Report actual membership before any post-guard, even if native drawing already threw.
        if (onItemPlaced) {
          try {
            onItemPlaced(scope, Object.freeze({ item, world, dungeon, cell, x, y, placed }));
          } catch (error) {
            if (!failure) failure = error;
          }
        }
        if (failure) throw failure;
        return result;
      };
    },
    getNotify: notify,
    getRender: presentation,
  });

  const worldProvider = createActorDialogueWorldCapabilityProvider(
    actor,
    {
      toggleSwitch(selected, switchType) {
        const scope = current(selected);
        if (scope.action?.type !== 'toggleSwitch' || scope.action.switchType !== switchType)
          throw new TypeError('Dialogue switch is not selected by this host action');
        return toggleDialogueSwitchState(scope.world, switchType);
      },
      selfDestruct(selected, npc) {
        const scope = current(selected);
        if (scope.action?.type !== 'selfDestruct' || scope.npc !== npc)
          throw new TypeError('Dialogue self-destruct requires this session native NPC');
        const cell = scope.dungeon[npc.y]?.[npc.x];
        const result = selfDestructDialogueNpc(scope.world, scope.data, npc);
        // Record the actual native clear before any post-guard: later actions/render may use
        // only this session's own tombstone, as authorized by its private host state machine.
        onNpcSelfDestruct(
          scope,
          Object.freeze({ ...result, npc, world: scope.world, dungeon: scope.dungeon, cell }),
        );
        return result;
      },
      getNotify: notify,
      getUpdateViewport: presentation,
      getRender: presentation,
      getPlanCellEffect: presentation,
    },
    dialogueWorldProviderCapabilityNames,
  );
  return Object.freeze({ actionProvider, worldProvider });
}
