import { selfDestructDialogueNpc, toggleDialogueSwitchState } from '../features/dialogue/world-actions.js';
import { getLocalActor } from './actor-directory.js';

const localPorts = new WeakMap();

/** Dialogue capabilities stay lazy so a replaced rule or registry is read on the next action. */
function dialogueEffects(runtime) {
  return {
    getConstructor: (_actor, name) => runtime.registry.constructors[name],
    getCollectItem: () => runtime.rules.inventory.尝试收集物品,
    getNotify: () => runtime.rules.notifications.显示通知,
    getPlaceItem: () => runtime.rules.placement.放置物品到单元格,
    getUpdateViewport: () => runtime.rules.camera.更新视口,
    getRender: () => runtime.rules.renderer.绘制,
    getPlanCellEffect: () => runtime.rules.effects.计划显示格子特效,
    toggleSwitch: (_actor, switchType) => toggleDialogueSwitchState(runtime.state.world, switchType),
    selfDestruct: (_actor, npc) => selfDestructDialogueNpc(runtime.state.world, runtime.data, npc),
    // Legacy local items remain unbound; remote providers must replace this with an explicit binder.
    bindItem: () => {},
    getSetInterval: () => runtime.platform.setInterval,
    getClearInterval: () => runtime.platform.clearInterval,
  };
}

/** Local compatibility assembly for the NPC dialogue overlay and its world actions. */
export function getLocalDialoguePorts(runtime) {
  if (!localPorts.has(runtime))
    localPorts.set(runtime, {
      actor: getLocalActor(runtime),
      effects: dialogueEffects(runtime),
      get world() {
        return runtime.state.world;
      },
      get data() {
        return runtime.data;
      },
      get document() {
        return runtime.platform.document;
      },
      optionalGsap: () => runtime.platform.optionalGlobal('gsap'),
      get gsap() {
        return runtime.platform.globals.gsap;
      },
    });
  return localPorts.get(runtime);
}

export function warnLocalDialogueRejection(runtime, message) {
  return runtime.platform?.console?.warn?.(message);
}

/** Forward a custom NPC's stored dialogue through the current runtime rule. */
export function interactCustomNpcForRuntime(runtime, configuration, npc, actor) {
  const result = configuration
    ? runtime.rules.dialogue.显示对话界面.call(void 0, configuration, npc, actor)
    : undefined;
  return result === false ? false : true;
}
