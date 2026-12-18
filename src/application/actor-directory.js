/**
 * application/actor-directory
 * One definition of "which actors exist" for the local runtime. World effects, monster skills and
 * player operations all resolve victims from this list; a registered directory wins over the single
 * local actor, so single-player behaviour is unchanged.
 */
import { getLocalPlayerContext } from './player-context.js';
import { ActorDirectory } from '../core/player-directory.js';
import { isPlayerContext } from '../features/player/context.js';

const scopes = new WeakMap();

function legacyLocalActor(runtime) {
  return getLocalPlayerContext(runtime);
}

/**
 * Establish the runtime-facing actor registry once. The legacy player context is only the adapter
 * used to construct the owned local actor; application code resolves actors through this directory.
 */
export function ensureActorDirectory(runtime, options = {}) {
  if (runtime.players) {
    if (options.localIsObserver !== undefined && runtime.players.localIsObserver !== options.localIsObserver)
      throw new Error('Local observer mode cannot change after actor directory creation');
    return runtime.players;
  }
  runtime.players = new ActorDirectory(legacyLocalActor(runtime), options);
  return runtime.players;
}

/** Resolve the runtime-local actor from the authoritative directory, with a test/legacy fallback. */
export function getLocalActor(runtime) {
  if (runtime && Object.hasOwn(runtime, 'players')) {
    const directory = runtime.players;
    const candidate = directory?.local;
    if (isPlayerContext(candidate)) return candidate;
    if (directory?.has?.('local')) {
      const registered = directory.require('local');
      if (isPlayerContext(registered)) return registered;
    }
  }
  return legacyLocalActor(runtime);
}

export function getLocalActorScope(runtime) {
  if (!scopes.has(runtime)) {
    scopes.set(runtime, {
      get local() {
        return getLocalActor(runtime);
      },
      get actors() {
        return runtime.players ? runtime.players.list() : [getLocalActor(runtime)];
      },
    });
  }
  return scopes.get(runtime);
}

/** Detached native hydration depends on the runtime-backed local adapter, never a remote context. */
export function isRuntimeBackedLocalActor(runtime, actor) {
  return actor === legacyLocalActor(runtime);
}
