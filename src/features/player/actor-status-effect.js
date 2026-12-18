import { applyStatusTickEffects } from './status-tick-effects.js';
import {
  applyArmorCharge,
  removeArmorCharge,
  retireArmorCharge,
  restoreArmorCharge,
  hasArmorCharge,
} from './armor-charge.js';

// Execution context follows the retained status instance, not its mutable source/target fields.
const statusContexts = new WeakMap();
const retiredStatuses = new WeakMap();
const statusTypes = new WeakMap();
const attachingStatuses = new WeakMap();
// World snares have no player owner. Only the narrow native creator below can
// register these leases; a field copied from a save/network status is not one.
const worldSnareLeases = new WeakMap();
// Native removal replaces the array. This private lineage cannot be restored from save/wire data.
const statusContainers = new WeakMap();
const isStatusContainer = (value) => value !== null && typeof value === 'object';

export function captureStatusContainer(value) {
  if (!isStatusContainer(value)) return null;
  let token = statusContainers.get(value);
  if (!token) {
    token = { current: value };
    statusContainers.set(value, token);
  }
  return token;
}

function replaceNativeStatusContainer(previous, next) {
  const token = isStatusContainer(previous) && statusContainers.get(previous);
  if (!token || token.current !== previous || !isStatusContainer(next)) return;
  const existing = statusContainers.get(next);
  if (existing && existing !== token) return;
  statusContainers.set(next, token);
  token.current = next;
}

export function isCurrentStatusContainer(token, previous, current) {
  return token ? token.current === current && statusContainers.get(current) === token : previous === current;
}

/** A transformed creature's old status must not run tick/removal source callbacks later. */
export function retireActorStatusEffect(status) {
  if (status && typeof status === 'object') {
    const first = !retiredStatuses.has(status);
    retiredStatuses.set(status, true);
    retireArmorCharge(status);
    if (first) worldSnareLeases.get(status)?.retired(status);
  }
}

export function getStatusContext(status) {
  return statusContexts.get(status);
}

/** A hidden survival target/source is suspended, not detached or retired.
 * Native adapters may provide this read-only gate; hydration and forced retirement
 * deliberately do not consume it, and standalone status domains keep their old rules.
 */
export function shouldTickActorStatusEffect(status) {
  const context = statusContexts.get(status);
  if (typeof context?.ports.shouldTickEntity !== 'function') return true;
  const target = status.关联怪物 ?? context.actor;
  return (
    (target == null || context.ports.shouldTickEntity(target) !== false) &&
    (status.来源 == null || context.ports.shouldTickEntity(status.来源) !== false)
  );
}

export function isWorldSnareStatusEffect(status) {
  return worldSnareLeases.has(status) && statusContexts.get(status)?.worldSnare === true;
}

/** Detach an already-invalid native body status without reviving its source callbacks.
 * Only the recorded recipient and its actual current list may be touched; preserve the same
 * native replacement lineage that a normal removal publishes. This grants no source authority.
 */
export function detachRetiredActorBodyStatus(actor, status) {
  const context = statusContexts.get(status),
    previous = actor?.statuses;
  if (
    context?.actor !== actor ||
    context.authoritative ||
    status.关联怪物 != null ||
    !Array.isArray(previous) ||
    !previous.includes(status)
  )
    return false;
  retireActorStatusEffect(status);
  const next = previous.filter((entry) => entry !== status);
  actor.statuses = next;
  replaceNativeStatusContainer(previous, next);
  return true;
}

function armorChargeLease(actor, status) {
  const attributes = actor.attributes,
    statuses = actor.statuses;
  let container = statuses,
    token = captureStatusContainer(statuses);
  const context = statusContexts.get(status);
  const ownerCurrent = context.ports.effects.captureActorLifetime?.(actor) ?? (() => true);
  return {
    actor,
    attributes,
    current: () => {
      if (retiredStatuses.has(status) || !ownerCurrent() || actor.attributes !== attributes) return false;
      const current = actor.statuses;
      if (isCurrentStatusContainer(token, container, current)) return true;
      // Native armor effects historically survive a shallow array copy retaining this exact status.
      // A decoded/new status or a replaced attribute graph cannot inherit that authority.
      if (!current.includes(status)) return false;
      container = current;
      token = captureStatusContainer(current);
      return true;
    },
  };
}

