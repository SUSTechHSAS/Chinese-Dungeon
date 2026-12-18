import { isWorldActor } from './actor-rules.js';
import { getLocalActor } from './actor-directory.js';
import { getWorldFloorEpoch } from './world-floor-lifetime.js';
import { isWorldActorPresent } from './world-actor-presence.js';
import {
  getWorldActorMonsterDamageCredit,
  getWorldActorMonsterDamageCheck,
  invokeWorldActorMonsterDamage,
} from './monster-damage-credit.js';
import { getItemOwner } from '../features/items/ownership.js';
import { countInventoryGold } from '../features/inventory/currency.js';
import { calculateEndingRating } from '../features/game/ending-rating.js';
import { isHardcoreDefeat } from '../features/game/ending-summary.js';
import { checkVictoryConditions } from '../features/player/victory-conditions.js';
import {
  interactWithTrophy,
  interactWithVictoryFlag,
} from '../features/items/special-object-interactions.js';
import { generateDeathCertificateWithRuntime } from './death-signatures.js';
import { runtimeDateNow } from './runtime-clock.js';
import { validateHostEndingShape } from '../persistence/host-ending.js';
import { isEndingView, isEndingConfirmData } from '../features/network/ending-state.js';

const authorities = new WeakMap();
const continuationTokens = new WeakMap();
const restoreTokens = new WeakMap();
const normalCohortTokens = new WeakMap();
const failure = (code) => ({ used: false, code });
const requireValue = (condition, code = 'ENDING_SOURCE_INVALID') => {
  if (!condition) throw Object.assign(new TypeError('Native ending: ' + code), { code });
};
const own = (value, key) => {
  const descriptor = value && Object.getOwnPropertyDescriptor(value, key);
  requireValue(descriptor && Object.hasOwn(descriptor, 'value'));
  return descriptor.value;
};
const point = (value, size) =>
  value &&
  Number.isSafeInteger(value.x) &&
  Number.isSafeInteger(value.y) &&
  value.x >= 0 &&
  value.y >= 0 &&
  value.x < size &&
  value.y < size;
const identity = (item) => {
  const uid = own(item, '唯一标识');
  requireValue(typeof uid === 'symbol');
  const id = String(uid);
  requireValue(id.length <= 256);
  return { uid, id };
};
function current(authority) {
  const { runtime, host } = authority;
  return (
    authority.active &&
    authorities.get(runtime) === authority &&
    !runtime.disposed &&
    runtime.nativeHost === host &&
    !host.closed &&
    runtime.players === authority.directory &&
    runtime.state === authority.state &&
    runtime.state.world === authority.world &&
    runtime.state.game === authority.game &&
    runtime.types === authority.types &&
    runtime.rules === authority.rules &&
    runtime.data === authority.data &&
    runtime.platform === authority.platform &&
    Object.entries(authority.constructors).every(([name, Type]) => runtime.types[name] === Type) &&
    runtime.players.localIsObserver === true &&
    !runtime.state.network?.联机模式
  );
}
function viewFloor(authority, floor) {
  const { world } = authority;
  if (world.当前层数 === floor)
    return { dungeon: world.地牢, rooms: world.房间列表, monsters: world.所有怪物 };
  const cached = world.所有地牢层.get(floor);
  return cached ? { dungeon: cached.地牢数组, rooms: cached.房间列表, monsters: cached.所有怪物 } : null;
}
function finalRoom(rooms) {
  const matches = rooms.filter(
    (room) =>
      room.id === 4 &&
      room.名称 === '最终秘室' &&
      room.x === 80 &&
      room.y === 45 &&
      room.w === 17 &&
      room.h === 17,
  );
  requireValue(matches.length === 1, 'ENDING_FINAL_ROOM_INVALID');
  return matches[0];
}
function insideRoom(value, room) {
  return value.x >= room.x && value.y >= room.y && value.x < room.x + room.w && value.y < room.y + room.h;
}
function sourceCurrent(source, executing = false) {
  const { authority, dungeon, room } = source;
  if (!current(authority) || source.invalid || authority.final !== source) return false;
  const view = viewFloor(authority, 15);
  if (
    !view ||
    view.dungeon !== dungeon ||
    !view.rooms.includes(room) ||
    source.Type !== authority.types.王座守护者
  )
    return false;
  if (!executing) return true;
  return (
    authority.world.当前层数 === 15 &&
    authority.world.地牢 === dungeon &&
    getWorldFloorEpoch(authority.runtime) === source.epoch
  );
}
function actorCurrent(authority, actor, attributes) {
  return isWorldActor(authority.runtime, actor) && actor.attributes === attributes;
}
function notify(authority, actor, content, type = '信息') {
  authority.runtime.events?.emit?.('actor:notification', { id: actor.id, content, type });
}
function cancelJobs(source, actor = null) {
  for (const [id, job] of source.jobs)
    if (!actor || job.actor === actor) {
      source.jobs.delete(id);
      source.authority.runtime.platform.clearTimeout(id);
    }
}
function requireLivingSource(source, duringDamage = false) {
  requireValue(sourceCurrent(source, true), 'ENDING_THRONE_LEASE_STALE');
  const monster = source.monster;
  requireValue(
    monster &&
      Object.getPrototypeOf(monster) === source.Type.prototype &&
      own(monster, '基础生命值') === 800 &&
      Number.isFinite(own(monster, '当前生命值')) &&
      point(monster, source.dungeon.length),
    'ENDING_THRONE_SOURCE_INVALID',
  );
  requireValue(
    source.Type.prototype.受伤 === source.method &&
      (!Object.hasOwn(monster, '受伤') || own(monster, '受伤') === source.wrapper),
    'ENDING_THRONE_METHOD_CHANGED',
  );
  if (duringDamage && source.damage && monster.当前生命值 <= 0) return;
  if (source.damage || source.actionDepth > 0) {
    requireValue(
      monster.当前生命值 > 0 && viewFloor(source.authority, 15).monsters.includes(monster),
      'ENDING_THRONE_SOURCE_INVALID',
    );
    return;
  }
  requireValue(
    monster.当前生命值 > 0 &&
      source.dungeon[monster.y]?.[monster.x]?.关联怪物 === monster &&
      viewFloor(source.authority, 15).monsters.includes(monster),
    'ENDING_THRONE_SOURCE_INVALID',
  );
}
function requireTrophy(source) {
  const trophy = source.trophy;
  requireValue(
    sourceCurrent(source) &&
      source.dead &&
      trophy &&
      Object.getPrototypeOf(trophy.item) === source.authority.types.奖杯物品.prototype &&
      own(trophy.item, '唯一标识') === trophy.uid &&
      own(trophy.item, 'x') === trophy.x &&
      own(trophy.item, 'y') === trophy.y &&
      !getItemOwner(trophy.item) &&
      source.dungeon[trophy.y]?.[trophy.x]?.关联物品 === trophy.item &&
      insideRoom(trophy, source.room),
    'ENDING_TROPHY_SOURCE_INVALID',
  );
  return trophy;
}
function captureTrophy(source, item) {
  requireValue(
    Object.getPrototypeOf(item) === source.authority.types.奖杯物品.prototype && !getItemOwner(item),
  );
  const x = own(item, 'x'),
    y = own(item, 'y');
  requireValue(
    point({ x, y }, source.dungeon.length) &&
      insideRoom({ x, y }, source.room) &&
      source.dungeon[y]?.[x]?.关联物品 === item,
    'ENDING_TROPHY_PLACEMENT_INVALID',
  );
  return { item, x, y, ...identity(item) };
}
function makeFinalSource(authority, monster, restoring = false) {
  const view = viewFloor(authority, 15);
  requireValue(
    view &&
      Array.isArray(view.dungeon) &&
      view.dungeon.length <= 512 &&
      view.dungeon.every((row) => Array.isArray(row) && row.length === view.dungeon.length),
  );
  const Type = authority.types.王座守护者;
  const room = finalRoom(view.rooms);
  requireValue(
    typeof Type === 'function' &&
      monster &&
      Object.getPrototypeOf(monster) === Type.prototype &&
      monster.基础生命值 === 800 &&
      monster.当前生命值 > 0 &&
      point(monster, view.dungeon.length) &&
      view.dungeon[monster.y]?.[monster.x]?.关联怪物 === monster &&
      view.monsters.includes(monster),
  );
  requireValue(view.monsters.filter((value) => Object.getPrototypeOf(value) === Type.prototype).length === 1);
  if (!restoring) requireValue(monster.x === 85 && monster.y === 50, 'ENDING_THRONE_BIRTH_INVALID');
  requireValue(!Object.hasOwn(monster, '受伤'), 'ENDING_THRONE_METHOD_CHANGED');
  return {
    authority,
    dungeon: view.dungeon,
    room,
    Type,
    monster,
    method: Type.prototype.受伤,
    wrapper: null,
    dead: false,
    invalid: false,
    damage: null,
    trophy: null,
    createdTrophy: null,
    x: monster.x,
    y: monster.y,
    epoch: getWorldFloorEpoch(authority.runtime),
    jobs: new Map(),
    actionDepth: 0,
  };
}
function wrapFinalSource(source) {
  const { authority } = source;
  source.wrapper = function nativeThroneDamage(...args) {
    if (this !== source.monster || source.dead || source.damage || !sourceCurrent(source, true)) return false;
    const rawSource = args[1];
    const credited = getWorldActorMonsterDamageCredit(authority.runtime, this, rawSource);
    const body = authority.directory
      .list()
      .find((member) => isWorldActor(authority.runtime, member) && member.position === rawSource);
    const owner = rawSource && typeof rawSource === 'object' ? getItemOwner(rawSource) : null;
    const weaponOwner =
      owner &&
      isWorldActor(authority.runtime, owner) &&
      rawSource instanceof authority.types.武器类 &&
      owner.inventory.get(rawSource.唯一标识) === rawSource
        ? owner
        : null;
    const actor = credited ?? body ?? weaponOwner;
    if (
      !actor ||
      actor.attributes.当前生命值 <= 0 ||
      !authority.ready(actor.id) ||
      hasWorldEnding(authority.runtime)
    )
      return false;
    const ingressCheck = getWorldActorMonsterDamageCheck(authority.runtime, this, args[1]);
    ingressCheck?.();
    requireLivingSource(source);
    source.damage = { actor, attributes: actor.attributes, argument: args[1] };
    try {
      const result = invokeWorldActorMonsterDamage(
        authority.runtime,
        actor,
        this,
        source.method,
        args,
        () => {
          ingressCheck?.();
          requireValue(
            actorCurrent(authority, actor, source.damage?.attributes),
            'ENDING_DAMAGE_ACTOR_STALE',
          );
          requireLivingSource(source, true);
        },
      );
      if (this.当前生命值 <= 0) {
        requireValue(source.createdTrophy, 'ENDING_TROPHY_NOT_GENERATED');
        source.trophy = captureTrophy(source, source.createdTrophy);
        requireValue(
          !viewFloor(authority, 15).monsters.includes(this) &&
            source.dungeon[this.y]?.[this.x]?.关联怪物 !== this,
          'ENDING_THRONE_DEATH_NOT_SETTLED',
        );
        source.x = this.x;
        source.y = this.y;
        source.dead = true;
        cancelJobs(source);
        source.monster = null;
      }
      return result;
    } catch (error) {
      source.invalid = true;
      authority.onFatal(error);
      throw error;
    } finally {
      source.damage = null;
      source.createdTrophy = null;
    }
  };
  Object.defineProperty(source.monster, '受伤', {
    configurable: true,
    writable: true,
    enumerable: true,
    value: source.wrapper,
  });
}

