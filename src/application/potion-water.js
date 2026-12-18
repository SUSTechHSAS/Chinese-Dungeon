import { triggerPotionWaterEffect } from '../features/items/potion-water.js';
import { standardPotionPresets } from '../features/items/standard-potions.js';
import { getLocalActor } from './actor-directory.js';
import { ActorDirectory } from '../core/player-directory.js';
import { isWorldActor, itemDomainsFor, nearestStandingBody, playerBodies } from './actor-rules.js';
import { bindItemContext, getItemOwner } from '../features/items/ownership.js';
import { getLocalPotionDomain } from './potion-context.js';
import { getLocalItemLifecycleDomain } from './item-lifecycle.js';
import { destroyActorInventoryItem } from './player-items.js';
import { isNativeBucketPotionData, withWorldBucketExecution } from './world-actor-buckets.js';
import { isWorldActorPresent, isWorldActorPetPresent } from './world-actor-presence.js';

const portsByRuntime = new WeakMap();
const nativePotionNames = Object.freeze([...Object.keys(standardPotionPresets), '神秘药水', '硫酸药水']);

function createPorts(runtime) {
  const data = {};
  Object.defineProperty(data, 'environment', {
    get() {
      return {
        get potionWater() {
          return runtime.data.环境类型.药水水域;
        },
        get water() {
          return runtime.data.环境类型.水;
        },
      };
    },
  });

  const types = {};
  for (const [name, key] of [
    ['chemicalSuit', '防化服'],
    ['pet', '宠物'],
    ['healingPotion', '治疗药水'],
    ['acidPotion', '硫酸药水'],
    ['ragePotion', '狂暴药水'],
    ['invisibilityPotion', '隐身药水'],
    ['fireResistancePotion', '抗火药水'],
    ['poisonPotion', '中毒药水'],
    ['freezePotion', '冰冻药水'],
    ['blindnessPotion', '失明药水'],
  ])
    Object.defineProperty(types, name, { get: () => runtime.types[key] });

  const assertLocalActor = (actor) => {
    if (actor !== getLocalActor(runtime))
      throw new TypeError('Potion water requires this runtime local actor');
  };
  const effects = {
    assertActorTarget(actor, entity) {
      assertLocalActor(actor);
      if (actor.position !== entity) throw new TypeError('Potion water target does not match its actor');
    },
    getActorlessTargetKind(entity) {
      if (entity instanceof runtime.types.宠物) return 'pet';
      if (entity instanceof runtime.types.怪物) return 'monster';
      throw new TypeError('Potion water player effects require an explicit actor');
    },
    getDestroyItem(actor) {
      assertLocalActor(actor);
      return runtime.rules.inventory.处理销毁物品;
    },
    getNotify(actor) {
      assertLocalActor(actor);
      return runtime.rules.notifications.显示通知;
    },
    getRefreshEquipment(actor) {
      assertLocalActor(actor);
      return runtime.rules.equipment.更新装备显示;
    },
    getAddLog: () => runtime.rules.notifications.添加日志,
    getCellEffect: () => runtime.rules.effects.计划显示格子特效,
  };

  return {
    data,
    types,
    registry: {
      getConstructor(name) {
        return runtime.registry.constructors[name];
      },
    },
    effects,
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

function isCurrentBody(runtime, actor) {
  const directory = runtime.players;
  return (
    directory instanceof ActorDirectory &&
    actor &&
    directory.has(actor.id) &&
    directory.require(actor.id) === actor &&
    (actor === directory.local ? !directory.localIsObserver : isWorldActor(runtime, actor))
  );
}

/** Build fresh sources in the recipient's real domain. In particular, scope.bindSource then
 * copies that same domain onto the original detached corrosion monster; it is not a fake item. */
function createBodyPorts(runtime, actor, target, cell) {
  const directory = runtime.players,
    world = runtime.state.world,
    dungeon = world.地牢,
    floor = world.当前层数,
    position = actor.position,
    attributes = actor.attributes,
    inventory = actor.inventory,
    equipment = actor.equipment;
  const current = () =>
    runtime.players === directory &&
    isCurrentBody(runtime, actor) &&
    isWorldActorPresent(runtime, actor) &&
    actor.position === position &&
    actor.attributes === attributes &&
    actor.inventory === inventory &&
    actor.equipment === equipment &&
    runtime.state.world === world &&
    world.地牢 === dungeon &&
    world.当前层数 === floor &&
    dungeon[cell.y]?.[cell.x] === cell;
  const check = () => {
    if (!current()) throw new TypeError('Potion water body or floor changed');
  };
  const domains = itemDomainsFor(runtime, actor);
  const potion =
    domains?.potion ??
    (actor === getLocalActor(runtime) && !directory.localIsObserver
      ? getLocalPotionDomain(runtime).ports
      : null);
  const inventoryDomain =
    domains?.inventory ??
    (actor === getLocalActor(runtime) && !directory.localIsObserver
      ? getLocalItemLifecycleDomain(runtime).ports
      : null);
  if (!potion || !inventoryDomain) throw new TypeError('Potion water requires a real actor potion domain');
  const bound = { potion, inventory: inventoryDomain },
    constructors = new Map();
  const nativePotionTypes = new Set(nativePotionNames.map((name) => runtime.types[name]));
  const constructor = (Type) => {
    if (
      typeof Type !== 'function' ||
      !nativePotionTypes.has(Type) ||
      typeof runtime.types.药水类 !== 'function' ||
      !(Type.prototype instanceof runtime.types.药水类)
    )
      return undefined;
    if (!constructors.has(Type)) {
      const create = function (configuration) {
        check();
        const source = new Type(configuration);
        bindItemContext(source, actor, bound);
        check();
        return source;
      };
      create.prototype = Type.prototype;
      constructors.set(Type, create);
    }
    return constructors.get(Type);
  };
  const types = { chemicalSuit: runtime.types.防化服, pet: runtime.types.宠物 };
  for (const [name, key] of [
    ['healingPotion', '治疗药水'],
    ['acidPotion', '硫酸药水'],
    ['ragePotion', '狂暴药水'],
    ['invisibilityPotion', '隐身药水'],
    ['fireResistancePotion', '抗火药水'],
    ['poisonPotion', '中毒药水'],
    ['freezePotion', '冰冻药水'],
    ['blindnessPotion', '失明药水'],
  ])
    types[name] = constructor(runtime.types[key]);
  const selected = (body) => {
    check();
    if (body !== actor) throw new TypeError('Potion water received another actor');
  };
  const noop = () => {
    check();
  };
  return {
    data: getPorts(runtime).data,
    types,
    registry: {
      getConstructor(name) {
        check();
        return constructor(runtime.registry.constructors[name]);
      },
    },
    effects: {
      assertActorTarget(body, entity) {
        selected(body);
        if (entity !== target || entity !== actor.position)
          throw new TypeError('Potion water target is not its body');
      },
      getActorlessTargetKind(entity) {
        check();
        if (entity !== target) throw new TypeError('Potion water entity changed');
        if (entity instanceof runtime.types.宠物) return 'pet';
        if (entity instanceof runtime.types.怪物) return 'monster';
        throw new TypeError('Potion water requires a native target');
      },
      getDestroyItem(body) {
        selected(body);
        return (id, direct) => {
          selected(body);
          return destroyActorInventoryItem(runtime, body, id, direct);
        };
      },
      getNotify(body) {
        selected(body);
        return (message, level) => {
          selected(body);
          runtime.events?.emit?.('actor:notification', { id: body.id, message, level });
        };
      },
      getRefreshEquipment(body) {
        selected(body);
        return noop;
      },
      getAddLog: () => noop,
      getCellEffect: () => noop,
    },
  };
}

function nativeContact(runtime, actor, entity, cell, bodyTarget) {
  if (
    !isCurrentBody(runtime, actor) ||
    !isWorldActorPresent(runtime, actor) ||
    !(actor.attributes?.当前生命值 > 0) ||
    runtime.state.network?.联机模式 ||
    !cell ||
    cell.环境 !== runtime.data.环境类型.药水水域 ||
    !isNativeBucketPotionData(cell.药水数据) ||
    !Number.isSafeInteger(cell.x) ||
    !Number.isSafeInteger(cell.y) ||
    runtime.state.world.地牢[cell.y]?.[cell.x] !== cell
  )
    return false;
  if (
    bodyTarget
      ? entity !== actor.position || entity.x !== cell.x || entity.y !== cell.y
      : entity?.x !== cell.x || entity?.y !== cell.y
  )
    return false;
  return withWorldBucketExecution(runtime, () => {
    triggerPotionWaterEffect(
      entity,
      cell,
      bodyTarget ? actor : null,
      createBodyPorts(runtime, actor, entity, cell),
    );
    return true;
  });
}

/** Landing providers retain the actor identity, not a cached observer or stale body position. */
export function getActorPotionWaterEffect(runtime, actor) {
  return (entity, cell) => nativeContact(runtime, actor, entity, cell, true);
}

function triggerNativePotionWater(runtime, entity, cell, actor) {
  const body = playerBodies(runtime).find(
    (candidate) => candidate === entity || candidate.position === entity,
  );
  if (body)
    return actor == null || actor === body ? nativeContact(runtime, body, body.position, cell, true) : false;
  if (typeof runtime.types.宠物 === 'function' && entity instanceof runtime.types.宠物) {
    const owner =
      getItemOwner(entity) ??
      playerBodies(runtime).find((candidate) => candidate.activePets.includes(entity));
    if (actor != null && actor !== owner) return false;
    if (!owner || !isWorldActorPetPresent(runtime, owner, entity)) return false;
    return nativeContact(runtime, owner, entity, cell, false);
  }
  if (
    typeof runtime.types.怪物 === 'function' &&
    entity instanceof runtime.types.怪物 &&
    runtime.state.world.地牢[entity.y]?.[entity.x]?.关联怪物 === entity &&
    entity.当前生命值 > 0
  ) {
    // Shared terrain has no private shooter. Use a current body only as an execution provider,
    // with the original entity-damage rule; a namespace-free observer never supplies a domain.
    const executor = actor ?? nearestStandingBody(runtime, entity.x, entity.y);
    return executor ? nativeContact(runtime, executor, entity, cell, false) : false;
  }
  return false;
}

export function triggerPotionWaterEffectForRuntime(runtime, entity, cell, actor = null) {
  if (
    runtime.state.network?.联机模式 &&
    (runtime.session?.ready === false || runtime.session?.protocol?.enabled)
  )
    return false;
  if (runtime.players instanceof ActorDirectory && !runtime.state.network?.联机模式)
    return triggerNativePotionWater(runtime, entity, cell, actor);
  return triggerPotionWaterEffect(entity, cell, actor, getPorts(runtime));
}

export function getLocalPotionWaterEffect(runtime, actor) {
  const rule = runtime.rules.environment.触发药水水域效果;
  return (entity, cell) => Reflect.apply(rule, undefined, [entity, cell, actor]);
}
