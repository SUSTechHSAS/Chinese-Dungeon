import { namedFloors } from '../world/floor-definitions.js';
import { fadeUpgradeOverlay } from './player/upgrade.js';
import {
  beginFloorTransition,
  getFloorTransitionView,
  revealFloorTitle,
  hideFloorTransition,
} from './world/floor-transition.js';

function getNetworkFloorTitle(getFloor) {
  if (getFloor() === namedFloors.maze.floor) return namedFloors.maze.title;
  if (getFloor() === namedFloors.library.floor) return namedFloors.library.title;
  if (getFloor() === namedFloors.final.floor) return namedFloors.final.title;
  return `地牢 ${getFloor()}`;
}

function hideNetworkFloorUpgrade(ports) {
  const upgrade = ports.document.getElementById('升级选择遮罩');
  if (upgrade) {
    fadeUpgradeOverlay(upgrade);
  }
}

export function beginNetworkFloorSwitchPresentation(ports, getFloor) {
  const mask = ports.document.getElementById('transitionMask');
  const title = ports.document.getElementById('floorTitle');
  hideNetworkFloorUpgrade(ports);

  if (mask && title) {
    title.textContent = getNetworkFloorTitle(getFloor);
    mask.style.opacity = 1;
    title.style.opacity = 1;
    title.style.transform = 'scale(1)';
  }

  return { mask, title };
}

export function beginForcedNetworkFloorSwitchPresentation(ports, getFloor) {
  const mask = ports.document.getElementById('transitionMask');
  const title = ports.document.getElementById('floorTitle');
  hideNetworkFloorUpgrade(ports);

  if (mask && title) {
    title.textContent = `地牢 ${getFloor()}`;
    mask.style.opacity = 1;
    title.style.opacity = 1;
    title.style.transform = 'scale(1)';
    return { mask, title };
  }
  return null;
}

export function finishForcedNetworkFloorSwitchPresentation(view) {
  hideNetworkFloorTransition(view);
}

/** Native hydration reuses the original overlay, title policy and reveal animation. */
export function beginTypedNetworkFloorSwitchPresentation(ports, fromFloor, toFloor) {
  const view = getFloorTransitionView(ports);
  if (!view.mask || !view.title) return null;
  hideNetworkFloorUpgrade(ports);
  try {
    // The target is already committed. The title still needs its real departure floor.
    return beginFloorTransition({ document: ports.document, world: { 当前层数: fromFloor } }, toFloor);
  } catch (error) {
    try {
      hideNetworkFloorTransition(view);
    } catch (hideError) {
      throw new AggregateError([error, hideError], 'Network floor overlay failed');
    }
    throw error;
  }
}

export function revealNetworkFloorSwitchTitle(view) {
  revealFloorTitle(view);
}

export function hideNetworkFloorTransition(view) {
  if (view.mask && view.title) hideFloorTransition(view);
  else {
    if (view.title) {
      view.title.style.opacity = 0;
      view.title.style.transform = 'scale(0.5)';
    }
    if (view.mask) view.mask.style.opacity = 0;
  }
}

export function finishNetworkFloorSwitchPresentation(ports, view) {
  hideNetworkFloorTransition(view);

  ports.effects.getUpdateViewport().call(void 0, true);
  ports.effects.getDrawMinimap().call(void 0);
  ports.effects.getUpdateInterface().call(void 0);
  ports.effects.getUpdateIndicators().call(void 0);
  ports.effects.getUpdateFov().call(void 0);
  ports.world.所有怪物.forEach((monster) => {
    monster.绘制血条(true);
  });
}