/** One independent final source/ending domain, not an NPC, upgrade or recovery permission. */
export function registerWorldFinalEndingHost(runtime, host, options = {}) {
  if (runtime.players?.localIsObserver !== true || runtime.nativeHost !== host || host.closed) return false;
  requireValue(!authorities.has(runtime), 'ENDING_HOST_ALREADY_REGISTERED');
  const authority = {
    runtime,
    host,
    state: runtime.state,
    world: runtime.state.world,
    game: runtime.state.game,
    types: runtime.types,
    rules: runtime.rules,
    data: runtime.data,
    platform: runtime.platform,
    constructors: Object.fromEntries(
      ['王座守护者', '奖杯物品', '旗帜', '墓碑', '单元格', '武器类'].map((name) => [
        name,
        runtime.types[name],
      ]),
    ),
    directory: runtime.players,
    active: true,
    final: null,
    session: null,
    nextId: 0,
    ready: options.ready ?? (() => false),
    isDowned: options.isDowned ?? ((actor) => actor.attributes.当前生命值 <= 0),
    continue: options.continue ?? (() => failure('ENDING_CONTINUATION_UNAVAILABLE')),
    onFatal:
      options.onFatal ??
      ((error) => {
        runtime.platform.console.error(error);
        host.dispose();
      }),
    off: [],
  };
  authorities.set(runtime, authority);
  authority.off.push(
    runtime.events.on('team:arrived', () => {
      if (authority.final) cancelJobs(authority.final);
    }),
  );
  return true;
}
export function cancelWorldFinalEndingHost(runtime, host) {
  const authority = authorities.get(runtime);
  if (!authority || authority.host !== host) return false;
  if (authority.final) cancelJobs(authority.final);
  releaseLocks(authority.session);
  authority.active = false;
  for (const off of authority.off) off();
  authorities.delete(runtime);
  return true;
}
export function prepareFinalEndingRespawn(runtime, host) {
  const authority = authorities.get(runtime);
  requireValue(authority?.host === host && current(authority), 'ENDING_SOURCE_REPLACED');
  const source = authority.final;
  if (authority.world.当前层数 !== 15 || !source) return null;
  requireValue(!source.damage && !source.actionDepth, 'ENDING_THRONE_ACTION_PENDING');
  if (source.dead) requireTrophy(source);
  else requireLivingSource(source);
  return () => {
    requireValue(authority.world.当前层数 === 15 && sourceCurrent(source), 'ENDING_SOURCE_REPLACED');
    cancelJobs(source);
    source.epoch = getWorldFloorEpoch(runtime);
  };
}

