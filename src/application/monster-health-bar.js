import { drawMonsterHealthBar, drawSkeletonMinionHealthBar } from '../ui/monster-health-bar.js';
import { isLocalDungeonCellVisible } from './dungeon-visibility.js';
import { getLocalActor } from './actor-directory.js';
import { hasViewedRoom } from '../rendering/cell-visibility.js';

const localPorts = new WeakMap();

/** Resolve only the current local rendering surfaces; health bars do not own player state. */
export function getLocalMonsterHealthBarPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const ports = { hasViewedRoom: (roomId) => hasViewedRoom(getLocalActor(runtime), roomId) };
    for (const [name, get] of [
      ['game', () => runtime.state.game],
      ['world', () => runtime.state.world],
      ['render', () => runtime.state.render],
      ['data', () => runtime.data],
      ['rules', () => runtime.rules],
      ['ctx', () => runtime.view.ctx],
    ])
      Object.defineProperty(ports, name, { get });
    localPorts.set(runtime, ports);
  }
  return localPorts.get(runtime);
}

export function drawLocalMonsterHealthBar(runtime, monster, hidden = false) {
  if (!isLocalDungeonCellVisible(runtime, monster.x, monster.y)) return;
  drawMonsterHealthBar(getLocalMonsterHealthBarPorts(runtime), monster, hidden);
}

export function drawLocalSkeletonMinionHealthBar(runtime, monster, hidden = false) {
  if (!isLocalDungeonCellVisible(runtime, monster.x, monster.y)) return;
  drawSkeletonMinionHealthBar(getLocalMonsterHealthBarPorts(runtime), monster, hidden);
}
