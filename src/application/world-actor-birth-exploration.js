import { isWorldActor } from './actor-rules.js';
import { getLocalActor } from './actor-directory.js';
import { getWorldFloorEpoch } from './world-floor-lifetime.js';
import { createActorVisionEffects, resolveVisionCapabilityProvider } from './player-vision-selectors.js';
import { caveVisionRadius, revealPlayerVision } from '../features/player/vision.js';
import { markLocalIlluminationStale } from './lighting.js';

/** Birth-only visibility. Do not replay pickups, terrain, stairs, challenges, or movement effects. */
export function initializeWorldActorBirthExploration(runtime, actor) {
  if (!isWorldActor(runtime, actor)) throw new TypeError('Birth exploration requires a registered body');
  if (!(actor.attributes.当前生命值 > 0)) return;
  const state = runtime.state;
  const world = state.world;
  const dungeon = world.地牢;
  const roomMap = world.房间地图;
  const rooms = world.房间列表;
  const position = actor.position;
  const visited = actor.visitedRooms;
  const revealed = actor.revealedCells;
  const floor = world.当前层数;
  const mode = world.地牢生成方式;
  const epoch = getWorldFloorEpoch(runtime);
  const check = () => {
    if (
      runtime.disposed ||
      runtime.state !== state ||
      state.world !== world ||
      !isWorldActor(runtime, actor) ||
      actor.position !== position ||
      actor.visitedRooms !== visited ||
      actor.revealedCells !== revealed ||
      world.地牢 !== dungeon ||
      world.房间地图 !== roomMap ||
      world.房间列表 !== rooms ||
      world.当前层数 !== floor ||
      world.地牢生成方式 !== mode ||
      getWorldFloorEpoch(runtime) !== epoch
    )
      throw new TypeError('Birth exploration source changed');
  };
  check();
  const roomId = roomMap?.[position.y]?.[position.x];
  if (Number.isSafeInteger(roomId) && roomId >= 0 && rooms?.some((room) => Number(room.id) === roomId))
    visited.add(roomId);
  if (mode === 'cave') {
    const provider = resolveVisionCapabilityProvider(runtime, actor, getLocalActor(runtime));
    if (!provider) throw new TypeError('Birth cave exploration requires its actor vision provider');
    const effects = createActorVisionEffects(actor, provider);
    revealPlayerVision(
      actor,
      { size: world.地牢大小 },
      {
        getPath(selected) {
          check();
          if (selected !== actor) throw new TypeError('Birth vision selected another body');
          const path = effects.getPath(selected);
          return (...args) => {
            check();
            const result = Reflect.apply(path, undefined, args);
            check();
            return result;
          };
        },
        onReveal: check,
      },
      caveVisionRadius,
    );
  }
  check();
  markLocalIlluminationStale(runtime);
}