/** A real native charge can merge into one status, while retaining each item's actual grant. */
export function applyActorArmorCharge(actor, incoming, source, amount) {
  const context = statusContexts.get(incoming);
  if (!context) return false;
  if (
    context.authoritative ||
    context.actor !== actor ||
    incoming.类型 !== '充能' ||
    incoming.关联怪物 ||
    source === null ||
    typeof source !== 'object' ||
    incoming.来源 !== source
  )
    throw new TypeError('Armor charge requires a live player status');
  // The caller's false branch is the legacy direct grant; a paused native
  // status is already handled, without granting a charge through that fallback.
  if (!shouldTickActorStatusEffect(incoming)) return true;
  const status = actor.statuses.find((entry) => entry.类型 === '充能');
  if (!status || statusContexts.get(status)?.actor !== actor || !isActorStatusActive(status))
    throw new TypeError('Armor charge status was replaced');
  if (!shouldTickActorStatusEffect(status)) return true;
  applyArmorCharge(status, armorChargeLease(actor, status), source, amount);
  return true;
}

export function restoreActorArmorCharge(status, entries) {
  const context = statusContexts.get(status);
  if (!context || status.类型 !== '充能' || status.关联怪物)
    throw new TypeError('Armor charge restoration requires a player charge status');
  restoreArmorCharge(
    status,
    armorChargeLease(context.actor, status),
    entries,
    context.authoritative === true,
  );
}

export function restoreLegacyActorArmorCharge(status, source) {
  const context = statusContexts.get(status);
  if (
    !context ||
    context.authoritative ||
    hasArmorCharge(status) ||
    status.类型 !== '充能' ||
    status.关联怪物 ||
    source?.constructor?.name !== '引雷针护符'
  )
    return false;
  const amount = source.自定义数据.get('充能攻击加成值');
  if (!Number.isFinite(amount) || amount <= 0) return false;
  // Old saves have only their surviving source, not a recoverable history of merged grants.
  restoreActorArmorCharge(status, [{ source, amount }]);
  return true;
}

export function isActorStatusActive(status) {
  const context = statusContexts.get(status);
  if (!context || context.authoritative || retiredStatuses.has(status)) return false;
  const attaching = attachingStatuses.has(status);
  if (context.worldSnare && !worldSnareLeases.get(status)?.current(status, attaching)) return false;
  if (attaching) return true;
  if (!status.关联怪物) return context.actor.statuses.includes(status);
  return entityStatuses(context.actor, status, context.ports).get(status.关联怪物) === status;
}

/** Explicit host-checkpoint hydration of plain saved data, never promotion of a live/DTO instance.
 * The caller publishes membership only after the complete graph exists. No source, stacking,
 * monster-receive callback or progress constructor is replayed here.
 */
export function restoreCheckpointStatusEffect(Type, actor, target, record, source = null) {
  let context;
  for (
    let current = Type;
    typeof current === 'function' && !context;
    current = Object.getPrototypeOf(current)
  )
    context = statusTypes.get(current);
  if (!context) throw new TypeError('Checkpoint status requires a native status type');
  if (context.worldSnare)
    throw new TypeError('World snares require their source-validated checkpoint creator');
  if (context.actor !== actor) throw new TypeError('Checkpoint status owner does not match its type');
  const prototype = record && Object.getPrototypeOf(record);
  const fields = ['类型', '颜色', '图标', '持续时间', '剩余回合', '强度'];
  if (
    !record ||
    (prototype !== Object.prototype && prototype !== null) ||
    statusContexts.has(record) ||
    fields.some((key) => !Object.hasOwn(Object.getOwnPropertyDescriptor(record, key) ?? {}, 'value')) ||
    !['类型', '颜色', '图标'].every((key) => typeof record[key] === 'string') ||
    !Number.isSafeInteger(record.持续时间) ||
    record.持续时间 <= 0 ||
    !Number.isSafeInteger(record.剩余回合) ||
    record.剩余回合 < 0 ||
    !Number.isFinite(record.强度) ||
    record.强度 <= 0
  )
    throw new TypeError('Checkpoint status requires a valid plain record');
  const status = Object.create(Type.prototype);
  statusContexts.set(status, Object.freeze({ actor, ports: context.ports }));
  for (const key of fields) status[key] = record[key];
  Object.assign(status, { 来源: source, 关联怪物: target === actor ? null : target, 进度条实例: null });
  return status;
}

