import {
  recordCapturedGridEffect,
  recordCapturedExplosionEffect,
  forgetCapturedWorldEffects,
} from '../features/network/captured-world-effects.js';
import { getWorldFloorEpoch } from './world-floor-lifetime.js';

const cleanupInstalled = new WeakSet();

function nativeVisualScope(runtime) {
  if (
    runtime.disposed ||
    runtime.state?.network?.联机模式 === true ||
    !runtime.nativeHost ||
    runtime.nativeHost.closed === true ||
    !runtime.state?.world
  )
    return null;
  const state = runtime.state;
  const world = state.world;
  const scope = {
    world,
    dungeon: world.地牢,
    size: world.地牢大小,
    floor: world.当前层数,
    mode: world.地牢生成方式,
    epoch: getWorldFloorEpoch(runtime),
  };
  if (!cleanupInstalled.has(runtime)) {
    cleanupInstalled.add(runtime);
    runtime.onDispose?.(() => forgetCapturedWorldEffects(runtime));
  }
  return {
    scope,
    current: () =>
      !runtime.disposed &&
      runtime.state === state &&
      state.world === world &&
      state.network?.联机模式 !== true &&
      runtime.nativeHost &&
      runtime.nativeHost.closed !== true &&
      world.地牢 === scope.dungeon &&
      world.地牢大小 === scope.size &&
      world.当前层数 === scope.floor &&
      world.地牢生成方式 === scope.mode &&
      getWorldFloorEpoch(runtime) === scope.epoch,
  };
}

export function recordWorldGridEffect(runtime, path, color, interval) {
  const source = nativeVisualScope(runtime);
  if (source) recordCapturedGridEffect(runtime, source.scope, path, color, interval, source.current);
}

export function recordWorldExplosionEffect(runtime, points, radius) {
  const source = nativeVisualScope(runtime);
  if (source) recordCapturedExplosionEffect(runtime, source.scope, points, radius, source.current);
}
