import { encodeArmorCharges } from '../features/player/armor-charge-data.js';

export function serializePlayerSaveResources(ports, 全局物品标识映射) {
  const 序列化玩家背包 = Array.from(ports.actor.inventory.values())
    .map(ports.effects.getSerializeItem(ports.actor))
    .filter((物品数据) => 物品数据 != null);

  const 序列化玩家装备 = Array.from(ports.actor.equipment.entries())
    .map(([槽位, 物品实例]) =>
      物品实例
        ? {
            槽位: 槽位,
            唯一标识符串: 全局物品标识映射.get(物品实例.唯一标识),
          }
        : null,
    )
    .filter((装备数据) => 装备数据 != null);

  const 序列化玩家状态 = ports.actor.statuses
    .map((状态实例) => {
      const armorCharges = encodeArmorCharges(状态实例, (source) => 全局物品标识映射.get(source.唯一标识));
      let 来源标识符串 = null;
      if (状态实例.来源 && 状态实例.来源.唯一标识) {
        来源标识符串 = 全局物品标识映射.get(状态实例.来源.唯一标识);
      }
      return {
        类型: 状态实例.类型,
        颜色: 状态实例.颜色,
        图标: 状态实例.图标,
        持续时间: 状态实例.持续时间,
        剩余回合: 状态实例.剩余回合,
        强度: 状态实例.强度,
        来源类名: 状态实例.来源?.constructor.name,
        来源标识符串: 来源标识符串,
        ...(armorCharges === undefined ? {} : { armorCharges }),
      };
    })
    .filter((状态数据) => 状态数据 != null);

  const 序列化激活卷轴 = Array.from(ports.actor.activeScrolls)
    .map((卷轴实例) => 全局物品标识映射.get(卷轴实例.唯一标识))
    .filter((标识符串) => 标识符串 != null);

  return {
    inventory: 序列化玩家背包,
    equipment: 序列化玩家装备,
    statuses: 序列化玩家状态,
    scrolls: 序列化激活卷轴,
  };
}
export function capturePlayerSavePercentages(ports) {
  const 当前生命值百分比 = parseFloat(ports.actor.attributes.当前生命值) || 100;
  const 当前能量值百分比 = parseFloat(ports.actor.attributes.当前能量值) || 100;

  return { health: 当前生命值百分比, power: 当前能量值百分比 };
}
export function snapshotPlayerSave(ports, resources, percentages) {
  return {
    x: ports.actor.position.x,
    y: ports.actor.position.y,
    属性: { ...ports.actor.attributes },
    最大背包容量: ports.actor.inventoryCapacity,
    背包: ports.game.游戏状态 !== '地图编辑器' ? resources.inventory : [],
    装备: resources.equipment,
    状态: resources.statuses,
    当前生命值百分比: percentages.health,
    当前能量值百分比: percentages.power,
    最大装备槽数量: ports.actor.equipmentCapacity,
  };
}
