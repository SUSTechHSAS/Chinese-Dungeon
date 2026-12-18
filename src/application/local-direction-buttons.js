import { bindDirectionalButton } from '../ui/input/directional-button.js';
import { getLocalActor } from './actor-directory.js';
import {
  captureNetworkPlayerInput,
  hasNativePlayerAuthority,
  isNativePlayerInputBlocked,
} from './network-player-lifecycle.js';

/** application/local-direction-buttons: local compatibility for directional input. */
export const id = 'application/local-direction-buttons';

const directionButtonNames = Object.freeze({
  up: 'upBtn',
  left: 'leftBtn',
  right: 'rightBtn',
  down: 'downBtn',
});
const gestureGroups = new WeakMap();

function groupFor(runtime) {
  let group = gestureGroups.get(runtime);
  if (!group) gestureGroups.set(runtime, (group = new Set()));
  return group;
}

/** Resolve a directional control through the current runtime platform globals. */
export function getDirectionButtonElement(runtime, direction) {
  return runtime.platform.globals[directionButtonNames[direction]];
}

export function addDirectionControlWithRuntime(runtime, direction) {
  return runtime.data.添加控制事件.call(void 0, getDirectionButtonElement(runtime, direction), direction);
}

function requireLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Directional controls require an explicit actor');
  if (actor !== getLocalActor(runtime)) {
    throw new TypeError('Directional controls only have the existing local-player capability');
  }
  return actor;
}

function createPorts(runtime, actor) {
  const group = groupFor(runtime);
  let started = null;
  function assertActor(target) {
    if (target !== actor) throw new TypeError('Directional controls received a foreign actor');
  }

  return {
    actor,
    get window() {
      return runtime.platform.window;
    },
    get dom() {
      return runtime.dom;
    },
    get document() {
      return runtime.platform.document;
    },
    isGestureInputBlocked: () => isNativePlayerInputBlocked(runtime),
    captureGestureInput() {
      const input = started?.input ?? runtime.state.input,
        directions = started?.directions ?? input.移动状态;
      started = null;
      const lease = {
        input,
        directions,
        actor,
        current: captureNetworkPlayerInput(runtime),
        released: false,
      };
      group.add(lease);
      const current = () =>
        !lease.released &&
        input === runtime.state.input &&
        directions === runtime.state.input.移动状态 &&
        actor === getLocalActor(runtime) &&
        lease.current();
      current.release = () => {
        lease.released = true;
        group.delete(lease);
      };
      return current;
    },
    setDirection(target, direction, pressed) {
      assertActor(target);
      runtime.state.input.移动状态[direction] = pressed;
    },
    startMovement(target) {
      assertActor(target);
      const input = runtime.state.input,
        directions = input.移动状态;
      const retained = [...group].filter(
        (lease) =>
          !lease.released &&
          lease.input === input &&
          lease.directions === directions &&
          lease.actor === actor &&
          lease.current(),
      );
      started = { input, directions };
      const result = runtime.rules.input.控制键处理移动.call(void 0, false, target);
      // This known synchronous hold-loop replacement preserves the same held
      // directions. Renew only gestures live before it; snapshots replace the
      // direction root and cannot acquire this private renewal receipt.
      if (runtime.state.input === input && input.移动状态 === directions && actor === getLocalActor(runtime))
        for (const lease of retained) lease.current = captureNetworkPlayerInput(runtime);
      return result;
    },
    stopMovement(target, direction, { all = false } = {}) {
      assertActor(target);
      if (
        !all &&
        hasNativePlayerAuthority(runtime) &&
        Object.values(runtime.state.input.移动状态).some(Boolean)
      )
        return;
      return runtime.rules.input.停止移动.call(void 0, target);
    },
  };
}

/** Attach a button for the runtime's existing local actor only. */
export function bindLocalDirectionButton(runtime, actor, element, direction) {
  const localActor = requireLocalActor(runtime, actor);
  return bindDirectionalButton(element, direction, createPorts(runtime, localActor));
}

/** Install the existing no-actor compatibility binding at the original initializer position. */
export function install($game) {
  // Original statement 560, HTML line 38349
  $game.addInitializer(560, function () {
    $game.initialize('添加控制事件', (element, direction) => {
      bindLocalDirectionButton($game, getLocalActor($game), element, direction);
    });
  });
}

export const installLocalDirectionButtons = install;
