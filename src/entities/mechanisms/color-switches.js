import {
  getColorSwitchIndex,
  interactWithLocalColorSwitch,
  registerLocalColorSwitchInteractionTarget,
  useColorSwitch,
} from '../../application/switch-mechanisms.js';
import { getEntityIcon, getEntityType } from '../../application/entity-content-context.js';

/** Entity construction and Chinese class identity stay here; switch rules are delegated. */
export const id = 'entities/mechanisms/color-switches';

export function createColorSwitchType(Item, { name, colors, colorIndices, defaults = {} }, runtime, family) {
  let Type;
  Type = {
    [name]: class extends Item {
      constructor(配置 = {}) {
        super({
          类型: '地形',
          名称: name,
          图标: getEntityIcon(runtime, name),
          品质: 3,
          ...defaults,
          能否拾起: false,
          是否正常物品: false,
          阻碍怪物: false,
          效果描述: `激活后，切换所有${colors[0]}色和${colors[1]}色方块的状态。`,
          ...配置,
          数据: {
            耐久: 配置.数据?.耐久 === undefined ? -1 : 配置.数据.耐久,
            隐藏: 配置.数据?.隐藏 === undefined ? false : 配置.数据.隐藏,
            广播距离: 配置.数据?.广播距离 === undefined ? 5 : 配置.数据.广播距离,
            ...配置.数据,
          },
        });
        registerLocalColorSwitchInteractionTarget(runtime, this);
      }

      get 颜色索引() {
        return getColorSwitchIndex(runtime, family, colors, colorIndices);
      }
      set 颜色索引(值) {}

      尝试互动(actor) {
        return interactWithLocalColorSwitch(runtime, this, actor);
      }

      使用() {
        return useColorSwitch(runtime, this, colors, family, Type);
      }

      get 是否为隐藏物品() {
        return this.自定义数据.get('隐藏');
      }
      set 是否为隐藏物品(值) {
        this.自定义数据.set('隐藏', 值);
      }
    },
  }[name];
  return Type;
}

export function install($game) {
  // Original statement 371, HTML line 23835.
  $game.addInitializer(371, function () {
    $game.initialize(
      '红蓝开关',
      createColorSwitchType(
        getEntityType($game, '物品'),
        {
          name: '红蓝开关',
          colors: ['红', '蓝'],
          colorIndices: [4, 1],
          defaults: { 颜色索引: 4 },
        },
        $game,
        'redBlue',
      ),
    );
  });

  // Original statement 372, HTML line 23943.
  $game.addInitializer(372, function () {
    const Type = createColorSwitchType(
      getEntityType($game, '物品'),
      {
        name: '绿紫开关',
        colors: ['绿', '紫'],
        colorIndices: [0, 5],
      },
      $game,
      'greenPurple',
    );
    $game.initialize('绿紫开关', Type);
  });
}
