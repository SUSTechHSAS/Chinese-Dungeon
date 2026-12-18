import { createPresetType } from '../../preset-type.js';
import { getEntityIcon, getEntityType } from '../../../application/entity-content-context.js';

export const id = 'entities/items/accessories/presets';

// These are configuration variants, not new pet behaviors. Pet rules still recognize each type.
const presets = {
  陷阱先锋饰品: {
    名称: '陷阱先锋',
    品质: 3,
    颜色索引: 1,
    效果描述: '装备后，宠物可以主动揭晓周围2格范围内的陷阱。',
  },
  飞毛腿饰品: {
    名称: '飞毛腿',
    品质: 2,
    颜色索引: 2,
    效果描述: '装备后，宠物移动步数+1。',
  },
  瞬间移动饰品: {
    名称: '瞬间移动',
    品质: 5,
    颜色索引: 4,
    效果描述: '当宠物距离你过远、无法正常寻路或切换楼层时，它会瞬间移动到你的身边。',
  },
  博士之卷饰品: {
    名称: '博士之卷',
    品质: 3,
    颜色索引: 2,
    效果描述: '装备后，宠物击败怪物获得的经验翻倍。',
  },
  恢复之心饰品: {
    名称: '恢复之心',
    品质: 2,
    颜色索引: 0,
    效果描述: '装备后，宠物在休眠状态下的生命恢复速度加快。',
  },
  以牙还牙饰品: {
    名称: '以牙还牙',
    品质: 4,
    颜色索引: 4,
    效果描述: '当宠物被非首领怪物击倒进入休眠时，会对该怪物造成一次强力反击伤害。',
  },
  嗅探之鼻饰品: {
    名称: '嗅探之鼻',
    品质: 3,
    颜色索引: 2,
    效果描述: '装备后，宠物在生命值低下时会主动寻找并“吃掉”你丢弃的物品和金币来恢复生命。',
  },
};

export function createAccessoryType(Accessory, name, getIcon) {
  const preset = presets[name];
  return createPresetType(Accessory, name, () => ({
    名称: preset.名称,
    图标: getIcon(preset.名称),
    品质: preset.品质,
    颜色索引: preset.颜色索引,
    效果描述: preset.效果描述,
  }));
}

export function install($game) {
  const create = (name) =>
    createAccessoryType(getEntityType($game, '饰品'), name, (icon) => getEntityIcon($game, icon));
  // Original statements 478–484: preserve initialization phases and v1 save IDs.
  $game.addInitializer(478, function () {
    $game.initialize('陷阱先锋饰品', create('陷阱先锋饰品'));
  });
  $game.addInitializer(479, function () {
    $game.initialize('飞毛腿饰品', create('飞毛腿饰品'));
  });
  $game.addInitializer(480, function () {
    $game.initialize('瞬间移动饰品', create('瞬间移动饰品'));
  });
  $game.addInitializer(481, function () {
    $game.initialize('博士之卷饰品', create('博士之卷饰品'));
  });
  $game.addInitializer(482, function () {
    $game.initialize('恢复之心饰品', create('恢复之心饰品'));
  });
  $game.addInitializer(483, function () {
    $game.initialize('以牙还牙饰品', create('以牙还牙饰品'));
  });
  $game.addInitializer(484, function () {
    $game.initialize('嗅探之鼻饰品', create('嗅探之鼻饰品'));
  });
}
