import { getWorldActorNavigation } from './world-actor-targeting.js';
import { selectActorLanding } from './player-landing-selector.js';
import { requireLocalScrollWorkflow } from './item-scrolls.js';
import { getItemOwner } from '../features/items/ownership.js';
import { createItemWorkflowScope } from '../features/items/workflow-scope.js';
import { createTargetedItemClick } from '../ui/items/targeted-click.js';
import { getLocalActor } from './actor-directory.js';
import { beginWorldActorScrollInteraction } from './world-actor-scroll-interactions.js';
import { beginNetworkTranslocationAim } from './network-sniper-targeting.js';
import { hasWorldActorScrollBinding } from './world-actor-scrolls.js';
import { createLocalTranslocationRelocator } from './world-actor-translocation.js';

export function useTranslocationForRuntime(item, runtime, local) {
  const owner = getItemOwner(item);
  if (owner && owner !== getLocalActor(runtime)) {
    if (!hasWorldActorScrollBinding(runtime, item))
      throw new TypeError('Translocation requires this runtime local actor');
    return beginWorldActorScrollInteraction(runtime, item, 'translocate');
  }
  if (
    !owner &&
    hasWorldActorScrollBinding(runtime, item) &&
    getLocalActor(runtime).inventory.get(item.唯一标识) !== item
  )
    return false;
  if (runtime.session?.protocol?.enabled && runtime.state.network.联机模式) {
    const actor = getLocalActor(runtime);
    if (
      runtime.session.ready === false ||
      actor.inventory.get(item.唯一标识) !== item ||
      !(actor.attributes.当前生命值 > 0)
    )
      return false;
    return beginNetworkTranslocationAim(runtime, actor, item);
  }
  return local();
}

const localContexts = new WeakMap();
const translocationTypes = Object.freeze({
  monster: '怪物',
  item: '物品',
  giant: '巨人怪物',
  giantPart: '巨人部位',
  centipede: '蜈蚣怪物',
  centipedePart: '蜈蚣部位',
});
function localTranslocationContext(runtime) {
  if (!localContexts.has(runtime)) {
    const types = {};
    for (const [key, name] of Object.entries(translocationTypes))
      Object.defineProperty(types, key, { get: () => runtime.types[name] });
    localContexts.set(runtime, {
      actor: getLocalActor(runtime),
      ports: {
        types,
        get online() {
          return runtime.state.network.联机模式;
        },
        get transport() {
          return runtime.session;
        },
        get initialEnergy() {
          return runtime.state.game.自定义全局设置.初始能量值;
        },
        world: {
          get dungeon() {
            return runtime.state.world.地牢;
          },
          get survivalChallenge() {
            return runtime.state.game.生存挑战激活;
          },
          get cellTypes() {
            return runtime.data.单元格类型;
          },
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
          getLineOfSight: (actor) =>
            runtime.players ? getWorldActorNavigation(runtime, actor).canTranslocate : runtime.rules.pathfinding.检查视线,
          getPositionAvailable: () => runtime.rules.placement.位置是否可用,
          getLanding: (actor) => selectActorLanding(runtime, actor),
          getHud: () => runtime.rules.input.触发HUD显示,
          getRefreshInventory: () => runtime.rules.inventory.更新背包显示,
          getRefreshEquipment: () => runtime.rules.equipment.更新装备显示,
          getUpdateViewport: () => runtime.rules.camera.更新视口,
          getTargetHandler: () => createTargetedItemClick,
        },
      },
    });
  }
  return localContexts.get(runtime);
}

export function resolveTranslocationContext(item, runtime) {
  const actor = getLocalActor(runtime);
  const owner = getItemOwner(item);
  if (owner && owner !== actor) throw new TypeError('Translocation requires this runtime local actor');
  if (!owner) requireLocalScrollWorkflow(item, '易位工作流');
  const context = localTranslocationContext(runtime);
  const ports = Object.create(context.ports, {
    relocateManagedTarget: { value: createLocalTranslocationRelocator(runtime, actor) },
  });
  const scope = createItemWorkflowScope(item, { actor: context.actor, ports }, owner, {
    ownershipError: 'Translocation workflow ownership changed',
  });
  scope.check();
  return scope;
}
