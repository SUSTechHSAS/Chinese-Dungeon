import {
  getPlayerVisionRange,
  isPositionIlluminated,
  rebuildIlluminationMap,
} from '../features/rendering/lighting.js';
import { getLocalActor } from './actor-directory.js';
import { sharedPlayerLightSources, unmanagedTimerLightSource } from './world-player-light.js';
import { movementInputPosition } from '../features/rendering/movement-animation.js';
import { displayedEquipmentPage } from './network-equipment-page.js';
import { STATE_BUNDLE_CAPABILITY } from '../features/network/state-messages.js';

const portsByRuntime = new WeakMap();

function getLightingPorts(runtime) {
  if (!portsByRuntime.has(runtime))
    portsByRuntime.set(runtime, {
      get world() {
        return runtime.state.world;
      },
      get game() {
        return runtime.state.game;
      },
      get rules() {
        return runtime.rules;
      },
      get platform() {
        return runtime.platform;
      },
      get types() {
        return runtime.types;
      },
      get localIsObserver() {
        return runtime.players?.localIsObserver === true;
      },
      ensureIlluminationMap: () => ensureLocalIlluminationMap(runtime),
      getSharedPlayerLights: () => sharedPlayerLightSources(runtime),
      getTimerLightSource: (timer) => unmanagedTimerLightSource(runtime, timer),
      getViewEquipmentPage: (actor) => displayedEquipmentPage(runtime, actor),
      getViewPosition: (actor) =>
        runtime.session?.hasCapability?.(STATE_BUNDLE_CAPABILITY) === true &&
        runtime.state.network?.联机模式 === true
          ? movementInputPosition(actor)
          : null,
    });
  return portsByRuntime.get(runtime);
}

export function getLocalPlayerVisionRange(runtime, actor) {
  const localActor = getLocalActor(runtime);
  if (actor !== undefined && actor !== localActor)
    throw new TypeError('Player vision requires this runtime local actor');
  return getPlayerVisionRange(localActor, getLightingPorts(runtime));
}

// A dirty map is rebuilt only after visibility policy actually requires it. Daylight, blindness
// and another dark room do not consult the map. Invalidation while building must not be lost.
const illuminationStates = new WeakMap();

function illuminationState(runtime) {
  if (!illuminationStates.has(runtime))
    illuminationStates.set(runtime, { dirty: false, version: 0, rebuilding: false });
  return illuminationStates.get(runtime);
}

export function markLocalIlluminationStale(runtime) {
  const state = illuminationState(runtime);
  state.dirty = true;
  state.version = state.version === Number.MAX_SAFE_INTEGER ? 0 : state.version + 1;
}

export function ensureLocalIlluminationMap(runtime) {
  const state = illuminationStates.get(runtime);
  if (state?.rebuilding) throw new Error('Illumination rebuild cannot reenter');
  if (state?.dirty) runtime.rules.lighting.更新光源地图.call(void 0);
}

/** Mutations can draw synchronously, throw, or replace roots before their final callback. */
export function withLocalIlluminationInvalidation(runtime, operation) {
  markLocalIlluminationStale(runtime);
  try {
    return operation();
  } finally {
    markLocalIlluminationStale(runtime);
  }
}

export function isPositionIlluminatedForLocalPlayer(runtime, targetX, targetY) {
  return isPositionIlluminated(getLocalActor(runtime), targetX, targetY, getLightingPorts(runtime));
}

// Bare lighting installations may declare, but never initialize, unrelated actor/network fields.
// Capture their data/accessor identity without executing unused getters or adding binding scans.
function lightingFieldRoot(owner, key) {
  return owner == null ? undefined : Object.getOwnPropertyDescriptor(owner, key);
}

function matchesLightingFieldRoot(owner, key, before) {
  const after = lightingFieldRoot(owner, key);
  return (
    Boolean(after) === Boolean(before) &&
    after?.value === before?.value &&
    after?.get === before?.get &&
    after?.set === before?.set
  );
}

export function rebuildLocalIlluminationMap(runtime) {
  const state = illuminationState(runtime);
  if (state.rebuilding) throw new Error('Illumination rebuild cannot reenter');
  state.dirty = true;
  state.rebuilding = true;
  try {
    const version = state.version,
      actor = getLocalActor(runtime),
      world = runtime.state.world,
      game = runtime.state.game,
      player = runtime.state.player,
      position = actor.position,
      attributes = actor.attributes,
      statuses = actor.statuses,
      equipment = lightingFieldRoot(actor, 'equipment'),
      page = lightingFieldRoot(actor, 'equipmentPage'),
      playerEquipment = lightingFieldRoot(player, '玩家装备'),
      playerPage = lightingFieldRoot(player, '当前装备页'),
      x = position.x,
      y = position.y,
      dungeon = world.地牢,
      floor = lightingFieldRoot(world, '当前层数'),
      size = world.地牢大小,
      weather = world.当前天气效果,
      roomMap = world.房间地图,
      rooms = world.房间列表,
      timers = world.所有计时器,
      monsters = world.所有怪物,
      monsterStatuses = world.怪物状态表,
      network = runtime.state.network,
      players = lightingFieldRoot(network, '其他玩家列表'),
      lightMap = game.光源地图;
    // Writes stay on the captured game/map even if a replaceable LOS callback publishes a new root.
    const result = rebuildIlluminationMap(actor, { ...getLightingPorts(runtime), world, game });
    if (
      state.version !== version ||
      getLocalActor(runtime) !== actor ||
      runtime.state.world !== world ||
      runtime.state.game !== game ||
      runtime.state.player !== player ||
      actor.position !== position ||
      position.x !== x ||
      position.y !== y ||
      actor.attributes !== attributes ||
      actor.statuses !== statuses ||
      !matchesLightingFieldRoot(actor, 'equipment', equipment) ||
      !matchesLightingFieldRoot(actor, 'equipmentPage', page) ||
      !matchesLightingFieldRoot(player, '玩家装备', playerEquipment) ||
      !matchesLightingFieldRoot(player, '当前装备页', playerPage) ||
      world.地牢 !== dungeon ||
      !matchesLightingFieldRoot(world, '当前层数', floor) ||
      world.地牢大小 !== size ||
      world.当前天气效果 !== weather ||
      world.房间地图 !== roomMap ||
      world.房间列表 !== rooms ||
      world.所有计时器 !== timers ||
      world.所有怪物 !== monsters ||
      world.怪物状态表 !== monsterStatuses ||
      runtime.state.network !== network ||
      !matchesLightingFieldRoot(network, '其他玩家列表', players) ||
      game.光源地图 !== lightMap
    )
      throw new Error('Illumination changed during rebuild');
    state.dirty = false;
    return result;
  } finally {
    // A failed or obsolete rebuild leaves the existing Set partial but dirty; no reader accepts it.
    state.rebuilding = false;
  }
}
