import { hideNetworkFloorTransition } from '../ui/network-floor-switch.js';
import { onNetworkPlayerInputRetired } from './network-player-lifecycle.js';

const active = new WeakMap();
const pending = new WeakMap();
const watched = new WeakMap();

function cleanup(callbacks) {
  const errors = [];
  for (const callback of callbacks) {
    try {
      callback();
    } catch (error) {
      errors.push(error);
    }
  }
  if (errors.length === 1) throw errors[0];
  if (errors.length > 1) throw new AggregateError(errors, 'Network floor transition cleanup failed');
}

function cancelActiveTransition(runtime) {
  const transition = active.get(runtime);
  if (!transition) return;
  active.delete(runtime);
  const tasks = [...transition.tasks];
  transition.tasks.clear();
  transition.timer = null;
  for (const task of tasks) task.active = false;
  cleanup([
    ...tasks
      .filter((task) => task.handle != null)
      .map((task) => () => runtime.platform.clearTimeout?.call(void 0, task.handle)),
    () => hideNetworkFloorTransition(transition.view),
  ]);
}

function cancelPendingTransition(runtime) {
  const arm = pending.get(runtime);
  if (!arm) return;
  pending.delete(runtime);
  arm.active = false;
  if (typeof arm.off === 'function') arm.off();
}

/** A transition owns its overlay and timer until completion, replacement, reset or disposal. */
export function cancelLocalNetworkTransition(runtime) {
  cleanup([() => cancelPendingTransition(runtime), () => cancelActiveTransition(runtime)]);
}

function failAfterCancellation(runtime, error) {
  try {
    cancelLocalNetworkTransition(runtime);
  } catch (cancelError) {
    throw new AggregateError([error, cancelError], 'Network floor transition failed');
  }
  throw error;
}

function watch(runtime) {
  let lifetime = watched.get(runtime);
  if (lifetime) return lifetime;
  lifetime = { disposed: false, off: [], retireOff: null };
  watched.set(runtime, lifetime);
  const cancel = () => cancelLocalNetworkTransition(runtime);
  for (const event of ['protocol:reset', 'session:connecting', 'session:disconnected'])
    lifetime.off.push(runtime.events?.on?.(event, cancel));
  // Install cancellation before any one-shot arm. The exact snapshot event owner also
  // protects a newly armed view if an event provider visits listeners in another order.
  lifetime.off.push(
    runtime.events?.on?.('protocol:snapshot', (event) => {
      if (event?.continuous) return;
      try {
        const transition = active.get(runtime),
          arm = pending.get(runtime);
        if (transition?.snapshotEvent && transition.snapshotEvent === event && transition.current()) return;
        if (arm?.active && event?.event === 'stateSnapshot' && arm.matchesSnapshot())
          cancelActiveTransition(runtime);
        else cancel();
      } catch (error) {
        failAfterCancellation(runtime, error);
      }
    }),
  );
  runtime.onDispose?.(() => {
    lifetime.disposed = true;
    cleanup([
      cancel,
      ...lifetime.off.filter((off) => typeof off === 'function'),
      ...(typeof lifetime.retireOff === 'function' ? [lifetime.retireOff] : []),
    ]);
  });
  return lifetime;
}

export function beginLocalNetworkTransition(runtime, show) {
  const lifetime = watch(runtime);
  if (lifetime.disposed || runtime.disposed === true) return null;
  cancelLocalNetworkTransition(runtime);
  const view = show();
  if (!view) return null;
  const transition = {
    view,
    timer: null,
    tasks: new Set(),
    deferred: new Map(),
    current: null,
    snapshotEvent: null,
  };
  active.set(runtime, transition);
  return transition;
}

/** Side messages can arrive in the same frame as the new floor. Keep its cue on screen;
 * replacement, disconnect and death discard deferred UI along with the old transition. */
export function deferUntilNetworkTransitionEnds(runtime, key, callback) {
  const transition = active.get(runtime);
  if (!transition) return false;
  transition.deferred.set(key, callback);
  return true;
}

function scheduleOwnedTransitionTask(runtime, transition, callback, delay, final = false) {
  const task = { handle: null, active: true };
  transition.tasks.add(task);
  try {
    task.handle = runtime.platform.setTimeout.call(
      void 0,
      () => {
        if (!task.active || active.get(runtime) !== transition) return;
        task.active = false;
        transition.tasks.delete(task);
        if (final) transition.timer = null;
        let completed = false;
        try {
          if (!transition.current()) {
            cancelLocalNetworkTransition(runtime);
            return;
          }
          callback(transition.view, transition.current);
          completed = true;
        } catch (error) {
          // Do not retire a newer view opened by a reentrant callback.
          if (active.get(runtime) === transition) failAfterCancellation(runtime, error);
          throw error;
        } finally {
          if (final && active.get(runtime) === transition) {
            const deferred = completed ? [...transition.deferred.values()] : [];
            cancelLocalNetworkTransition(runtime);
            for (const run of deferred) run();
          }
        }
      },
      delay,
    );
    if (final && task.active && active.get(runtime) === transition) transition.timer = task.handle;
  } catch (error) {
    transition.tasks.delete(task);
    task.active = false;
    if (active.get(runtime) === transition) failAfterCancellation(runtime, error);
    throw error;
  }
}

export function scheduleLocalNetworkTransition(runtime, transition, finish, options = {}) {
  if (!transition || active.get(runtime) !== transition) return;
  const world = runtime.state.world;
  const dungeon = world.地牢;
  const current = options.isCurrent ?? (() => runtime.state.world === world && world.地牢 === dungeon);
  transition.current = () => active.get(runtime) === transition && current();
  scheduleOwnedTransitionTask(runtime, transition, finish, options.delay ?? 1000, true);
}

/** Typed hydration arms only its next committed snapshot; it never generates or changes a floor. */
export function queueLocalNetworkTransition(runtime, show, finish, options) {
  if (typeof runtime.events?.on !== 'function')
    throw new TypeError('Network floor transition requires snapshot events');
  const lifetime = watch(runtime);
  if (lifetime.disposed || runtime.disposed === true) return null;
  if (!lifetime.retireOff)
    lifetime.retireOff = onNetworkPlayerInputRetired(runtime, () => cancelLocalNetworkTransition(runtime));
  cancelLocalNetworkTransition(runtime);
  const arm = { active: true, off: null, matchesSnapshot: options.matchesSnapshot };
  pending.set(runtime, arm);
  try {
    arm.off = runtime.events.on('protocol:snapshot', (event) => {
      if (!arm.active || pending.get(runtime) !== arm) return;
      let transition;
      try {
        if (event?.event !== 'stateSnapshot' || !arm.matchesSnapshot()) {
          cancelLocalNetworkTransition(runtime);
          return;
        }
        cancelPendingTransition(runtime);
        transition = beginLocalNetworkTransition(runtime, show);
        if (!transition) return;
        transition.snapshotEvent = event;
        transition.current = () => active.get(runtime) === transition && options.isCurrent();
        if (options.reveal)
          scheduleOwnedTransitionTask(runtime, transition, options.reveal, options.revealDelay ?? 200);
        scheduleLocalNetworkTransition(runtime, transition, finish, {
          delay: options.delay ?? 1200,
          isCurrent: options.isCurrent,
        });
      } catch (error) {
        if (pending.get(runtime) === arm || (transition && active.get(runtime) === transition))
          failAfterCancellation(runtime, error);
        throw error;
      }
    });
  } catch (error) {
    if (pending.get(runtime) === arm) failAfterCancellation(runtime, error);
    throw error;
  }
  return arm;
}
