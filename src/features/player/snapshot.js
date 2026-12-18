import { applyPlayerItemSnapshot } from '../inventory/item-snapshot.js';

function updatePosition(actor, snapshot, effects) {
  if (!snapshot.位置) return;
  actor.position.x = snapshot.位置.x;
  actor.position.y = snapshot.位置.y;
  effects.getLighting(actor).call(void 0);
  effects.getMinimap(actor).call(void 0);
  effects.getViewport(actor).call(void 0);
}

function updateAttributes(actor, snapshot, effects) {
  if (!snapshot.属性) return;
  const oldHealth = actor.attributes.当前生命值;
  Object.assign(actor.attributes, snapshot.属性);
  effects.getAttributeFeedback(actor).call(void 0, oldHealth);
}

function updateItems(actor, snapshot, effects) {
  const inventory = snapshot.背包;
  const equipment = snapshot.装备;
  applyPlayerItemSnapshot(
    actor,
    {
      inventory,
      equipment: equipment && equipment.map((entry) => ({ slot: parseInt(entry.槽位), record: entry.物品 })),
    },
    { effects },
  );
  if (inventory) effects.getRefreshInventory(actor).call(void 0);
  if (equipment) effects.getRefreshEquipment(actor).call(void 0);
}

function updateStatuses(actor, snapshot, effects) {
  if (!snapshot.状态效果) return;
  actor.statuses.forEach((status) => {
    if (status.进度条实例) {
      const progress = status.进度条实例;
      Reflect.apply(effects.getDestroyProgress(actor, progress), progress, []);
    }
  });
  actor.statuses = [];
  snapshot.状态效果.forEach((record) => {
    new (effects.getStatusType(actor))(
      record.类型,
      record.颜色,
      record.图标,
      record.持续时间,
      record.剩余回合,
      null,
      null,
      record.强度,
    );
  });
}

/** Apply the existing selfUpdate payload to an explicit player; transport and DOM stay outside. */
export function applyPlayerSnapshot(actor, snapshot, { effects }) {
  if (effects.isDeathVisible(actor)) return;
  updatePosition(actor, snapshot, effects);
  if (snapshot.融合区) effects.getFusionUpdate(actor).call(void 0, snapshot.融合区);
  updateAttributes(actor, snapshot, effects);
  updateItems(actor, snapshot, effects);
  updateStatuses(actor, snapshot, effects);
  // Page 0 is a valid server page; only an absent field leaves the local page unchanged.
  if (snapshot.装备页 != null) actor.equipmentPage = snapshot.装备页;
  effects.getRefreshInterface(actor).call(void 0);
  effects.getRefreshEquipment(actor).call(void 0);
  effects.getRefreshInventory(actor).call(void 0);
  effects.getResourceBars(actor).call(void 0);
}
