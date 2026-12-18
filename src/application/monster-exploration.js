import { isWorldActor, playerBodies } from './actor-rules.js';

const observerViews = new WeakMap();

/** Internal AI membership only: the observer's empty exploration is not a player history. */
export function getMonsterVisitedRooms(runtime) {
  if (runtime.players?.localIsObserver !== true) return runtime.state.world.已访问房间;
  if (!observerViews.has(runtime))
    observerViews.set(
      runtime,
      Object.freeze({
        has(roomId) {
          // Read the current bodies and current-floor sets on demand. Removing a body or replacing
          // its private exploration on a floor change must not leave a stale room cache behind.
          return playerBodies(runtime).some(
            (body) => isWorldActor(runtime, body) && body.visitedRooms.has(roomId),
          );
        },
      }),
    );
  return observerViews.get(runtime);
}
