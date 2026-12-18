import { resolveEnchantmentContext } from '../../../application/enchantment-workflow.js';
import { useEnchantmentScrollForRuntime } from '../../../application/enchantment-workflow.js';
import { callEntityRandom, getEntityType } from '../../../application/entity-content-context.js';
import {
  useEnchantmentScroll,
  showEnchantmentInterface,
  executeEnchantment,
  applyWorkflowEnchantment,
} from '../../../features/enchantments/workflow.js';
import {
  addEnchantmentConfirmButton,
  createEquipmentEnchantmentDialog,
  addEnchantmentEquipment,
} from '../../../ui/enchantments/equipment-dialog.js';
import { animateEnchantment } from '../../../ui/enchantments/particles.js';
/**
 * entities/items/scrolls/附魔卷轴
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import {
  createEnchantmentPools,
  enchantmentCatalog,
  enchantmentDescription,
  installEnchantmentMethods,
} from '../../../features/enchantments/catalog.js';

export const id = 'entities/items/scrolls/附魔卷轴';

export function install($game, catalog = enchantmentCatalog) {
  // Original statement 402, HTML line 27067
  $game.addInitializer(402, function () {
    class 附魔卷轴 extends getEntityType($game, '卷轴类') {
      constructor(配置) {
        super({
          名称: '附魔卷轴',
          品质: 配置.品质 || 1,
          效果描述: '为装备附加附魔',
          能量消耗: 30,
          已解锁: 配置.已解锁 || false,
          强化: 配置.强化 || false,
        });
        this.可用次数 = 配置.可用次数 || 1;
        const pools = createEnchantmentPools(this);
        this.附魔池 = pools.effects;
        this.效果名 = pools.names;
        const 效果索引 = Math.floor(callEntityRandom($game) * this.附魔池.length);
        this.附魔效果 = this.附魔池[效果索引];
        this.当前附魔效果名 = this.效果名[效果索引];
        if (!配置.品质) {
          this.品质 = Math.floor(callEntityRandom($game) * 6) || 1;
          this.颜色索引 = this.品质 - 1;
        }
        this.效果描述 = enchantmentDescription(this.当前附魔效果名);
      }

      使用() {
        return useEnchantmentScrollForRuntime(this, $game, 'enchant', () =>
          useEnchantmentScroll(resolveEnchantmentContext(this, $game)),
        );
      }

      显示附魔界面() {
        return showEnchantmentInterface(resolveEnchantmentContext(this, $game));
      }

      添加确认按钮(弹窗) {
        return addEnchantmentConfirmButton(resolveEnchantmentContext(this, $game), 弹窗);
      }

      创建附魔弹窗() {
        return createEquipmentEnchantmentDialog(resolveEnchantmentContext(this, $game));
      }

      添加装备到弹窗(弹窗) {
        return addEnchantmentEquipment(resolveEnchantmentContext(this, $game), 弹窗);
      }

      执行附魔(装备, 弹窗, 元素) {
        return executeEnchantment(resolveEnchantmentContext(this, $game), 装备, 弹窗, 元素);
      }

      添加附魔(装备, 附魔种类, 允许装备列表) {
        return applyWorkflowEnchantment(resolveEnchantmentContext(this, $game), 装备, 附魔种类, 允许装备列表);
      }
      播放附魔特效(装备, 弹窗, 装备元素) {
        return animateEnchantment(resolveEnchantmentContext(this, $game), 装备, 弹窗, 装备元素);
      }
    }
    installEnchantmentMethods(附魔卷轴, catalog);
    $game.initialize('附魔卷轴', 附魔卷轴);
  });
}
