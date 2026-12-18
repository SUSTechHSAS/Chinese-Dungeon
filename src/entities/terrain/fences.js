import {
  markLocalFenceInteractionTarget,
  removeFenceForRuntime,
  tryInteractFenceForRuntime,
} from '../../application/fences.js';
import { getEntityIcon, getEntityType } from '../../application/entity-content-context.js';

/** Destructible terrain: one interaction mechanism, three material presets. */
export const id = 'entities/terrain/fences';

const materials = {
  木栅栏: {
    颜色索引: 2,
    效果描述: '脆弱的木制障碍，可以被烧毁或耗时拆除。',
    所需回合: 1,
    可燃烧: true,
  },
  石栅栏: {
    颜色索引: 5,
    效果描述: '坚固的石制障碍，需要较长时间拆除。',
    所需回合: 3,
    可燃烧: false,
  },
  铁栅栏: {
    颜色索引: 4,
    效果描述: '沉重的铁制障碍，极难拆除。',
    所需回合: 5,
    可燃烧: false,
  },
};

/** Pure preset assembly; icons remain a constructor-time input, not cached state. */
export function createFenceConfiguration(name, icon, configuration = {}) {
  const material = materials[name];
  return {
    名称: name,
    图标: icon,
    颜色索引: material.颜色索引,
    效果描述: material.效果描述,
    ...configuration,
    数据: {
      所需回合: material.所需回合,
      可燃烧: material.可燃烧,
      ...configuration.数据,
    },
  };
}

export function install($game) {
  const configure = (name, configuration) =>
    createFenceConfiguration(name, getEntityIcon($game, name), configuration);

  // Original statement 509, HTML line 35892
  $game.addInitializer(509, function () {
    $game.initialize(
      '栅栏',
      class 栅栏 extends getEntityType($game, '物品') {
        constructor(配置 = {}) {
          super({
            类型: '地形',
            能否拾起: false,
            是否正常物品: false,
            阻碍怪物: true,
            品质: 1,
            ...配置,
            数据: {
              所需回合: 1,
              当前回合: 0,
              可燃烧: false,
              ...配置.数据,
            },
          });
          this.自定义数据.set('所需回合', Math.max(0, this.自定义数据.get('所需回合') - 1));
          markLocalFenceInteractionTarget($game, this);
        }

        尝试互动(actor = null) {
          return tryInteractFenceForRuntime($game, this, actor);
        }

        当被收集() {
          return false;
        }

        移除自身() {
          return removeFenceForRuntime($game, this);
        }
      },
    );
  });

  // Original statement 510, HTML line 35959
  $game.addInitializer(510, function () {
    $game.initialize(
      '木栅栏',
      class 木栅栏 extends getEntityType($game, '栅栏') {
        constructor(配置 = {}) {
          super(configure('木栅栏', 配置));
        }
      },
    );
  });

  // Original statement 511, HTML line 35976
  $game.addInitializer(511, function () {
    $game.initialize(
      '石栅栏',
      class 石栅栏 extends getEntityType($game, '栅栏') {
        constructor(配置 = {}) {
          super(configure('石栅栏', 配置));
        }
      },
    );
  });

  // Original statement 512, HTML line 35993
  $game.addInitializer(512, function () {
    $game.initialize(
      '铁栅栏',
      class 铁栅栏 extends getEntityType($game, '栅栏') {
        constructor(配置 = {}) {
          super(configure('铁栅栏', 配置));
        }
      },
    );
  });
}
