import {
  applyGreenPurpleSwitchToggle,
  applyRedBlueSwitchToggle,
  getColorSwitchPaletteIndex,
  interactWithColorSwitch,
  switchBlockBlocksMonster as switchBlockBlocksMonsterRule,
  switchBlockCanBeCollected as switchBlockCanBeCollectedRule,
  switchBlockIsHidden as switchBlockIsHiddenRule,
  isScrollWallBlockingSight,
  triggerPressureSwitch as triggerPressureSwitchRule,
  useColorSwitch as useColorSwitchRule,
} from '../features/world/switch-mechanisms.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor } from './actor-rules.js';
import { requestNetworkColorSwitch } from './network-color-switches.js';
import { toggleWorldActorSwitch } from './world-actor-switches.js';
import { getSwitchActionContext, withSwitchActionActor } from './switch-action-context.js';

const portsByRuntime = new WeakMap();
const localColorSwitchTargetsByRuntime = new WeakMap();

function createPorts(runtime) {
  return {
    getSize: () => runtime.state.world.地牢大小,
    getCell: (x, y) => runtime.state.world.地牢[y][x],
    isPulser: (item) => item instanceof runtime.types.开关脉冲器,
    isConveyor: (item) => item instanceof runtime.types.传送带,
    getScrollWallType: () => runtime.types.卷轴滚动墙,
    getSwitchState(family) {
      return family === 'redBlue' ? runtime.state.world.红蓝开关状态 : runtime.state.world.绿紫开关状态;
    },
    setSwitchState(family, value) {
      if (family === 'redBlue') runtime.state.world.红蓝开关状态 = value;
      else runtime.state.world.绿紫开关状态 = value;
    },
    notify(...args) {
      runtime.rules.notifications.显示通知.call(void 0, ...args);
    },
    log(...args) {
      runtime.rules.notifications.添加日志.call(void 0, ...args);
    },
    pushCreature(x, y) {
      runtime.rules.placement.推开生物.call(void 0, x, y);
    },
    draw() {
      runtime.rules.renderer.绘制.call(void 0);
    },
    updateViewport() {
      runtime.rules.camera.更新视口.call(void 0);
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

function resolveLocalActor(runtime, actor) {
  const localActor = getLocalActor(runtime);
  const selectedActor = actor === undefined ? localActor : actor;
  if (selectedActor !== localActor) {
    throw new TypeError('Color-switch interaction requires this runtime local actor');
  }
  return selectedActor;
}

export function isLocalColorSwitchInteractionTarget(runtime, item) {
  return localColorSwitchTargetsByRuntime.get(runtime)?.has(item) === true;
}

export function registerLocalColorSwitchInteractionTarget(runtime, item) {
  if (!localColorSwitchTargetsByRuntime.has(runtime)) {
    localColorSwitchTargetsByRuntime.set(runtime, new WeakSet());
  }
  localColorSwitchTargetsByRuntime.get(runtime).add(item);
}

export function getColorSwitchIndex(runtime, family, colors, indices) {
  const ports = getPorts(runtime);
  return getColorSwitchPaletteIndex(colors, indices, () => ports.getSwitchState(family));
}

export function getNativeColorSwitch(runtime, item) {
  if (!item) return null;
  for (const [name, type, family, key, colors] of [
    ['红蓝开关', 'rb', 'redBlue', '红蓝开关状态', ['红', '蓝']],
    ['绿紫开关', 'gp', 'greenPurple', '绿紫开关状态', ['绿', '紫']],
  ]) {
    const Type = runtime.types[name];
    if (
      Type &&
      Object.getPrototypeOf(item) === Type.prototype &&
      item.使用 === Type.prototype.使用 &&
      item.尝试互动 === Type.prototype.尝试互动
    )
      return { Type, type, family, key, colors };
  }
  return null;
}

export function interactWithLocalColorSwitch(runtime, item, actor) {
  if (isWorldActor(runtime, actor)) {
    const kind = getNativeColorSwitch(runtime, item);
    return kind
      ? toggleWorldActorSwitch(runtime, actor, {
          id: String(item.唯一标识),
          switchType: kind.type,
          x: item.x,
          y: item.y,
          floor: runtime.state.world.当前层数,
          expectedState: runtime.state.world[kind.key],
        }).used
      : false;
  }
  const selected = resolveLocalActor(runtime, actor),
    network = requestNetworkColorSwitch(runtime, selected, item);
  if (network !== null) return network;
  return interactWithColorSwitch(selected, item, () => item.使用());
}

export function useColorSwitch(runtime, item, colors, family, switchType, actor = null) {
  if (
    runtime.state.network?.联机模式 &&
    (runtime.session?.ready === false || runtime.session?.protocol?.enabled)
  )
    return false;
  actor ??= getSwitchActionContext(runtime)?.actor ?? null;
  return withSwitchActionActor(runtime, actor, () => {
    const ports = getPorts(runtime);
    const notify = (...args) => {
      if (actor)
        runtime.events?.emit?.('actor:notification', { id: actor.id, message: args[0], level: args[1] });
      else ports.notify(...args);
    };
    return useColorSwitchRule(item, colors, {
      getState: () => ports.getSwitchState(family),
      setState: (value) => ports.setSwitchState(family, value),
      notify,
      log: (...args) => (actor ? notify(...args) : ports.log(...args)),
      onToggle: (source) =>
        family === 'redBlue'
          ? applyRedBlueSwitchToggle(source, ports)
          : applyGreenPurpleSwitchToggle(source, switchType, ports),
    });
  });
}

export function triggerPressureSwitch(runtime, pressureSwitch, isActive) {
  if (
    runtime.state.network?.联机模式 &&
    (runtime.session?.ready === false || runtime.session?.protocol?.enabled)
  )
    return false;
  return triggerPressureSwitchRule(pressureSwitch, isActive, getPorts(runtime));
}

export function switchBlockBlocksMonster(runtime, family, color) {
  return switchBlockBlocksMonsterRule(color, getPorts(runtime).getSwitchState(family));
}

export function switchBlockIsHidden(runtime, family, color) {
  return switchBlockIsHiddenRule(color, getPorts(runtime).getSwitchState(family));
}

export function canCollectSwitchBlock() {
  return switchBlockCanBeCollectedRule();
}

export function getScrollWallBlocksSightForRuntime(runtime, item) {
  return isScrollWallBlockingSight(item, runtime.state.world.绿紫开关状态);
}
