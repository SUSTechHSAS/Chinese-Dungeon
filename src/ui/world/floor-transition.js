import { namedFloors } from '../../world/floor-definitions.js';
/** Local same-floor and negative-target labels differ from the network announcement. */
export function getTransitionTitle(ports, target) {
  for (const entry of [namedFloors.maze, namedFloors.library, namedFloors.final]) {
    if (target === entry.floor && ports.world.当前层数 !== entry.floor) return entry.title;
  }
  return `地牢 ${target < 0 ? ports.world.当前层数 - 1 : target}`;
}
export function getFloorTransitionView(ports) {
  const mask = ports.document.getElementById('transitionMask');
  const title = ports.document.getElementById('floorTitle');
  return { mask, title };
}
export function showWaitingForFloor({ mask, title }) {
  if (mask && title) {
    mask.style.opacity = 1;
    title.textContent = '等待队友...';
    title.style.opacity = 1;
    title.style.transform = 'scale(1)';
  }
}
export function beginFloorTransition(ports, 新层数) {
  const view = getFloorTransitionView(ports);
  view.mask.style.opacity = 1;
  view.title.textContent = getTransitionTitle(ports, 新层数);
  return view;
}
export function revealFloorTitle({ title }) {
  title.style.opacity = 1;
  title.style.transform = 'scale(1)';
}
export function hideFloorTransition({ mask, title }) {
  title.style.opacity = 0;
  title.style.transform = 'scale(0.5)';
  mask.style.opacity = 0;
}