/** Presentation after checkpoint publication is separate from rule hydration. */
export function presentCheckpointStatusEffect(status) {
  const context = statusContexts.get(status);
  if (
    !context ||
    context.authoritative ||
    retiredStatuses.has(status) ||
    status.关联怪物 ||
    status.进度条实例
  )
    return;
  const Progress = context.ports.effects.getProgressType(context.actor);
  status.进度条实例 = new Progress({
    图标: status.图标,
    颜色: status.颜色,
    初始值: (status.剩余回合 / status.持续时间) * 100,
    标签: progressLabel(status, () => status.剩余回合),
  });
}

/** Authoritative hydration is not a new effect: no stacking, source replay, ticks or DOM creation. */
export function restoreActorStatusEffect(Type, actor, target, record, ports, source = null) {
  const status = Object.create(Type.prototype);
  statusContexts.set(status, Object.freeze({ actor, ports, authoritative: true }));
  Object.assign(status, {
    类型: record.类型,
    颜色: record.颜色,
    图标: record.图标,
    持续时间: record.持续时间,
    剩余回合: record.剩余回合,
    强度: record.强度,
    来源: source,
    关联怪物: target === actor ? null : target,
    进度条实例: null,
  });
  return status;
}

/** Move an already-live status to a new world lease without reapplying its initial effects.
 * Network snapshots must remain presentation-only and can never be promoted through this path.
 */
export function restoreLiveActorStatusEffect(Type, actor, target, previous, ports) {
  const context = statusContexts.get(previous);
  if (
    !context ||
    context.actor !== actor ||
    context.worldSnare ||
    context.authoritative ||
    retiredStatuses.has(previous) ||
    previous.关联怪物 !== target
  )
    throw new TypeError('Live status relocation requires its original actor and target');
  const status = restoreActorStatusEffect(Type, actor, target, previous, ports, previous.来源);
  statusContexts.set(status, Object.freeze({ actor, ports }));
  return status;
}

function entityStatuses(actor, status, { world, types }) {
  return status.关联怪物 instanceof types.pet ? actor.petStatuses : world.monsterStatuses;
}

function progressLabel(status, readRemaining) {
  return `${status.类型} ${readRemaining()}回合` + (status.强度 > 1 ? ` (强度 ${status.强度})` : '');
}

function updateProgress(actor, status, effects, readRemaining = () => status.剩余回合) {
  const progress = status.进度条实例;
  if (progress != null) {
    Reflect.apply(effects.getUpdateProgress(actor, progress), progress, [
      {
        数值: (readRemaining() / status.持续时间) * 100,
        标签: progressLabel(status, readRemaining),
      },
    ]);
  }
}

function applySource(actor, status, effects) {
  if (statusContexts.get(status)?.authoritative) return;
  if (hasArmorCharge(status)) return;
  const source = status.来源;
  if (source != null) Reflect.apply(effects.getApplySource(actor, source, status), source, []);
}

function isFireBlocked(actor, status, ports) {
  if (status.类型 !== '火焰') return false;
  if (!status.关联怪物) return actor.statuses.some((entry) => entry.类型 === '抗火');
  if (status.关联怪物.永久增益 && status.关联怪物.永久增益.some((buff) => buff.类型 === '永久抗火'))
    return true;
  const existing = entityStatuses(actor, status, ports).get(status.关联怪物);
  return !!existing && existing.类型 === '抗火';
}

function extinguishFire(actor, status, ports) {
  if (status.类型 !== '抗火') return;
  const { types, effects } = ports;
  if (!status.关联怪物) {
    const fire = actor.statuses.find((entry) => entry.类型 === '火焰');
    if (fire) {
      Reflect.apply(effects.getRemoveStatus(actor, fire), fire, []);
      effects.getNotify(actor).call(void 0, '抗火效果扑灭了你身上的火焰！', '成功');
    }
  } else {
    const existing = entityStatuses(actor, status, ports).get(status.关联怪物);
    if (existing && existing.类型 === '火焰') {
      Reflect.apply(effects.getRemoveStatus(actor, existing), existing, []);
      if (status.关联怪物 instanceof types.pet) {
        effects.getNotify(actor).call(void 0, `抗火效果扑灭了 ${status.关联怪物.名称} 身上的火焰！`, '成功');
      }
    }
  }
}

