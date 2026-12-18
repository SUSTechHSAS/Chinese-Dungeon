/**
 * features/dialogue/actions
 * The three dialogue actions that touch the world. Item construction, collection, dropping,
 * switch state and cell effects all arrive as explicit capabilities.
 */
import {
  selfDestructDialogueNpc as clearDialogueNpcCell,
  toggleDialogueSwitchState,
} from './world-actions.js';

/** Give-item keeps the original membership test: a full inventory drops the item at the actor. */
function giveDialogueItem(ports, 动作) {
  const 类构造器 = ports.effects.getConstructor(ports.actor, 动作.itemClass);
  if (!类构造器) return;
  const 物品 = new 类构造器(动作.itemConfig || {});
  // Remote providers bind execution domains before collection; local compatibility has no-op.
  ports.effects.bindItem?.(ports.actor, 物品);
  if (Reflect.apply(ports.effects.getCollectItem(ports.actor), undefined, [物品, true])) {
    Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [`获得了 ${物品.获取名称()}`, '成功']);
  } else {
    Reflect.apply(ports.effects.getNotify(ports.actor), undefined, ['背包已满，物品掉落在了地上', '警告']);
    Reflect.apply(ports.effects.getPlaceItem(ports.actor), undefined, [
      物品,
      ports.actor.position.x,
      ports.actor.position.y,
    ]);
  }
}

/** The two colour switches share a toggle, not a state: they keep their own names. */
function toggleDialogueSwitch(ports, 动作) {
  const toggleSwitch = ports.worldActions?.toggleSwitch || ports.effects?.toggleSwitch;
  const result = toggleSwitch
    ? Reflect.apply(toggleSwitch, undefined, [ports.actor, 动作.switchType])
    : toggleDialogueSwitchState(ports.world, 动作.switchType);
  if (result?.key === '红蓝开关状态') {
    Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [
      `红蓝开关已切换为: ${ports.world.红蓝开关状态}`,
      '信息',
    ]);
  } else if (result?.key === '绿紫开关状态') {
    Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [
      `绿紫开关已切换为: ${ports.world.绿紫开关状态}`,
      '信息',
    ]);
  }
  Reflect.apply(ports.effects.getUpdateViewport(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getRender(ports.actor), undefined, []);
}

/** Self-destruct only clears the cell that still holds this NPC, then plays a grey effect. */
function selfDestructDialogueNpc(ports, npc) {
  const destroy = ports.worldActions?.selfDestruct || ports.effects?.selfDestruct;
  if (destroy) Reflect.apply(destroy, undefined, [ports.actor, npc]);
  else clearDialogueNpcCell(ports.world, ports.data, npc);

  Reflect.apply(ports.effects.getPlanCellEffect(ports.actor), undefined, [
    [{ x: npc.x, y: npc.y }],
    'AAAAAA',
    0,
  ]);
}

/** Every action redraws once at the end, including the unknown ones the original ignores. */
export function runDialogueActions(ports, actions, npc) {
  if (!actions) return;
  actions.forEach((动作) => {
    if (动作.type === 'giveItem' && 动作.itemClass) {
      giveDialogueItem(ports, 动作);
    } else if (动作.type === 'toggleSwitch') {
      toggleDialogueSwitch(ports, 动作);
    } else if (动作.type === 'selfDestruct') {
      selfDestructDialogueNpc(ports, npc);
    }
    Reflect.apply(ports.effects.getRender(ports.actor), undefined, []);
  });
}
