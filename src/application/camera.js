import { rebaseViewport, updateViewport } from '../features/rendering/camera.js';
import { getLocalActor } from './actor-directory.js';

const portsByRuntime = new WeakMap();

function requireLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Camera update requires an explicit actor');
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Camera update only has the existing local-player capability');
  return actor;
}

function createPorts(runtime, actor) {
  const assertActor = (target) => {
    if (target !== actor) throw new TypeError('Camera capability received a foreign actor');
  };
  return {
    assertActor,
    getActorPosition(target) {
      assertActor(target);
      return target.position;
    },
    getViewSize: () => runtime.state.render.相机显示边长,
    getDungeonSize: () => runtime.state.world.地牢大小,
    getCell: (y, x) => runtime.state.world.地牢[y]?.[x],
    getGameState: () => runtime.state.game.游戏状态,
    getCameraX: () => runtime.state.render.当前相机X,
    getCameraY: () => runtime.state.render.当前相机Y,
    getCameraTargetX: () => runtime.state.render.相机目标X,
    getCameraTargetY: () => runtime.state.render.相机目标Y,
    setCameraLocked: (value) => {
      runtime.state.render.相机锁定 = value;
    },
    setCameraTargetX: (value) => {
      runtime.state.render.相机目标X = value;
    },
    setCameraTargetY: (value) => {
      runtime.state.render.相机目标Y = value;
    },
    setViewportOffsetX: (value) => {
      runtime.state.render.视口偏移X = value;
    },
    setViewportOffsetY: (value) => {
      runtime.state.render.视口偏移Y = value;
    },
    setCameraX: (value) => {
      runtime.state.render.当前相机X = value;
    },
    setCameraY: (value) => {
      runtime.state.render.当前相机Y = value;
    },
    draw: () => Reflect.apply(runtime.rules.renderer.绘制, undefined, []),
  };
}

function getPorts(runtime, actor) {
  const localActor = requireLocalActor(runtime, actor);
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime, localActor));
  return portsByRuntime.get(runtime);
}

export function updateViewportForActor(runtime, actor, directUpdate = false, x, y) {
  return updateViewport(actor, getPorts(runtime, actor), directUpdate, x, y);
}

export function updateViewportWithRuntime(runtime, directUpdate = false, x, y) {
  return updateViewportForActor(runtime, getLocalActor(runtime), directUpdate, x, y);
}

/** Rebase only a committed scene's local view; no world state or ordinary wall rule is changed. */
export function rebaseViewportForActor(runtime, actor) {
  const selected = requireLocalActor(runtime, actor);
  if (!runtime.state.render) return false;
  return rebaseViewport(selected, getPorts(runtime, selected));
}
