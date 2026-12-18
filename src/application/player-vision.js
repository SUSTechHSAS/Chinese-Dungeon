import { caveVisionRadius, revealPlayerVision } from '../features/player/vision.js';
import { getLocalActor } from './actor-directory.js';

const localAdapters = new WeakMap();

function localVision(runtime) {
  if (!localAdapters.has(runtime)) {
    localAdapters.set(runtime, {
      world: {
        get size() {
          return runtime.state.world.地牢大小;
        },
      },
      effects: {
        getPath: () => runtime.rules.pathfinding.广度优先搜索路径,
        // Compatibility presentation only. Shared-world callers must keep
        // exploration per actor and must not reuse this global visibility flag.
        onReveal: (_actor, x, y) => {
          runtime.state.world.地牢[y][x].已揭示 = true;
        },
      },
    });
  }
  return localAdapters.get(runtime);
}

export function revealLocalPlayerCave(runtime) {
  if (runtime.state.world.地牢生成方式 !== 'cave' || runtime.state.game.游戏状态 === '地图编辑器') return;
  const { world, effects } = localVision(runtime);
  return revealPlayerVision(getLocalActor(runtime), world, effects, caveVisionRadius);
}