export function armWorldFinalEnding(runtime, host, restoring = false) {
  const authority = authorities.get(runtime);
  if (!authority || authority.host !== host || !current(authority)) return false;
  const view = viewFloor(authority, 15);
  if (!view) return false;
  if (authority.final && authority.final.dungeon !== view.dungeon) {
    requireValue(!authority.session?.active, 'ENDING_SOURCE_REPLACED');
    cancelJobs(authority.final);
    authority.final = null;
    authority.session = null;
  }
  if (authority.final) {
    requireValue(sourceCurrent(authority.final), 'ENDING_SOURCE_REPLACED');
    if (authority.world.当前层数 === 15) authority.final.epoch = getWorldFloorEpoch(runtime);
    return true;
  }
  const bosses = view.monsters.filter(
    (monster) => Object.getPrototypeOf(monster) === authority.types.王座守护者.prototype,
  );
  if (!bosses.length) {
    requireValue(
      !view.dungeon.some((row) =>
        row.some(
          (cell) =>
            cell.关联物品 && Object.getPrototypeOf(cell.关联物品) === authority.types.奖杯物品.prototype,
        ),
      ),
      'ENDING_LEGACY_THRONE_HISTORY_UNPROVEN',
    );
    return false;
  }
  requireValue(bosses.length === 1, 'ENDING_THRONE_SOURCE_INVALID');
  const source = makeFinalSource(authority, bosses[0], restoring || authority.world.当前层数 !== 15);
  authority.final = source;
  wrapFinalSource(source);
  return true;
}
/** Only actual floor departure retires these source callbacks; the cached source/receipt survives. */
export function cancelWorldFinalEndingFloorWork(runtime, host) {
  const authority = authorities.get(runtime);
  if (!authority || authority.host !== host || !current(authority)) return false;
  requireValue(!authority.final?.damage && !authority.final?.actionDepth, 'ENDING_THRONE_ACTION_PENDING');
  if (authority.final) cancelJobs(authority.final);
  return true;
}
export function getWorldThroneDamageActor(runtime, monster, argument) {
  const source = authorities.get(runtime)?.final;
  const actor = getWorldActorMonsterDamageCredit(runtime, monster, argument);
  return source &&
    source.monster === monster &&
    source.damage?.actor === actor &&
    source.damage.argument === argument &&
    sourceCurrent(source, true)
    ? actor
    : null;
}
export function getWorldThroneActionActor(runtime, monster, actor) {
  const authority = authorities.get(runtime),
    source = authority?.final;
  if (!source || source.monster !== monster || !sourceCurrent(source, true)) return null;
  if (source.damage?.actor === actor) return actor;
  const eligible = (candidate) =>
    isWorldActor(runtime, candidate) &&
    candidate.attributes.当前生命值 > 0 &&
    candidate.attributes.允许移动 === 0 &&
    authority.ready(candidate.id) &&
    !hasWorldEnding(runtime);
  if (actor !== getLocalActor(runtime)) return eligible(actor) ? actor : null;
  const bodies = authority.directory.list().filter(eligible);
  const target = monster.目标;
  const exact = target && bodies.find((body) => body.position.x === target.x && body.position.y === target.y);
  if (exact) return exact;
  return bodies.reduce(
    (best, body) =>
      !best ||
      Math.abs(body.position.x - monster.x) + Math.abs(body.position.y - monster.y) <
        Math.abs(best.position.x - monster.x) + Math.abs(best.position.y - monster.y)
        ? body
        : best,
    null,
  );
}
/** One original synchronous AI/skill body owns its relocation window; timers must acquire a new one. */
export function runWorldThroneAction(runtime, monster, actor, callback) {
  if (runtime.players?.localIsObserver !== true) return callback(actor);
  const selected = getWorldThroneActionActor(runtime, monster, actor);
  if (!selected) return false;
  const source = authorities.get(runtime).final;
  requireLivingSource(source, source.damage != null);
  source.actionDepth++;
  try {
    return callback(selected);
  } finally {
    source.actionDepth--;
    if (
      !source.actionDepth &&
      !source.damage &&
      sourceCurrent(source, true) &&
      source.monster?.当前生命值 > 0
    )
      requireLivingSource(source);
  }
}
/** Fresh ports capture only this real body and this living/death-transaction source. */
export function getWorldThroneExecutionScope(runtime, actor, monster) {
  const source = authorities.get(runtime)?.final;
  if (!source || source.monster !== monster || !isWorldActor(runtime, actor) || !sourceCurrent(source, true))
    return null;
  const attributes = actor.attributes;
  const assert = () => {
    requireValue(actorCurrent(source.authority, actor, attributes), 'ENDING_THRONE_ACTOR_STALE');
    requireValue(
      source.damage?.actor === actor ||
        (attributes.当前生命值 > 0 && source.authority.ready(actor.id) && !hasWorldEnding(runtime)),
      'ENDING_THRONE_ACTOR_STALE',
    );
    requireLivingSource(source, source.damage?.actor === actor);
  };
  assert();
  return {
    assert,
    /** Restricted area work belongs to this qualified source, never to a victim's HP/identity.
     * Keep the existing actor-bound lease for damage credit, placement and trophy settlement.
     */
    captureAreaScope() {
      assert();
      const epoch = source.epoch;
      const assertArea = () => {
        requireValue(epoch === source.epoch && !hasWorldEnding(runtime), 'ENDING_THRONE_AREA_STALE');
        requireLivingSource(source);
      };
      const areaCurrent = () => {
        try {
          assertArea();
          return true;
        } catch {
          return false;
        }
      };
      return {
        assert: assertArea,
        current: areaCurrent,
        schedule(callback, delay, ...args) {
          assertArea();
          requireValue(
            typeof callback === 'function' && Number.isFinite(delay) && delay >= 0 && delay <= 60000,
          );
          let id;
          id = runtime.platform.setTimeout(() => {
            source.jobs.delete(id);
            if (!areaCurrent()) return;
            // The source owns only this relocation window. No retired player can acquire
            // inventory/reward capabilities, and every recipient is checked independently.
            source.actionDepth++;
            try {
              callback(...args);
            } finally {
              source.actionDepth--;
              if (!source.actionDepth && !source.damage && areaCurrent()) requireLivingSource(source);
            }
          }, delay);
          source.jobs.set(id, { actor: null, epoch, kind: 'area' });
          return id;
        },
      };
    },
    current() {
      return (
        sourceCurrent(source, true) &&
        !source.dead &&
        source.monster === monster &&
        monster.当前生命值 > 0 &&
        actorCurrent(source.authority, actor, attributes) &&
        attributes.当前生命值 > 0 &&
        source.authority.ready(actor.id) &&
        !hasWorldEnding(runtime)
      );
    },
    schedule(callback, delay, ...args) {
      assert();
      requireValue(typeof callback === 'function' && Number.isFinite(delay) && delay >= 0 && delay <= 60000);
      const epoch = source.epoch;
      let id;
      id = runtime.platform.setTimeout(() => {
        source.jobs.delete(id);
        if (
          epoch !== source.epoch ||
          !sourceCurrent(source, true) ||
          source.dead ||
          monster.当前生命值 <= 0 ||
          !actorCurrent(source.authority, actor, attributes) ||
          attributes.当前生命值 <= 0 ||
          !source.authority.ready(actor.id) ||
          hasWorldEnding(runtime)
        )
          return;
        assert();
        runWorldThroneAction(runtime, monster, actor, () => callback(...args));
      }, delay);
      source.jobs.set(id, { actor, epoch });
      return id;
    },
    createTrophy(factory) {
      assert();
      requireValue(
        source.damage?.actor === actor && monster.当前生命值 <= 0 && !source.createdTrophy,
        'ENDING_TROPHY_CREATION_NOT_AUTHORIZED',
      );
      const item = factory();
      requireValue(Object.getPrototypeOf(item) === runtime.types.奖杯物品.prototype && !getItemOwner(item));
      source.createdTrophy = item;
      return item;
    },
    placeTrophy(item, room, placeCallback) {
      assert();
      requireValue(
        source.createdTrophy === item &&
          source.damage?.actor === actor &&
          room === source.room &&
          monster.当前生命值 <= 0,
        'ENDING_TROPHY_PLACEMENT_NOT_AUTHORIZED',
      );
      const result = placeCallback();
      captureTrophy(source, item);
      return result;
    },
  };
}
export function hasWorldEnding(runtime) {
  return authorities.get(runtime)?.session?.active === true;
}
export function hasWorldHardcoreDefeat(runtime) {
  const session = authorities.get(runtime)?.session;
  return session?.active === true && session.kind === 'hardcoreDefeat';
}