function mergeStrengthAndTurns(existing, incoming) {
  existing.剩余回合 = Math.max(existing.剩余回合, incoming.剩余回合);
  existing.强度 = Math.min(5, (existing.强度 || 1) + (incoming.强度 || 1));
}

function attachStatus(actor, status, definition, ports) {
  if (!shouldTickActorStatusEffect(status)) return;
  const { effects, types } = ports;
  // A fresh active source cannot overwrite or stack into a cold effect whose
  // own source is hidden. Anti-fire removal obeys the same suspension boundary.
  if (!status.关联怪物) {
    if (
      actor.statuses.some(
        (entry) =>
          (entry.类型 === status.类型 || (status.类型 === '抗火' && entry.类型 === '火焰')) &&
          !shouldTickActorStatusEffect(entry),
      )
    )
      return;
  } else {
    const existing = entityStatuses(actor, status, ports).get(status.关联怪物);
    if (existing && !shouldTickActorStatusEffect(existing)) return;
  }
  if (status.类型 === '恐惧' && status.关联怪物?.类型 === '恐惧怪物') return;
  if (status.类型 === '冻结' && status.关联怪物?.永久增益?.some((buff) => buff.类型 === '永久解冻'))
    return;
  if (isFireBlocked(actor, status, ports)) return;
  extinguishFire(actor, status, ports);
  // Player effects coexist in an array. Pets/monsters each have one map entry;
  // their stacking deliberately does not extend duration or apply the source.
  if (!status.关联怪物) {
    const existing = actor.statuses.find((entry) => entry.类型 === status.类型);
    if (existing) {
      mergeStrengthAndTurns(existing, status);
      existing.持续时间 = Math.max(existing.持续时间, status.持续时间);
      updateProgress(actor, existing, effects);
      return;
    }
    actor.statuses.push(status);
    const Progress = effects.getProgressType(actor);
    status.进度条实例 = new Progress({
      图标: definition.icon,
      颜色: definition.color,
      初始值: 100,
      标签: progressLabel(status, () => status.剩余回合),
    });
    applySource(actor, status, effects);
  } else {
    const statuses = entityStatuses(actor, status, ports);
    const existing = statuses.get(status.关联怪物);
    if (existing && existing.类型 === status.类型) {
      mergeStrengthAndTurns(existing, status);
      if (status.关联怪物 instanceof types.monster) {
        const target = status.关联怪物;
        Reflect.apply(effects.getReceiveStatus(actor, target), target, [existing]);
      }
      Reflect.apply(effects.getTickStatus(actor, status), status, []);
      status.剩余回合++;
      return;
    }
    statuses.set(status.关联怪物, status);
    if (status.关联怪物 instanceof types.monster) {
      const target = status.关联怪物;
      Reflect.apply(effects.getReceiveStatus(actor, target), target, [status]);
    }
  }
}

function initializeNativeStatus(status, actor, target, definition, ports, worldSnare = null) {
  statusContexts.set(
    status,
    Object.freeze(worldSnare ? { actor: null, ports, worldSnare: true } : { actor, ports }),
  );
  if (worldSnare) worldSnareLeases.set(status, worldSnare);
  const { type, color, icon, duration, remainingTurns = null, source = null, strength = 1 } = definition;
  Object.assign(status, {
    类型: type,
    剩余回合: remainingTurns || duration,
    来源: source,
    持续时间: duration,
    关联怪物: target === actor ? null : target,
    颜色: color,
    图标: icon,
    强度: strength,
  });
  if (!shouldTickActorStatusEffect(status)) return;
  worldSnare?.created(status, target);
  attachingStatuses.set(status, true);
  try {
    attachStatus(actor, status, definition, ports);
  } finally {
    attachingStatuses.delete(status);
  }
}

