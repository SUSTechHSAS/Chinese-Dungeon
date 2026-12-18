import { getLocalWeaponDomain, resolveWeaponScope } from './weapon-domain.js';
import { getItemOwner } from '../features/items/ownership.js';
import { createItemWorkflowScope } from '../features/items/workflow-scope.js';
import { createTargetedItemClick } from '../ui/items/targeted-click.js';
import { getLocalActor } from './actor-directory.js';
import { isWorldActor } from './actor-rules.js';
import { createWorldCoinPistolScope } from './world-actor-coin-pistol.js';
import { createWorldSniperScope } from './world-actor-sniper.js';

const localContexts = new WeakMap();
const effectsByOperation = Object.freeze({
  pistol: [
    'getMethod',
    'getNotify',
    'getDeductGold',
    'getRefreshInventory',
    'getCellEffect',
    'getCanStep',
    'getStraightPath',
  ],
  sniper: [
    'getMethod',
    'getNotify',
    'getDeductGold',
    'getDestroyItem',
    'getRefreshEquipment',
    'getCellEffect',
    'getLineCells',
    'getTargetHandler',
  ],
});

function localFirearmPorts(runtime) {
  const weaponStats = getLocalWeaponDomain(runtime).ports;
  return {
    types: {
      get pet() {
        return runtime.types.宠物;
      },
      get gold() {
        return runtime.types.金币;
      },
    },
    world: {
      get dungeon() {
        return runtime.state.world.地牢;
      },
      get cellTypes() {
        return runtime.data.单元格类型;
      },
      get monsterStates() {
        return runtime.data.怪物状态;
      },
    },
    get online() {
      return runtime.state.network.联机模式;
    },
    getWeaponAttackPower: (item) => weaponStats.getWeaponAttackPower(item),
    getFinalWeaponAttackRange: (item) => weaponStats.getFinalWeaponAttackRange(item),
    getFinalWeaponCooldown: (item) => weaponStats.getFinalWeaponCooldown(item),
    getWeaponDurabilityCost: (item) => weaponStats.getWeaponDurabilityCost(item),
    get transport() {
      return runtime.session;
    },
    view: {
      get canvas() {
        return runtime.view.canvas;
      },
      get cameraX() {
        return runtime.players
          ? runtime.state.render.当前相机X ?? runtime.state.render.视口偏移X
          : runtime.state.render.视口偏移X;
      },
      get cameraY() {
        return runtime.players
          ? runtime.state.render.当前相机Y ?? runtime.state.render.视口偏移Y
          : runtime.state.render.视口偏移Y;
      },
      get cellSize() {
        return runtime.state.game.单元格大小;
      },
    },
    effects: {
      getMethod: (_actor, receiver, name) => receiver[name],
      getNotify: () => runtime.rules.notifications.显示通知,
      getDeductGold: () => runtime.rules.reforging.扣除金币,
      getDestroyItem: () => runtime.rules.inventory.处理销毁物品,
      getRefreshInventory: () => runtime.rules.inventory.更新背包显示,
      getRefreshEquipment: () => runtime.rules.equipment.更新装备显示,
      getCellEffect: () => runtime.rules.effects.计划显示格子特效,
      getLineCells: () => runtime.rules.geometry.获取直线格子,
      getCanStep: () => runtime.rules.movement.检查移动可行性,
      getStraightPath: () => runtime.rules.pathfinding.获取直线路径,
      getTargetHandler: () => createTargetedItemClick,
    },
  };
}

function localFirearmContext(runtime) {
  if (!localContexts.has(runtime))
    localContexts.set(runtime, {
      actor: getLocalActor(runtime),
      ports: localFirearmPorts(runtime),
    });
  return localContexts.get(runtime);
}

function hasFields(value, names) {
  return (
    value != null &&
    (typeof value === 'object' || typeof value === 'function') &&
    names.every((name) => name in value)
  );
}

function validateOwnedPorts(item, ports, operation) {
  for (const name of effectsByOperation[operation]) {
    if (typeof ports.effects?.[name] !== 'function')
      throw new TypeError('Missing owned firearm capability: ' + name);
  }
  if (
    !hasFields(ports.types, ['pet', 'gold']) ||
    !hasFields(ports.world, ['dungeon', 'cellTypes', 'monsterStates'])
  )
    throw new TypeError('Missing owned firearm world/types');
  if (
    operation === 'sniper' &&
    (!hasFields(ports, ['online', 'transport']) ||
      !hasFields(ports.view, ['canvas', 'cameraX', 'cameraY', 'cellSize']) ||
      typeof ports.view.canvas?.getBoundingClientRect !== 'function')
  )
    throw new TypeError('Missing owned firearm targeting view/transport');
}

/** Local compatibility is lazy; an explicit owner must supply its own world, payment and observers. */
export function resolveFirearmContext(item, runtime, operation) {
  if (!Object.hasOwn(effectsByOperation, operation)) throw new TypeError('Unknown firearm operation');
  const owner = getItemOwner(item);
  const actor = getLocalActor(runtime);
  if (owner && owner !== actor) {
    if (operation === 'pistol' && isWorldActor(runtime, owner))
      return createWorldCoinPistolScope(runtime, resolveWeaponScope(item, runtime));
    if (operation === 'sniper' && isWorldActor(runtime, owner))
      return createWorldSniperScope(runtime, resolveWeaponScope(item, runtime));
    throw new TypeError('Firearm belongs to another actor or is not the current runtime local actor');
  }
  const context = localFirearmContext(runtime);
  const scope = createItemWorkflowScope(item, context, owner, {
    ownershipError: 'Firearm workflow ownership changed',
  });
  if (owner) validateOwnedPorts(item, context.ports, operation);
  scope.check();
  return scope;
}

/** Exact registered chain methods can continue their original weapon scope, never a foreign one. */
export function continueFirearmContext(execution, runtime, operation) {
  execution.check();
  if (operation === 'pistol' && isWorldActor(runtime, execution.actor))
    return createWorldCoinPistolScope(runtime, execution);
  if (operation === 'sniper' && isWorldActor(runtime, execution.actor))
    return createWorldSniperScope(runtime, execution);
  return resolveFirearmContext(execution.item, runtime, operation);
}
