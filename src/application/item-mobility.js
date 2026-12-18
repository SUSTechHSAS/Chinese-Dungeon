import { getLocalPlayerFieldSetter } from './player-context.js';
import { selectActorLanding } from './player-landing-selector.js';
import { getItemOwner, resolveItemDomain } from '../features/items/ownership.js';
import { createItemWorkflowScope } from '../features/items/workflow-scope.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor } from './actor-rules.js';
import { resolveWeaponScope } from './weapon-domain.js';
import { createWorldActorMobilityScope } from './world-actor-mobility.js';

const localDomains = new WeakMap();
const travelEffects = [
  'getCellEffect',
  'getCanMove',
  'getLanding',
  'getUpdateViewport',
  'getRender',
  'getSetTimeout',
  'getClearTimeout',
  'getSetGrappleTimer',
];
const requiredEffects = Object.freeze({
  charge: [
    'getMethod',
    'getNotify',
    'getSpendEnergy',
    'getDestroyItem',
    'getRefreshEquipment',
    'getCellEffect',
    'getCanMoveStraight',
    'getLanding',
    'getUpdateViewport',
  ],
  grapple: [
    ...travelEffects,
    'getMethod',
    'getNotify',
    'getDestroyItem',
    'getRefreshEquipment',
    'getFindPath',
  ],
  'grapple-move': travelEffects,
});

/** These legacy effects remain local-only; an owned actor must provide real movement/landing adapters. */
function localMobilityDomain(runtime) {
  if (!localDomains.has(runtime)) {
    const world = {};
    for (const [name, key] of [
      ['dungeon', '地牢'],
      ['size', '地牢大小'],
      ['roomMap', '房间地图'],
    ])
      Object.defineProperty(world, name, { get: () => runtime.state.world[key] });
    Object.defineProperty(world, 'cellTypes', { get: () => runtime.data.单元格类型 });
    localDomains.set(runtime, {
      actor: getLocalActor(runtime),
      ports: {
        world,
        types: {
          get pet() {
            return runtime.types.宠物;
          },
        },
        settings: {
          get initialEnergy() {
            return runtime.state.game.自定义全局设置.初始能量值;
          },
        },
        effects: {
          getMethod: (_actor, receiver, name) => receiver[name],
          getNotify: () => runtime.rules.notifications.显示通知,
          getSpendEnergy: () => runtime.rules.energy.扣除能量,
          getDestroyItem: () => runtime.rules.inventory.处理销毁物品,
          getRefreshEquipment: () => runtime.rules.equipment.更新装备显示,
          getCellEffect: () => runtime.rules.effects.计划显示格子特效,
          getCanMove: () => runtime.rules.movement.检查移动可行性,
          getCanMoveStraight: () => runtime.rules.movement.检查直线移动可行性,
          getFindPath: () => runtime.rules.pathfinding.广度优先搜索路径,
          getLanding: (actor) => selectActorLanding(runtime, actor),
          getUpdateViewport: () => runtime.rules.camera.更新视口,
          getRender: () => runtime.rules.renderer.绘制,
          getSetTimeout: () => runtime.platform.setTimeout,
          getClearTimeout: () => runtime.platform.clearTimeout,
          // Select the old input object before evaluating the scheduling RHS, just like the assignment.
          getSetGrappleTimer: () => getLocalPlayerFieldSetter(runtime, 'grappleTimer'),
        },
      },
    });
  }
  return localDomains.get(runtime);
}

function hasFields(value, names) {
  return (
    value != null &&
    (typeof value === 'object' || typeof value === 'function') &&
    names.every((name) => name in value)
  );
}

function validateOwnedMobility(item, ports, operation) {
  if (operation !== 'grapple-move') resolveItemDomain(item, 'weapon');
  for (const name of requiredEffects[operation])
    if (typeof ports.effects?.[name] !== 'function')
      throw new TypeError('Missing owned mobility capability: ' + name);
  if (
    (operation === 'charge' &&
      (!hasFields(ports.world, ['dungeon']) ||
        !hasFields(ports.types, ['pet']) ||
        !hasFields(ports.settings, ['initialEnergy']))) ||
    (operation === 'grapple' && !hasFields(ports.world, ['dungeon', 'size', 'roomMap', 'cellTypes']))
  )
    throw new TypeError('Missing owned mobility world/types/settings');
}

/** Bind deferred motion to the activation actor; late binding never reroutes a pending grapple. */
export function resolveMobilityScope(item, runtime, operation) {
  if (!Object.hasOwn(requiredEffects, operation)) throw new TypeError('Unknown mobility operation');
  const owner = getItemOwner(item);
  if (isWorldActor(runtime, owner))
    return createWorldActorMobilityScope(runtime, resolveWeaponScope(item, runtime), operation);
  const context = resolveItemDomain(item, 'mobility', () => localMobilityDomain(runtime));
  const scope = createItemWorkflowScope(item, context, owner, {
    ownershipError: 'Item mobility ownership changed',
  });
  if (owner) validateOwnedMobility(item, context.ports, operation);
  scope.check();
  return scope;
}

export function continueMobilityScope(execution, runtime, operation) {
  execution.check();
  return isWorldActor(runtime, execution.actor)
    ? createWorldActorMobilityScope(runtime, execution, operation)
    : resolveMobilityScope(execution.item, runtime, operation);
}
