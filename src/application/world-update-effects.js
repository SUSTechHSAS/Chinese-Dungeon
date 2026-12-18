import {
  applyGridEffectEvents,
  applyGridEffectMessage,
  enqueueExplosionEvents,
} from '../ui/network-world-effects.js';
import { getLocalActor } from './actor-directory.js';
import { isPositionIlluminatedForLocalPlayer } from './lighting.js';
import { STATE_BUNDLE_CAPABILITY } from '../features/network/state-messages.js';

const localPorts = new WeakMap();
const cleanupInstalled = new WeakSet();

/** Use the viewer's committed fog/light policy, never another player's private exploration. */
export function isNetworkWorldEffectCellVisible(runtime, x, y) {
  if (runtime.session?.hasCapability?.(STATE_BUNDLE_CAPABILITY) !== true) return true;
  const world = runtime.state.world;
  if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y) || !world.地牢[y]?.[x]) return false;
  const actor = getLocalActor(runtime);
  const mode = runtime.state.game.游戏状态;
  if (mode === '地图编辑器') return true;
  const roomId = world.房间地图[y]?.[x];
  if (mode !== '图鉴' && roomId !== -1 && !actor.visitedRooms.has(roomId) && !actor.attributes.透视)
    return false;
  if (world.地牢生成方式 === 'cave' && !actor.attributes.透视 && !actor.revealedCells.has(`${x},${y}`))
    return false;
  return isPositionIlluminatedForLocalPlayer(runtime, x, y);
}

export function clearLocalWorldUpdateEffects(runtime) {
  const render = runtime.state.render;
  for (const item of render?.活动DOM特效 ?? []) item.element?.remove?.();
  if (render) {
    render.活动DOM特效 = [];
    render.待显示格子特效队列 = [];
  }
  if (runtime.state.ui) runtime.state.ui.待显示爆炸范围 = [];
  for (const element of runtime.platform.document?.querySelectorAll?.('.浮动文字') ?? []) element.remove();
}

function installWorldEffectCleanup(runtime) {
  if (cleanupInstalled.has(runtime)) return;
  cleanupInstalled.add(runtime);
  const stops = [];
  for (const event of ['protocol:reset', 'session:disconnected']) {
    const off = runtime.events?.on?.(event, () => clearLocalWorldUpdateEffects(runtime));
    if (typeof off === 'function') stops.push(off);
  }
  runtime.onDispose?.(() => {
    clearLocalWorldUpdateEffects(runtime);
    for (const off of stops) off();
  });
}

export function getLocalWorldUpdateEffectPorts(runtime) {
  installWorldEffectCleanup(runtime);
  if (!localPorts.has(runtime)) {
    localPorts.set(runtime, {
      effects: {
        getPlanGridEffect: () => runtime.rules.effects.计划显示格子特效,
      },
      get pendingExplosionAreas() {
        return runtime.state.ui.待显示爆炸范围;
      },
    });
  }
  return localPorts.get(runtime);
}

export function applyLocalWorldUpdateGridEffects(runtime, events) {
  if (runtime.session?.hasCapability?.(STATE_BUNDLE_CAPABILITY) !== true)
    return applyGridEffectEvents(getLocalWorldUpdateEffectPorts(runtime), events);
  const visible = events
    .map((event) => ({
      ...event,
      路径: event.路径.filter((node) => isNetworkWorldEffectCellVisible(runtime, node.x, node.y)),
    }))
    .filter((event) => event.路径.length > 0);
  applyGridEffectEvents(getLocalWorldUpdateEffectPorts(runtime), visible);
}

export function applyLocalWorldUpdateExplosionEvents(runtime, events) {
  if (runtime.session?.hasCapability?.(STATE_BUNDLE_CAPABILITY) !== true)
    return enqueueExplosionEvents(getLocalWorldUpdateEffectPorts(runtime), events);
  const visible = events
    .map((event) => ({
      ...event,
      爆炸点列表: event.爆炸点列表.filter((node) => isNetworkWorldEffectCellVisible(runtime, node.x, node.y)),
    }))
    .filter((event) => event.爆炸点列表.length > 0);
  enqueueExplosionEvents(getLocalWorldUpdateEffectPorts(runtime), visible);
}

export function applyLocalGridEffectMessage(runtime, event) {
  if (runtime.session?.hasCapability?.(STATE_BUNDLE_CAPABILITY) !== true)
    return applyGridEffectMessage(getLocalWorldUpdateEffectPorts(runtime), event);
  const visible = {
    ...event,
    路径: event.路径.filter((node) => isNetworkWorldEffectCellVisible(runtime, node.x, node.y)),
  };
  if (visible.路径.length > 0) applyGridEffectMessage(getLocalWorldUpdateEffectPorts(runtime), visible);
}
