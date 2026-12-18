import { getActiveEquipment } from '../player/equipment-query.js';

export function triggerPotionWaterEffect(entity, cell, actor, ports) {
  if (!cell || cell.环境 !== ports.data.environment.potionWater || !cell.药水数据) return;
  const targetKind = actor == null ? ports.effects.getActorlessTargetKind(entity) : null;
  if (actor != null) ports.effects.assertActorTarget(actor, entity);

  let suit = null;
  if (actor != null)
    suit = getActiveEquipment(actor).find((item) => item instanceof ports.types.chemicalSuit);
  else if (targetKind === 'pet') {
    const equipment = entity.自定义数据.get('装备') || {};
    suit = Object.values(equipment).find((item) => item instanceof ports.types.chemicalSuit);
  }

  if (suit) {
    if (!suit.自定义数据.get('不可破坏')) {
      const durability = suit.自定义数据.get('耐久') - 1;
      suit.自定义数据.set('耐久', durability);
      if (durability <= 0) {
        if (actor != null) {
          ports.effects.getDestroyItem(actor).call(void 0, suit.唯一标识, true);
          ports.effects.getNotify(actor).call(void 0, '防化服在酸性环境中损坏了！', '错误');
        } else {
          const equipment = entity.自定义数据.get('装备');
          for (const slot in equipment) {
            if (equipment[slot] === suit) {
              equipment[slot] = null;
              entity.更新宠物管理窗口();
              break;
            }
          }
          ports.effects.getAddLog().call(void 0, `${entity.名称} 的防化服损坏了！`, '警告');
        }
      } else if (actor != null) ports.effects.getRefreshEquipment(actor).call(void 0);
    }
    return;
  }

  const { 药水名称, 药水效果, 药水颜色, 药水图标, 药水持续, 药水强度 } = cell.药水数据;
  let Potion = ports.registry.getConstructor(药水名称);
  if (!Potion) {
    Potion = {
      治疗: ports.types.healingPotion,
      腐蚀: ports.types.acidPotion,
      狂暴: ports.types.ragePotion,
      隐身: ports.types.invisibilityPotion,
      抗火: ports.types.fireResistancePotion,
      中毒: ports.types.poisonPotion,
      冻结: ports.types.freezePotion,
      失明: ports.types.blindnessPotion,
    }[药水效果];
  }
  if (Potion) {
    const potion = new Potion({});
    potion.自定义数据.set('效果类型', 药水效果);
    if (actor == null) potion.对实体生效(entity, 药水强度, 药水持续);
    else potion.对实体生效(entity, 药水强度, 药水持续, actor);
  }
  cell.环境 = ports.data.environment.water;
  cell.药水数据 = null;
  ports.effects.getCellEffect().call(void 0, [{ x: cell.x, y: cell.y }], 药水颜色 || '#FFFFFF', 0);
}
