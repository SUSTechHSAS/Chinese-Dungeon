import {
  createWorldActorProjectileContext,
  getWorldActorProjectileContext,
} from './world-actor-projectiles.js';
import { isActorStatusActive } from '../features/player/actor-status-effect.js';
import { markLocalIlluminationStale } from './lighting.js';

const groups = new WeakMap(),
  byContext = new WeakMap(),
  watched = new WeakSet();

function removeSource(group, source, coordinates = source) {
  if (getWorldActorProjectileContext(group.runtime, source) !== group.context) return;
  const cell = group.context.dungeon[coordinates.y]?.[coordinates.x];
  const disarmedBomb =
    typeof group.runtime.types.炸弹 === 'function' &&
    source instanceof group.runtime.types.炸弹 &&
    source.能否拾起;
  if (cell?.关联物品 === source && !disarmedBomb) {
    cell.关联物品 = null;
    if (cell.类型 === group.runtime.data.单元格类型.物品) cell.类型 = null;
  }
  for (const floor of new Set([
    group.world,
    ...(group.floors?.values() ?? []),
    ...(group.world.所有地牢层?.values() ?? []),
  ]))
    if (floor.所有计时器?.includes(source))
      floor.所有计时器 = floor.所有计时器.filter((item) => item !== source);
  group.sources.delete(source);
}

function close(group) {
  if (group.closed) return;
  group.closed = true;
  const errors = [];
  for (const source of [...group.sources]) removeSource(group, source);
  for (const dispose of group.statuses.values()) {
    try {
      dispose();
    } catch (error) {
      errors.push(error);
    }
  }
  group.statuses.clear();
  groups.get(group.runtime)?.delete(group);
  markLocalIlluminationStale(group.runtime);
  if (errors.length) throw errors[0];
}

export function cancelWorldActorFireEffects(runtime, actor) {
  const errors = [];
  for (const group of [...(groups.get(runtime) ?? [])])
    if (!actor || group.context.actor === actor) {
      try {
        close(group);
      } catch (error) {
        errors.push(error);
      }
    }
  if (errors.length) throw errors[0];
}

export function sweepWorldActorFireEffects(runtime) {
  const entries = groups.get(runtime);
  if (!entries?.size) return;
  const timers = new Set(runtime.state.world.所有计时器);
  for (const group of [...entries]) {
    if (!group.context.current()) {
      close(group);
      continue;
    }
    for (const source of group.sources)
      if (!timers.has(source) && group.context.dungeon[source.y]?.[source.x]?.关联物品 !== source)
        group.sources.delete(source);
    for (const status of group.statuses.keys())
      if (!isActorStatusActive(status)) group.statuses.delete(status);
    if (!group.sources.size && !group.statuses.size) entries.delete(group);
  }
}

function groupFor(runtime, context) {
  if (!groups.has(runtime)) groups.set(runtime, new Set());
  let group = byContext.get(context);
  if (!group) {
    group = {
      runtime,
      context,
      world: runtime.state.world,
      floors: runtime.state.world.所有地牢层,
      sources: new Set(),
      statuses: new Map(),
      closed: false,
    };
    byContext.set(context, group);
  }
  groups.get(runtime).add(group);
  if (!watched.has(runtime)) {
    watched.add(runtime);
    const off = runtime.players.onRemove((actor) => cancelWorldActorFireEffects(runtime, actor));
    const floor = runtime.events?.on?.('team:arrived', () => sweepWorldActorFireEffects(runtime));
    runtime.onDispose?.(() => {
      cancelWorldActorFireEffects(runtime);
      off();
      floor?.();
      watched.delete(runtime);
    });
  }
  return group;
}

/** A lit world effect outlives its torch, but never its actor/world execution lifetime. */
function createWorldEffects(runtime, actor, options = {}) {
  const world = runtime.state.world,
    floor = world.当前层数;
  let context;
  context = createWorldActorProjectileContext(runtime, actor, {
    localDomains: options.localDomains,
    current: () =>
      runtime.state.world === world &&
      world.当前层数 === floor &&
      !byContext.get(context)?.closed &&
      (!options.current || options.current()),
    active: (scope, source) => byContext.get(scope)?.sources.has(source) === true,
    bind: (scope, source) => {
      groupFor(runtime, scope).sources.add(source);
      options.bind?.(scope, source);
    },
    status: (scope, status, dispose) => groupFor(runtime, scope).statuses.set(status, dispose),
  });
  return context;
}

export function createTorchWorldEffects(runtime, actor) {
  return createWorldEffects(runtime, actor);
}

/** Native inventory bombs share the existing world-fire/status cleanup registry. */
export function createInventoryBombWorldEffects(runtime, actor, options) {
  return createWorldEffects(runtime, actor, options);
}

export function discardTorchWorldEffect(context, source, coordinates) {
  const group = byContext.get(context);
  if (group) removeSource(group, source, coordinates);
}

export function discardAbsentTorchWorldEffect(context, source) {
  const group = byContext.get(context);
  if (
    group &&
    !group.world.所有计时器.includes(source) &&
    group.context.dungeon[source.y]?.[source.x]?.关联物品 !== source
  )
    removeSource(group, source);
}