function deathReason(source) {
  if (typeof source === 'string' && source) return source.slice(0, 8192);
  if (source && typeof source === 'object') {
    // Original death presentation uses the native source type. Do not run a supplied getter.
    for (let value = source, depth = 0; value && depth < 8; value = Object.getPrototypeOf(value), depth++) {
      const descriptor = Object.getOwnPropertyDescriptor(value, '类型');
      if (!descriptor) continue;
      return Object.hasOwn(descriptor, 'value') && typeof descriptor.value === 'string' && descriptor.value
        ? `被 ${descriptor.value} 击败`.slice(0, 8192)
        : '未知';
    }
  }
  return '未知';
}

/** The actual damage provider records only this body's original source; no wire cause is accepted. */
export function recordWorldHardcoreDeath(runtime, actor, source) {
  const authority = authorities.get(runtime);
  if (
    !authority ||
    !current(authority) ||
    authority.game.自定义游戏设置?.极限模式 !== true ||
    !isWorldActor(runtime, actor) ||
    !Number.isFinite(actor.attributes.当前生命值) ||
    actor.attributes.当前生命值 > 0 ||
    !authority.isDowned(actor) ||
    hasWorldHardcoreDefeat(runtime)
  )
    return false;
  actor.lastDeath = Object.freeze({
    层数: authority.world.当前层数,
    x: actor.position.x,
    y: actor.position.y,
    原因: deathReason(source),
  });
  return true;
}
/** A scheduled telegraph is not an input lock: players must still be able to dodge it. */
export function isWorldEndingExecutionBusy(runtime) {
  const authority = authorities.get(runtime);
  return Boolean(authority?.session?.busy || authority?.final?.damage || authority?.final?.actionDepth);
}
export function isWorldEndingBusy(runtime) {
  const authority = authorities.get(runtime);
  return isWorldEndingExecutionBusy(runtime) || Boolean(authority?.final?.jobs.size);
}
function releaseLocks(session) {
  if (!session) return;
  for (const record of session.records.values())
    if (record.locked) {
      requireValue(
        record.actor.attributes === record.attributes && record.attributes.允许移动 >= 1,
        'ENDING_LOCK_STALE',
      );
      record.attributes.允许移动--;
      record.locked = false;
    }
}
function reserveRevision(authority, session, increments) {
  if (
    Number.isSafeInteger(session.revision) &&
    session.revision >= 0 &&
    session.revision <= Number.MAX_SAFE_INTEGER - increments
  )
    return;
  const error = Object.assign(new RangeError('Native ending: ENDING_REVISION_EXHAUSTED'), {
    code: 'ENDING_REVISION_EXHAUSTED',
  });
  // Retire before any consent write, unlock or floor mutation can exceed its receipt.
  authority.onFatal(error);
  throw error;
}
function sessionSourceCurrent(authority, session) {
  const view = viewFloor(authority, session.floor);
  if (session.kind === 'hardcoreDefeat') {
    const actors = authority.directory.list();
    return (
      current(authority) &&
      authority.game.自定义游戏设置?.极限模式 === true &&
      authority.world.当前层数 === session.floor &&
      view?.dungeon === session.dungeon &&
      actors.every((actor) => {
        const record = session.records.get(actor.id);
        return (
          isWorldActor(authority.runtime, actor) &&
          record?.actor === actor &&
          record.attributes === actor.attributes &&
          Number.isFinite(actor.attributes.当前生命值) &&
          actor.attributes.当前生命值 <= 0 &&
          authority.isDowned(actor)
        );
      }) &&
      [...session.records.values()].every(
        (record) =>
          !record.locked && !record.accepted && (record.actor === null || actors.includes(record.actor)),
      )
    );
  }
  return (
    current(authority) &&
    view?.dungeon === session.dungeon &&
    session.dungeon[session.source.y]?.[session.source.x]?.关联物品 === session.source.item &&
    session.source.item.唯一标识 === session.source.uid &&
    session.source.item.x === session.source.x &&
    session.source.item.y === session.source.y &&
    !getItemOwner(session.source.item)
  );
}
function endingReady(authority, actor) {
  return (
    isWorldActor(authority.runtime, actor) &&
    isWorldActorPresent(authority.runtime, actor) &&
    actor.attributes.当前生命值 > 0 &&
    actor.attributes.允许移动 === 0 &&
    !actor.isGrappling &&
    !actor.isTeleporting &&
    !actor.isPlacingObstacle &&
    !actor.itemTargetHandler &&
    authority.ready(actor.id)
  );
}
/** All retained bodies still own a strict ending record and exactly one ending lock. Only a
 * physically present body must also be ready to act; absence never changes HP or consent. */
