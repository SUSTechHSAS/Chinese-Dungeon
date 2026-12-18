import {
  canCollectSwitchBlock,
  switchBlockBlocksMonster,
  switchBlockIsHidden,
} from '../../application/switch-mechanisms.js';
import { getEntityIcon, getEntityType } from '../../application/entity-content-context.js';

/** Four identities, one state-controlled terrain behavior; no intermediate base type. */
export const id = 'entities/mechanisms/switch-blocks';

export function createSwitchBlockType(Item, { name, color, colorIndex }, { getIcon }, runtime, family) {
  return {
    [name]: class extends Item {
      constructor(配置 = {}) {
        super({
          类型: '开关砖',
          名称: name,
          图标: getIcon(),
          品质: 1,
          颜色索引: colorIndex,
          能否拾起: false,
          是否正常物品: false,
          ...配置,
        });
      }

      get 阻碍怪物() {
        return switchBlockBlocksMonster(runtime, family, color);
      }
      get 是否为隐藏物品() {
        return switchBlockIsHidden(runtime, family, color);
      }
      set 阻碍怪物(值) {}
      set 是否为隐藏物品(值) {}

      当被收集(进入者) {
        return canCollectSwitchBlock();
      }
    },
  }[name];
}

export function install($game) {
  const create = (name, color, colorIndex, family) =>
    createSwitchBlockType(
      getEntityType($game, '物品'),
      { name, color, colorIndex },
      { getIcon: () => getEntityIcon($game, name) },
      $game,
      family,
    );

  // Original statements 373–376, HTML lines 24036–24123.
  $game.addInitializer(373, function () {
    $game.initialize('红砖块', create('红砖块', '红', 4, 'redBlue'));
  });
  $game.addInitializer(374, function () {
    $game.initialize('蓝砖块', create('蓝砖块', '蓝', 1, 'redBlue'));
  });
  $game.addInitializer(375, function () {
    $game.initialize('绿砖块', create('绿砖块', '绿', 0, 'greenPurple'));
  });
  $game.addInitializer(376, function () {
    $game.initialize('紫砖块', create('紫砖块', '紫', 3, 'greenPurple'));
  });
}
