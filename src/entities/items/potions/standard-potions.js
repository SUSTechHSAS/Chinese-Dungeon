import { registerLocalPlayerItemUse } from '../../../application/player-item-use.js';
import {
  applyStandardPotionEffectForRuntime,
  applyStandardPotionToEntityForRuntime,
  removeStandardPotionEffectForRuntime,
  useHarmfulStandardPotionForRuntime,
} from '../../../application/standard-potions.js';
import {
  createPotionConfiguration,
  drinkHarmfulPotion,
  grantPotionBuff,
  standardPotionPresets,
} from '../../../features/items/standard-potions.js';
import { getEntityType } from '../../../application/entity-content-context.js';

/**
 * entities/items/potions/standard-potions
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/items/potions/standard-potions';

export { createPotionConfiguration, drinkHarmfulPotion, grantPotionBuff };

const presets = standardPotionPresets;

function registerUse($game, item, method) {
  registerLocalPlayerItemUse($game, item, method, 'actor-first');
}

function invokePotionParent(item, method, actor, args = []) {
  const parent = Object.getPrototypeOf(item.constructor.prototype);
  return Reflect.apply(parent[method], item, actor == null ? args : [...args, actor]);
}

function usePotionParent(actor) {
  return invokePotionParent(this, '使用', actor);
}

function removePotionParent(actor) {
  return invokePotionParent(this, '移除效果', actor);
}

function applyPotionParent(target, strength, duration, actor) {
  return invokePotionParent(this, '对实体生效', actor, [target, strength, duration]);
}

export function install($game) {
  // Original statement 339, HTML line 21184
  $game.addInitializer(339, function () {
    $game.initialize(
      '治疗药水',
      class 治疗药水 extends getEntityType($game, '药水类') {
        constructor(配置) {
          super(createPotionConfiguration(presets.治疗药水, 配置));
          registerUse($game, this, 治疗药水.prototype.使用);
        }

        对实体生效(实体, 强度 = null, 持续时间 = null, actor = null) {
          return applyStandardPotionToEntityForRuntime(
            $game,
            this,
            '治疗',
            ...arguments,
            applyPotionParent.bind(this),
          );
        }

        应用效果(actor = null) {
          return applyStandardPotionEffectForRuntime($game, this, actor, '治疗');
        }
      },
    );
  });

  // Original statement 340, HTML line 21233
  $game.addInitializer(340, function () {
    $game.initialize(
      '能量药水',
      class 能量药水 extends getEntityType($game, '药水类') {
        constructor(配置) {
          super(createPotionConfiguration(presets.能量药水, 配置));
          registerUse($game, this, 能量药水.prototype.使用);
        }

        应用效果(actor = null) {
          return applyStandardPotionEffectForRuntime($game, this, actor, '能量');
        }
      },
    );
  });

  // Original statement 341, HTML line 21257
  $game.addInitializer(341, function () {
    $game.initialize(
      '狂暴药水',
      class 狂暴药水 extends getEntityType($game, '药水类') {
        constructor(配置) {
          super(createPotionConfiguration(presets.狂暴药水, 配置));
          registerUse($game, this, 狂暴药水.prototype.使用);
        }

        应用效果(actor = null) {
          return applyStandardPotionEffectForRuntime($game, this, actor, '狂暴');
        }

        移除效果(actor = null) {
          return removeStandardPotionEffectForRuntime(
            $game,
            this,
            actor,
            '狂暴',
            removePotionParent.bind(this),
          );
        }

        对实体生效(实体, 强度 = null, 持续时间 = null, actor = null) {
          return applyStandardPotionToEntityForRuntime(
            $game,
            this,
            '狂暴',
            ...arguments,
            applyPotionParent.bind(this),
          );
        }
      },
    );
  });

  // Original statement 342, HTML line 21291
  $game.addInitializer(342, function () {
    $game.initialize(
      '神龟药水',
      class 神龟药水 extends getEntityType($game, '药水类') {
        constructor(配置) {
          super(createPotionConfiguration(presets.神龟药水, 配置));
          registerUse($game, this, 神龟药水.prototype.使用);
        }

        应用效果(actor = null) {
          return applyStandardPotionEffectForRuntime($game, this, actor, '神龟');
        }

        移除效果(actor = null) {
          return removeStandardPotionEffectForRuntime(
            $game,
            this,
            actor,
            '神龟',
            removePotionParent.bind(this),
          );
        }
      },
    );
  });

  // Original statement 343, HTML line 21313
  $game.addInitializer(343, function () {
    $game.initialize(
      '隐身药水',
      class 隐身药水 extends getEntityType($game, '药水类') {
        constructor(配置) {
          super(createPotionConfiguration(presets.隐身药水, 配置));
          registerUse($game, this, 隐身药水.prototype.使用);
        }

        对实体生效(实体, 强度 = null, 持续时间 = null, actor = null) {
          return applyStandardPotionToEntityForRuntime(
            $game,
            this,
            '隐身',
            ...arguments,
            applyPotionParent.bind(this),
          );
        }
      },
    );
  });

  // Original statement 344, HTML line 21347
  $game.addInitializer(344, function () {
    $game.initialize(
      '透视药水',
      class 透视药水 extends getEntityType($game, '药水类') {
        constructor(配置) {
          super(createPotionConfiguration(presets.透视药水, 配置));
          registerUse($game, this, 透视药水.prototype.使用);
        }

        应用效果(actor = null) {
          return applyStandardPotionEffectForRuntime($game, this, actor, '透视');
        }

        移除效果(actor = null) {
          return removeStandardPotionEffectForRuntime(
            $game,
            this,
            actor,
            '透视',
            removePotionParent.bind(this),
          );
        }
      },
    );
  });

  // Original statement 347, HTML line 21609
  $game.addInitializer(347, function () {
    $game.initialize(
      '中毒药水',
      class 中毒药水 extends getEntityType($game, '药水类') {
        constructor(配置) {
          super(createPotionConfiguration(presets.中毒药水, 配置));
          registerUse($game, this, 中毒药水.prototype.使用);
        }

        使用(actor = null) {
          return useHarmfulStandardPotionForRuntime(
            $game,
            this,
            actor,
            '你喝下了有毒的药水！',
            usePotionParent.bind(this),
          );
        }

        对实体生效(实体, 强度 = null, 持续时间 = null, actor = null) {
          return applyStandardPotionToEntityForRuntime(
            $game,
            this,
            '中毒',
            ...arguments,
            applyPotionParent.bind(this),
          );
        }
      },
    );
  });

  // Original statement 348, HTML line 21647
  $game.addInitializer(348, function () {
    $game.initialize(
      '失明药水',
      class 失明药水 extends getEntityType($game, '药水类') {
        constructor(配置) {
          super(createPotionConfiguration(presets.失明药水, 配置));
          registerUse($game, this, 失明药水.prototype.使用);
        }

        对实体生效(实体, 强度 = null, 持续时间 = null, actor = null) {
          return applyStandardPotionToEntityForRuntime(
            $game,
            this,
            '失明',
            ...arguments,
            applyPotionParent.bind(this),
          );
        }
      },
    );
  });

  // Original statement 349, HTML line 21675
  $game.addInitializer(349, function () {
    $game.initialize(
      '冰冻药水',
      class 冰冻药水 extends getEntityType($game, '药水类') {
        constructor(配置) {
          super(createPotionConfiguration(presets.冰冻药水, 配置));
          registerUse($game, this, 冰冻药水.prototype.使用);
        }

        使用(actor = null) {
          return useHarmfulStandardPotionForRuntime(
            $game,
            this,
            actor,
            '你喝下了冰冷的药水，身体僵住了！',
            usePotionParent.bind(this),
          );
        }

        对实体生效(实体, 强度 = null, 持续时间 = null, actor = null) {
          return applyStandardPotionToEntityForRuntime(
            $game,
            this,
            '冻结',
            ...arguments,
            applyPotionParent.bind(this),
          );
        }
      },
    );
  });

  // Original statement 350, HTML line 21710
  $game.addInitializer(350, function () {
    $game.initialize(
      '抗火药水',
      class 抗火药水 extends getEntityType($game, '药水类') {
        constructor(配置) {
          super(createPotionConfiguration(presets.抗火药水, 配置));
          registerUse($game, this, 抗火药水.prototype.使用);
        }

        对实体生效(实体, 强度 = null, 持续时间 = null, actor = null) {
          return applyStandardPotionToEntityForRuntime(
            $game,
            this,
            '抗火',
            ...arguments,
            applyPotionParent.bind(this),
          );
        }
      },
    );
  });
}