function endingRecordFreezable(authority, actor) {
  return (
    isWorldActor(authority.runtime, actor) &&
    actor.attributes.允许移动 === 0 &&
    (!isWorldActorPresent(authority.runtime, actor) || endingReady(authority, actor))
  );
}
function sameEndingCohort(left, right) {
  return left.length === right.length && left.every((actor) => right.includes(actor));
}
function presentEndingActors(authority, actors) {
  return actors.filter(
    (actor) => isWorldActor(authority.runtime, actor) && isWorldActorPresent(authority.runtime, actor),
  );
}
function presentEndingRecords(authority, records) {
  return records.filter(
    (record) =>
      isWorldActor(authority.runtime, record.actor) && isWorldActorPresent(authority.runtime, record.actor),
  );
}
function normalEndingCohortToken(session) {
  let token = normalCohortTokens.get(session);
  if (!token) normalCohortTokens.set(session, (token = Object.freeze({})));
  return token;
}
function freezeStatistics(authority, actor, floor, defeated = false) {
  const elapsedSeconds = Math.max(
    0,
    Math.floor((runtimeDateNow(authority.runtime) - authority.game.游戏开始时间) / 1000),
  );
  const statistics = Object.freeze({
    elapsedSeconds,
    kills: authority.world.已击杀怪物数,
    turns: actor.totalTurns,
    gold: countInventoryGold(actor, () => authority.types.金币),
    damageTaken: actor.totalDamageTaken,
    deathCount: actor.deathCount,
    floor,
  });
  const hardcore =
    defeated &&
    isHardcoreDefeat(false, {
      isHardcore: () => authority.game.自定义游戏设置.极限模式,
      getFloor: () => floor,
    });
  const original = hardcore
    ? null
    : calculateEndingRating(
        actor,
        {
          游戏时长秒: statistics.elapsedSeconds,
          击杀怪物: statistics.kills,
          获得金币: statistics.gold,
          回合数: statistics.turns,
          承受伤害: statistics.damageTaken,
        },
        { getDeathCount: (value) => value.deathCount },
      );
  const rating =
    original === null
      ? null
      : Object.freeze({
          grade: original.评级,
          title: original.标题,
          colorClass: original.颜色类,
          comment: original.结束语,
        });
  const voucher = hardcore ? null : generateDeathCertificateWithRuntime(authority.runtime, floor);
  return { statistics, rating, voucher };
}