function assertWorldSnareDefinition(scope, target, definition, restoring = false) {
  const { type, color, icon, duration, remainingTurns, source, strength } = definition;
  if (
    type !== '牵制' ||
    color !== '#FFFFFF' ||
    icon !== '网' ||
    source !== null ||
    !Number.isSafeInteger(duration) ||
    duration <= 0 ||
    !(remainingTurns === null || (Number.isSafeInteger(remainingTurns) && remainingTurns >= 0)) ||
    !Number.isSafeInteger(strength) ||
    strength < 1 ||
    strength > (restoring ? 5 : 1) ||
    !scope.accept(target, definition, restoring)
  )
    throw new TypeError('World snare requires its exact native monster, source and definition');
}

/** The same attachment/stacking/tick/removal leaves, but no actor capability.
 * Its source adapter certifies the actual native floor, monster and trap; no
 * player, pet, ghost, damaging status or non-null source is admitted here.
 */
export function createWorldSnareStatusType(ports, scope) {
  if (
    !ports?.world ||
    !ports.types ||
    !ports.effects ||
    !scope ||
    !['accept', 'current', 'created', 'retired'].every((key) => typeof scope[key] === 'function')
  )
    throw new TypeError('World snare requires explicit native source capabilities');
  const Type = class 世界渔网状态效果 extends ActorStatusEffect {
    constructor(
      type,
      color,
      icon,
      duration,
      remainingTurns = null,
      source = null,
      target = null,
      strength = 1,
    ) {
      const definition = { type, color, icon, duration, remainingTurns, source, strength };
      assertWorldSnareDefinition(scope, target, definition);
      // Returning the new native instance does not relax ActorStatusEffect's
      // explicit-body constructor or give this world origin any player fields.
      const status = Object.create(Type.prototype);
      initializeNativeStatus(status, null, target, definition, ports, scope);
      if (shouldTickActorStatusEffect(status) && !isActorStatusActive(status))
        retireActorStatusEffect(status);
      return status;
    }
  };
  statusTypes.set(Type, { actor: null, ports, scope, worldSnare: true });
  return Type;
}

function hydrateWorldSnare(Type, target, record, previous = null) {
  const context = statusTypes.get(Type),
    fields = ['类型', '颜色', '图标', '持续时间', '剩余回合', '强度'];
  if (
    !context?.worldSnare ||
    !record ||
    (!previous &&
      ((Object.getPrototypeOf(record) !== Object.prototype && Object.getPrototypeOf(record) !== null) ||
        statusContexts.has(record))) ||
    fields.some((key) => !Object.hasOwn(Object.getOwnPropertyDescriptor(record, key) ?? {}, 'value'))
  )
    throw new TypeError('World snare hydration requires a plain checkpoint or certified live status');
  const definition = {
    type: record.类型,
    color: record.颜色,
    icon: record.图标,
    duration: record.持续时间,
    remainingTurns: record.剩余回合,
    source: null,
    strength: record.强度,
  };
  assertWorldSnareDefinition(context.scope, target, definition, true);
  const status = Object.create(Type.prototype);
  statusContexts.set(status, Object.freeze({ actor: null, ports: context.ports, worldSnare: true }));
  worldSnareLeases.set(status, context.scope);
  for (const key of fields) status[key] = record[key];
  Object.assign(status, { 来源: null, 关联怪物: target, 进度条实例: null });
  context.scope.created(status, target);
  return status;
}

/** Quiet disk hydration; it neither attaches nor publishes map membership. */
export function restoreCheckpointWorldSnareStatusEffect(Type, target, record) {
  if (record?.source !== null)
    throw new TypeError('A checkpoint world snare cannot carry an executable item source');
  return hydrateWorldSnare(Type, target, record);
}

/** A source-validated relocation, never promotion of an authoritative DTO. */
export function restoreLiveWorldSnareStatusEffect(Type, target, previous) {
  const context = statusContexts.get(previous);
  if (
    !context?.worldSnare ||
    context.authoritative ||
    retiredStatuses.has(previous) ||
    !worldSnareLeases.has(previous) ||
    previous.关联怪物 !== target ||
    previous.来源 !== null
  )
    throw new TypeError('World snare relocation requires its original live source receipt');
  return hydrateWorldSnare(Type, target, previous, previous);
}

