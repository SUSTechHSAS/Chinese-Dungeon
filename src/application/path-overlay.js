import { drawPath } from '../features/rendering/path-overlay.js';
import { getLocalActor } from './actor-directory.js';
import { isLocalDungeonCellVisible } from './dungeon-visibility.js';

const portsByRuntime = new WeakMap();

function assertLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Path overlay requires an explicit actor');
  if (actor !== getLocalActor(runtime)) throw new TypeError('Path overlay requires this runtime local actor');
}

function createPorts(runtime) {
  return {
    isVisible: (x, y) => isLocalDungeonCellVisible(runtime, x, y),
    assertActor(actor) {
      assertLocalActor(runtime, actor);
    },
    get ctx() {
      return runtime.view.ctx;
    },
    get devicePixelRatio() {
      return runtime.platform.window.devicePixelRatio;
    },
    get cameraX() {
      return runtime.state.render.当前相机X;
    },
    get cameraY() {
      return runtime.state.render.当前相机Y;
    },
    get cellSize() {
      return runtime.state.game.单元格大小;
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function drawPathWithRuntime(runtime, actor, path) {
  return drawPath(actor, path, getPorts(runtime));
}

export function drawPathForRuntime(runtime, path, actor) {
  return drawPathWithRuntime(runtime, actor === undefined ? getLocalActor(runtime) : actor, path);
}

export function getLocalDrawPathForRuntime(runtime, actor) {
  assertLocalActor(runtime, actor);
  const draw = runtime.rules.pathOverlay.drawPath;
  if (draw?.name === 'drawPath' && draw.length === 1)
    return (path) => Reflect.apply(draw, undefined, [path, actor]);
  return (path) => Reflect.apply(draw, undefined, [path]);
}