/** Called only at the existing Host FIFO's all-down boundary; never on the first peer death. */
export function settleWorldHardcoreDefeat(runtime, host, cohort) {
  const authority = authorities.get(runtime);
  if (
    !authority ||
    authority.host !== host ||
    !current(authority) ||
    authority.game.自定义游戏设置?.极限模式 !== true ||
    hasWorldHardcoreDefeat(runtime) ||
    authority.session?.active ||
    isWorldEndingExecutionBusy(runtime)
  )
    return false;
  const actual = authority.directory.list();
  if (
    !Array.isArray(cohort) ||
    !cohort.length ||
    cohort.length > 64 ||
    cohort.length !== actual.length ||
    new Set(cohort).size !== cohort.length ||
    !cohort.every(
      (actor) =>
        actual.includes(actor) &&
        isWorldActor(runtime, actor) &&
        Number.isFinite(actor.attributes.当前生命值) &&
        actor.attributes.当前生命值 <= 0 &&
        authority.isDowned(actor),
    )
  )
    return false;
  try {
    requireValue(authority.nextId < Number.MAX_SAFE_INTEGER, 'ENDING_ID_EXHAUSTED');
    const floor = authority.world.当前层数,
      dungeon = authority.world.地牢,
      records = new Map();
    for (const actor of cohort)
      records.set(actor.id, {
        actor,
        actorId: actor.id,
        attributes: actor.attributes,
        accepted: false,
        locked: false,
        ...freezeStatistics(authority, actor, floor, true),
        reason:
          typeof actor.lastDeath?.原因 === 'string' && actor.lastDeath.原因
            ? actor.lastDeath.原因.slice(0, 8192)
            : '未知',
      });
    const session = {
      id: `ending:${authority.nextId + 1}`,
      revision: 0,
      kind: 'hardcoreDefeat',
      floor,
      source: null,
      dungeon,
      active: true,
      continuedFloor: null,
      busy: false,
      records,
    };
    requireValue(sessionSourceCurrent(authority, session), 'ENDING_DEFEAT_COHORT_CHANGED');
    for (const actor of cohort) endingView(authority, session, actor);
    authority.nextId++;
    authority.session = session;
    if (authority.final) cancelJobs(authority.final);
    return true;
  } catch (error) {
    // Original native rating/certificate work is not replayed after an uncertain partial failure.
    authority.onFatal(error);
    throw error;
  }
}
/** Actual F source selection reaches the original trophy/flag leaves, not a client-authored win. */
export function interactWorldEnding(runtime, actor, item) {
  const authority = authorities.get(runtime);
  if (
    !authority ||
    !current(authority) ||
    !isWorldActor(runtime, actor) ||
    !isWorldActorPresent(runtime, actor)
  )
    return failure('INVALID_ACTOR');
  const kind =
    Object.getPrototypeOf(item) === authority.types.奖杯物品?.prototype
      ? 'trophy'
      : Object.getPrototypeOf(item) === authority.types.旗帜?.prototype
        ? 'flag'
        : null;
  if (!kind) return failure('INVALID_ENDING_SOURCE');
  const Type = kind === 'trophy' ? authority.types.奖杯物品 : authority.types.旗帜;
  if (item.尝试互动 !== own(Type.prototype, '尝试互动')) return failure('INVALID_ENDING_SOURCE');
  if (authority.session?.active)
    return authority.session.source?.item === item ? { used: true, ending: true } : failure('ENDING_PENDING');
  if (isWorldEndingBusy(runtime)) return failure('ENDING_BUSY');
  const floor = authority.world.当前层数,
    dungeon = authority.world.地牢;
  const source = { item, ...identity(item), x: own(item, 'x'), y: own(item, 'y') };
  if (
    !point(source, dungeon.length) ||
    dungeon[source.y]?.[source.x]?.关联物品 !== item ||
    getItemOwner(item) ||
    Math.max(Math.abs(actor.position.x - source.x), Math.abs(actor.position.y - source.y)) > 1
  )
    return failure('INVALID_ENDING_SOURCE');
  if (kind === 'trophy') {
    if (floor !== 15 || !authority.final?.dead || requireTrophy(authority.final).item !== item)
      return failure('INVALID_ENDING_SOURCE');
  }
  const actors = authority.directory.list(),
    required = presentEndingActors(authority, actors);
  if (
    !actors.length ||
    actors.length > 64 ||
    !required.includes(actor) ||
    !actors.every((member) => endingRecordFreezable(authority, member))
  )
    return failure('ENDING_TEAM_NOT_READY');
  const reached = new Set();
  for (const member of required) {
    const ports = {
      assertActor: (selected) => requireValue(selected === member && endingReady(authority, member)),
      world: { monsters: authority.world.所有怪物 },
      settings: { clearAllMonsters: () => authority.game.自定义全局设置.胜利条件.清除所有怪物 },
      types: { isRangedTrap: (_selected, monster) => monster instanceof authority.types.远射陷阱 },
      effects: { notify: (_selected, content, type) => notify(authority, member, content, type) },
      settlement: { show: () => reached.add(member) },
      victory: {
        check: () =>
          checkVictoryConditions(member, authority.game.自定义全局设置.胜利条件, {
            showNotification: (content, type) => notify(authority, member, content, type),
            showVictory: () => reached.add(member),
          }),
      },
    };
    (kind === 'trophy' ? interactWithTrophy : interactWithVictoryFlag)(member, item, ports);
  }
  if (reached.size !== required.length) return failure('ENDING_VICTORY_CONDITIONS_NOT_MET');
  requireValue(authority.nextId < Number.MAX_SAFE_INTEGER, 'ENDING_ID_EXHAUSTED');
  const records = new Map(),
    previous = authority.session?.source.item === item ? authority.session : null;
  for (const member of actors) {
    const old = previous?.records.get(member.id);
    // A cached final-room visit may request another return to16, but a body
    // never receives a second rating/voucher for this same physical trophy.
    const settled =
      old?.actor === member
        ? { statistics: old.statistics, rating: old.rating, voucher: old.voucher }
        : freezeStatistics(authority, member, floor);
    records.set(member.id, {
      actor: member,
      actorId: member.id,
      attributes: member.attributes,
      accepted: false,
      locked: false,
      ...settled,
    });
  }
  requireValue(
    sameEndingCohort(actors, authority.directory.list()) &&
      sameEndingCohort(required, presentEndingActors(authority, authority.directory.list())) &&
      actors.every((member) => endingRecordFreezable(authority, member)) &&
      dungeon === authority.world.地牢 &&
      dungeon[source.y]?.[source.x]?.关联物品 === item,
    'ENDING_SOURCE_CHANGED',
  );
  const session = {
    id: `ending:${++authority.nextId}`,
    revision: 0,
    kind,
    floor,
    source,
    dungeon,
    active: true,
    continuedFloor: null,
    busy: false,
    records,
  };
  for (const record of records.values()) {
    record.attributes.允许移动++;
    record.locked = true;
  }
  authority.session = session;
  if (authority.final) cancelJobs(authority.final);
  return { used: true, ending: true, endingId: session.id };
}
export function getWorldEndingView(runtime, actor) {
  const authority = authorities.get(runtime),
    session = authority?.session;
  if (!authority || !session || !current(authority) || !isWorldActor(runtime, actor)) return null;
  const record = session.records.get(actor.id);
  if (!record || record.actor !== actor) return null;
  requireValue(sessionSourceCurrent(authority, session), 'ENDING_SOURCE_STALE');
  return endingView(authority, session, actor);
}
function endingView(authority, session, actor) {
  const runtime = authority.runtime,
    record = session.records.get(actor.id);
  if (!record || record.actor !== actor) return null;
  const records = [...session.records.values()];
  const participants = records.map((member) => ({
    id: member.actorId,
    accepted: member.accepted,
    available:
      isWorldActor(runtime, member.actor) &&
      (session.kind === 'hardcoreDefeat' || isWorldActorPresent(runtime, member.actor)) &&
      authority.ready(member.actorId),
  }));
  const view = {
    type: 'ending',
    version: session.kind === 'hardcoreDefeat' ? 2 : 1,
    id: session.id,
    revision: session.revision,
    kind: session.kind,
    floor: session.floor,
    active: session.active,
    canContinue: session.active && session.kind === 'trophy' && session.floor === 15,
    consent: record.accepted,
    remaining:
      session.kind === 'hardcoreDefeat'
        ? participants.filter((member) => !member.accepted).length
        : presentEndingRecords(authority, records).filter((member) => !member.accepted).length,
    participants,
    statistics: record.statistics,
    rating: record.rating,
    voucher: record.voucher,
    continuedFloor: session.continuedFloor,
    ...(session.kind === 'hardcoreDefeat' ? { reason: record.reason } : {}),
  };
  requireValue(isEndingView(view), 'ENDING_VIEW_INVALID');
  return view;
}
/** Only the all-ready final consent can mint one non-wire continuation permission. */
export async function confirmWorldEndingContinuation(runtime, actor, data) {
  const authority = authorities.get(runtime),
    session = authority?.session;
  if (!authority || !session || !current(authority) || !isEndingConfirmData(data))
    return failure('INVALID_ENDING_CONFIRM');
  if (!session.active || session.continuedFloor !== null || session.kind !== 'trophy' || session.floor !== 15)
    return failure('ENDING_CONTINUATION_SPENT');
  const record = session.records.get(actor?.id);
  if (!record || record.actor !== actor || data.id !== session.id || data.revision !== session.revision)
    return failure('STALE_ENDING_CONFIRM');
  if (
    session.busy ||
    !sessionSourceCurrent(authority, session) ||
    authority.world.当前层数 !== 15 ||
    !isWorldActorPresent(runtime, actor) ||
    !authority.ready(actor.id) ||
    !actorCurrent(authority, actor, record.attributes) ||
    record.attributes.当前生命值 <= 0 ||
    !record.locked ||
    record.attributes.允许移动 !== 1
  )
    return failure('ENDING_ACTOR_NOT_READY');
  reserveRevision(authority, session, 2);
  record.accepted = data.accept;
  session.revision++;
  const records = [...session.records.values()],
    required = presentEndingRecords(authority, records);
  if (!required.length || !required.every((member) => member.accepted))
    return { used: true, accepted: data.accept, waiting: true };
  if (
    records.length !== authority.directory.list().length ||
    !records.every(
      (member) =>
        actorCurrent(authority, member.actor, member.attributes) &&
        member.locked &&
        member.attributes.允许移动 === 1,
    ) ||
    !required.every((member) => member.attributes.当前生命值 > 0 && authority.ready(member.actorId))
  ) {
    for (const member of records) member.accepted = false;
    return failure('ENDING_TEAM_NOT_READY');
  }
  requireTrophy(authority.final);
  const token = Object.freeze({});
  continuationTokens.set(token, {
    authority,
    session,
    actor,
    records,
    required,
    cohortToken: normalEndingCohortToken(session),
    revision: session.revision,
    dungeon: session.dungeon,
    source: session.source,
    epoch: getWorldFloorEpoch(runtime),
  });
  session.busy = true;
  releaseLocks(session);
  session.active = false;
  try {
    const result = await authority.continue(actor, token);
    requireValue(result?.transitioned === true && result.floor === 16, 'ENDING_CONTINUATION_FAILED');
    session.continuedFloor = 16;
    session.revision++;
    return { used: true, continued: true, floor: 16 };
  } catch (error) {
    authority.onFatal(error);
    throw error;
  } finally {
    continuationTokens.delete(token);
    session.busy = false;
  }
}
/** Trusted floor kernel consumes this token; there is no floor number in a client intent. */
export function consumeWorldEndingContinuation(runtime, host, actor, token) {
  const prepared = continuationTokens.get(token);
  continuationTokens.delete(token);
  requireValue(
    prepared &&
      prepared.authority.runtime === runtime &&
      prepared.authority.host === host &&
      prepared.actor === actor &&
      current(prepared.authority) &&
      prepared.session === prepared.authority.session &&
      prepared.session.busy &&
      !prepared.session.active &&
      prepared.session.continuedFloor === null &&
      prepared.session.revision === prepared.revision &&
      normalEndingCohortToken(prepared.session) === prepared.cohortToken &&
      prepared.authority.world.当前层数 === 15 &&
      prepared.authority.world.地牢 === prepared.dungeon &&
      getWorldFloorEpoch(runtime) === prepared.epoch &&
      sessionSourceCurrent(prepared.authority, prepared.session) &&
      prepared.records.length === prepared.authority.directory.list().length &&
      prepared.records.every(
        (record) =>
          actorCurrent(prepared.authority, record.actor, record.attributes) &&
          !record.locked &&
          record.attributes.允许移动 === 0,
      ) &&
      sameEndingCohort(
        prepared.required.map((record) => record.actor),
        presentEndingRecords(prepared.authority, prepared.records).map((record) => record.actor),
      ) &&
      prepared.required.length > 0 &&
      prepared.required.every(
        (record) =>
          record.accepted && record.attributes.当前生命值 > 0 && prepared.authority.ready(record.actorId),
      ),
    'ENDING_CONTINUATION_TOKEN_INVALID',
  );
  return {
    actors: prepared.records.map((record) => record.actor),
    source: prepared.source,
    dungeon: prepared.dungeon,
    floor: 15,
    target: 16,
  };
}
export function invalidateWorldEndingActor(runtime, actor, removed = false) {
  const authority = authorities.get(runtime);
  if (!authority || !current(authority)) return false;
  if (authority.final) cancelJobs(authority.final, actor);
  const session = authority.session,
    record = session?.records.get(actor?.id);
  if (
    record &&
    record.actor === actor &&
    session.kind !== 'hardcoreDefeat' &&
    (session.active || session.busy)
  )
    normalCohortTokens.set(session, Object.freeze({}));
  if (!record || record.actor !== actor || (!session.active && !removed)) return false;
  reserveRevision(authority, session, 1);
  if (session.kind === 'hardcoreDefeat') {
    // Actual departure releases the body reference, not the frozen result or terminal run.
    // A new connection may not implicitly resurrect this dungeon after its last peer leaves.
    session.revision++;
    if (removed) {
      record.actor = null;
      record.attributes = null;
    }
    return true;
  }
  if (session.active) for (const member of session.records.values()) member.accepted = false;
  session.revision++;
  if (session.active && actor.attributes.当前生命值 <= 0) {
    // Other original delayed effects may still down a body. End only our freeze,
    // keep the frozen result/source, and let the existing rescue/K/R authority run.
    releaseLocks(session);
    session.active = false;
  }
  if (removed) {
    if (record.locked) {
      requireValue(record.attributes.允许移动 >= 1);
      record.attributes.允许移动--;
      record.locked = false;
    }
    session.records.delete(actor.id);
    if (!session.records.size) {
      session.active = false;
      authority.session = null;
    }
  }
  return true;
}
export function resetWorldFinalEndingRun(runtime, host) {
  const authority = authorities.get(runtime);
  if (!authority || authority.host !== host || !current(authority) || authority.session?.busy) return false;
  requireValue(!authority.session?.active, 'ENDING_RESET_PENDING');
  if (authority.final) cancelJobs(authority.final);
  authority.final = null;
  authority.session = null;
  return true;
}
export function snapshotWorldFinalEnding(runtime) {
  const authority = authorities.get(runtime);
  if (!authority) return { version: 1, nextId: 0, final: null, session: null };
  requireValue(current(authority) && !isWorldEndingBusy(runtime), 'ENDING_CHECKPOINT_BUSY');
  const source = authority.final;
  let final = null;
  if (source) {
    requireValue(sourceCurrent(source), 'ENDING_CHECKPOINT_SOURCE_STALE');
    const monsters = viewFloor(authority, 15).monsters;
    if (source.dead) requireTrophy(source);
    else {
      requireValue(
        source.monster?.当前生命值 > 0 &&
          monsters.includes(source.monster) &&
          source.dungeon[source.monster.y]?.[source.monster.x]?.关联怪物 === source.monster,
        'ENDING_CHECKPOINT_SOURCE_STALE',
      );
    }
    const tombstones = source.dead
      ? []
      : source.monster.激活的墓碑列表.map((tombstone) => {
          requireValue(
            Object.getPrototypeOf(tombstone) === authority.types.墓碑.prototype &&
              tombstone.守护者 === source.monster &&
              tombstone.当前生命值 > 0 &&
              monsters.includes(tombstone) &&
              source.dungeon[tombstone.y]?.[tombstone.x]?.关联怪物 === tombstone,
            'ENDING_TOMBSTONE_SOURCE_INVALID',
          );
          return { index: monsters.indexOf(tombstone), remaining: tombstone.召唤冷却剩余 };
        });
    final = {
      floor: 15,
      dead: source.dead,
      index: source.dead ? null : monsters.indexOf(source.monster),
      x: source.dead ? source.x : source.monster.x,
      y: source.dead ? source.y : source.monster.y,
      trophy: source.trophy ? { id: source.trophy.id, x: source.trophy.x, y: source.trophy.y } : null,
      tombstones,
    };
  }
  const session = authority.session;
  const defeated = session?.kind === 'hardcoreDefeat';
  if (session) requireValue(sessionSourceCurrent(authority, session), 'ENDING_CHECKPOINT_SOURCE_STALE');
  const data = {
    version: defeated ? 2 : 1,
    nextId: authority.nextId,
    final,
    session: session
      ? {
          id: session.id,
          revision: session.revision,
          kind: session.kind,
          floor: session.floor,
          source: defeated ? null : { id: session.source.id, x: session.source.x, y: session.source.y },
          active: session.active,
          continuedFloor: session.continuedFloor,
          records: [...session.records.values()].map((record) => {
            // A closed result is data only. Normal post-victory attribute rebuilds do not
            // invalidate it, and an explicitly retired historical body is never respawned.
            requireValue(
              record.actor === null
                ? (defeated || !session.active) && !record.locked
                : isWorldActor(runtime, record.actor) &&
                    (!session.active || actorCurrent(authority, record.actor, record.attributes)),
              'ENDING_CHECKPOINT_ACTOR_STALE',
            );
            requireValue(
              (defeated ? !record.locked : record.locked === session.active) &&
                (!record.locked || record.attributes.允许移动 === 1),
              'ENDING_CHECKPOINT_LOCK_STALE',
            );
            return {
              actorId: record.actorId,
              accepted: record.accepted,
              locked: record.locked,
              statistics: record.statistics,
              rating: record.rating,
              voucher: record.voucher,
              ...(defeated ? { reason: record.reason } : {}),
            };
          }),
        }
      : null,
  };
  requireValue(validateHostEndingShape(data), 'ENDING_CHECKPOINT_INVALID');
  return data;
}
export function worldEndingLockActorIds(runtime) {
  return [...(authorities.get(runtime)?.session?.records.values() ?? [])]
    .filter((record) => record.locked)
    .map((record) => record.actorId);
}
function findGround(authority, floor, id) {
  const view = viewFloor(authority, floor);
  requireValue(view, 'ENDING_RESTORE_FLOOR_MISSING');
  const found = [];
  for (const row of view.dungeon)
    for (const cell of row)
      if (cell.关联物品 && String(cell.关联物品.唯一标识) === id) found.push(cell.关联物品);
  requireValue(found.length === 1, 'ENDING_RESTORE_SOURCE_ALIAS');
  return found[0];
}
export function prepareWorldFinalEndingRestore(runtime, host, data, actors) {
  const authority = authorities.get(runtime);
  requireValue(
    authority &&
      authority.host === host &&
      current(authority) &&
      !authority.final &&
      !authority.session &&
      validateHostEndingShape(data),
    'ENDING_RESTORE_NOT_FRESH',
  );
  let final = null;
  if (data.final) {
    const view = viewFloor(authority, 15),
      entry = data.final;
    requireValue(view, 'ENDING_RESTORE_FLOOR_MISSING');
    if (entry.dead) {
      requireValue(
        !view.monsters.some(
          (monster) => Object.getPrototypeOf(monster) === authority.types.王座守护者.prototype,
        ),
        'ENDING_RESTORE_DEAD_SOURCE_PRESENT',
      );
      const item = findGround(authority, 15, entry.trophy.id);
      final = {
        authority,
        dungeon: view.dungeon,
        room: finalRoom(view.rooms),
        Type: authority.types.王座守护者,
        monster: null,
        method: authority.types.王座守护者.prototype.受伤,
        wrapper: null,
        dead: true,
        invalid: false,
        damage: null,
        trophy: null,
        createdTrophy: null,
        x: entry.x,
        y: entry.y,
        epoch: getWorldFloorEpoch(runtime),
        jobs: new Map(),
        actionDepth: 0,
      };
      final.trophy = captureTrophy(final, item);
      requireValue(final.trophy.x === entry.trophy.x && final.trophy.y === entry.trophy.y);
    } else {
      final = makeFinalSource(authority, view.monsters[entry.index], true);
      requireValue(final.monster.x === entry.x && final.monster.y === entry.y);
      final.restoreTombstones = entry.tombstones.map((record) => {
        const item = view.monsters[record.index];
        requireValue(
          item &&
            Object.getPrototypeOf(item) === authority.types.墓碑.prototype &&
            item.守护者 === final.monster &&
            final.monster.激活的墓碑列表.includes(item) &&
            view.dungeon[item.y]?.[item.x]?.关联怪物 === item,
          'ENDING_RESTORE_TOMBSTONE_SOURCE',
        );
        return { item, remaining: record.remaining };
      });
    }
  }
  let session = null;
  if (data.session) {
    const entry = data.session,
      view = viewFloor(authority, entry.floor),
      defeated = entry.kind === 'hardcoreDefeat',
      item = defeated ? null : findGround(authority, entry.floor, entry.source.id);
    requireValue(view, 'ENDING_RESTORE_FLOOR_MISSING');
    requireValue(
      (defeated &&
        authority.game.自定义游戏设置?.极限模式 === true &&
        entry.floor === authority.world.当前层数) ||
        (entry.kind === 'trophy' && final?.dead && final.trophy.item === item) ||
        (entry.kind === 'flag' && Object.getPrototypeOf(item) === authority.types.旗帜.prototype),
    );
    const source = defeated ? null : { item, ...identity(item), x: item.x, y: item.y };
    if (!defeated) requireValue(source.x === entry.source.x && source.y === entry.source.y);
    const records = new Map();
    for (const record of entry.records) {
      const actor = actors.get(record.actorId);
      const bound = isWorldActor(runtime, actor);
      requireValue(
        (bound || ((defeated || !entry.active) && !record.locked && !actors.has(record.actorId))) &&
          (!record.locked || actor.attributes.允许移动 === 1),
        'ENDING_RESTORE_ACTOR_SOURCE',
      );
      records.set(record.actorId, {
        ...record,
        actor: bound ? actor : null,
        attributes: bound ? actor.attributes : null,
        statistics: Object.freeze({ ...record.statistics }),
        rating: record.rating === null ? null : Object.freeze({ ...record.rating }),
        // Reconnect/restore is not consent. Keep the ID, spend no new seq, rotate its revision.
        accepted: entry.active ? false : record.accepted,
      });
    }
    session = {
      ...entry,
      source,
      dungeon: view.dungeon,
      records,
      busy: false,
      revision: entry.revision + (entry.active ? 1 : 0),
    };
    requireValue(Number.isSafeInteger(session.revision), 'ENDING_REVISION_EXHAUSTED');
  }
  const token = Object.freeze({});
  restoreTokens.set(token, {
    authority,
    final,
    session,
    nextId: data.nextId,
    epoch: getWorldFloorEpoch(runtime),
    floor: authority.world.当前层数,
    dungeon: authority.world.地牢,
  });
  return token;
}
export function restoreWorldFinalEnding(runtime, host, token) {
  const prepared = restoreTokens.get(token);
  restoreTokens.delete(token);
  requireValue(
    prepared &&
      prepared.authority.runtime === runtime &&
      prepared.authority.host === host &&
      current(prepared.authority) &&
      !prepared.authority.final &&
      !prepared.authority.session &&
      getWorldFloorEpoch(runtime) === prepared.epoch &&
      runtime.state.world.当前层数 === prepared.floor &&
      runtime.state.world.地牢 === prepared.dungeon,
    'ENDING_RESTORE_TOKEN_STALE',
  );
  const { authority, final, session } = prepared;
  authority.final = final;
  if (final) {
    if (final.dead) requireTrophy(final);
    else {
      for (const entry of final.restoreTombstones) entry.item.召唤冷却剩余 = entry.remaining;
      delete final.restoreTombstones;
      wrapFinalSource(final);
    }
  }
  authority.nextId = prepared.nextId;
  authority.session = session;
  if (session) requireValue(sessionSourceCurrent(authority, session), 'ENDING_RESTORE_SOURCE_STALE');
  return true;
}