/**
 * A status belongs to an explicit actor and targets that actor or an entity.
 * Chinese fields/methods are the existing save/entity protocol, not global state.
 * 关联怪物 is retained as the mutable wire field (also used for pets); null is its
 * player representation, never an implicit choice of the application's player.
 * Effect selectors receive the owner so independent actors can supply their own
 * damage, UI and source callbacks without replacing any runtime singleton.
 */
export class ActorStatusEffect {
  constructor(actor, target, definition, ports) {
    if (!actor || arguments.length < 4)
      throw new TypeError('Status owner, target and ports must be explicit');
    initializeNativeStatus(this, actor, target, definition, ports);
  }

  更新状态() {
    if (retiredStatuses.has(this)) return;
    if (statusContexts.get(this)?.authoritative) return;
    if (!shouldTickActorStatusEffect(this)) return;
    if (
      isWorldSnareStatusEffect(this) &&
      !worldSnareLeases.get(this).current(this, attachingStatuses.has(this))
    ) {
      retireActorStatusEffect(this);
      return;
    }
    const { actor, ports } = statusContexts.get(this);
    const { effects } = ports;
    let remaining = Math.max(0, this.剩余回合 - 1);
    this.剩余回合 = remaining;
    applyStatusTickEffects(actor, this, ports);
    // Damage may synchronously down the native owner and remove this very status. Its old
    // progress/source tail must not reapply a potion or armor grant after death cleanup.
    if (retiredStatuses.has(this)) return;
    // Burning thaws a frozen player one extra turn. v1535 also applied the owner's fire to frozen
    // pets/monsters and left progress/expiry on the pre-thaw count, letting the counter go negative.
    if (this.类型 === '冻结' && !this.关联怪物 && actor.statuses.some((entry) => entry.类型 === '火焰')) {
      remaining = Math.max(0, remaining - 1);
      this.剩余回合 = remaining;
    }
    if (!this.关联怪物) {
      // Tick computes the percentage even when no progress instance exists.
      const percentage = (remaining / this.持续时间) * 100;
      const progress = this.进度条实例;
      if (progress != null)
        Reflect.apply(effects.getUpdateProgress(actor, progress), progress, [
          {
            数值: percentage,
            标签: progressLabel(this, () => remaining),
          },
        ]);
    }
    if (remaining === 0) Reflect.apply(effects.getRemoveStatus(actor, this), this, []);
    else applySource(actor, this, effects);
  }

  移除状态() {
    if (retiredStatuses.has(this)) return;
    if (!shouldTickActorStatusEffect(this)) return;
    if (
      isWorldSnareStatusEffect(this) &&
      !worldSnareLeases.get(this).current(this, attachingStatuses.has(this))
    ) {
      retireActorStatusEffect(this);
      return;
    }
    const { actor, ports, authoritative } = statusContexts.get(this);
    const { effects } = ports;
    const source = this.来源;
    const chargeRemoved = !authoritative && removeArmorCharge(this, actor);
    if (source != null && !authoritative && !chargeRemoved)
      Reflect.apply(effects.getRemoveSource(actor, source, this), source, []);
    if (!this.关联怪物) {
      const previous = actor.statuses;
      const next = previous.filter((entry) => entry !== this);
      actor.statuses = next;
      replaceNativeStatusContainer(previous, next);
    } else {
      const statuses = entityStatuses(actor, this, ports);
      if (statuses.get(this.关联怪物) === this) statuses.delete(this.关联怪物);
    }
    if (this.进度条实例) {
      const progress = this.进度条实例;
      Reflect.apply(effects.getDestroyProgress(actor, progress), progress, []);
      this.进度条实例 = null;
    }
    if (isWorldSnareStatusEffect(this)) retireActorStatusEffect(this);
  }
}

/** Legacy eight-argument entity API backed by one explicit owner and status domain. */
export function createActorStatusType(actor, ports) {
  const Type = class 状态效果 extends ActorStatusEffect {
    constructor(类型, 颜色, 图标, 持续时间, 剩余回合 = null, 来源 = null, 关联实体 = null, 强度 = 1) {
      super(
        actor,
        关联实体,
        {
          type: 类型,
          color: 颜色,
          icon: 图标,
          duration: 持续时间,
          remainingTurns: 剩余回合,
          source: 来源,
          strength: 强度,
        },
        ports,
      );
    }
  };
  statusTypes.set(Type, { actor, ports });
  return Type;
}
