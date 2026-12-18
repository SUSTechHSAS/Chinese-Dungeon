/** Planting/reclaiming seeds share a workflow, not the unrelated thorn/energy-seed effects. */
import {
  getPlantingSeedTooltipForRuntime,
  usePlantingSeedForRuntime,
} from '../../../application/item-planting-seeds.js';
import { registerLocalPlayerItemUse } from '../../../application/player-item-use.js';
import { getEntityIcon, getEntityType } from '../../../application/entity-content-context.js';

export const id = 'entities/items/objects/planting-seeds';

export function createPlantingSeedType(Item, { name, plant, quality, color, description, overrides }, ports) {
  return {
    [name]: class extends Item {
      constructor(配置 = {}) {
        super({
          类型: '种子',
          名称: name,
          图标: ports.getIcon(),
          品质: quality,
          颜色索引: color,
          堆叠数量: 配置.数量 || 1,
          最大堆叠数量: 16,
          效果描述: description,
          数据: 配置.耐久 === undefined ? {} : { 耐久: 配置.耐久 },
          // v1535's ranged seed does not forward arbitrary configuration.
          ...(overrides ? 配置 : undefined),
        });
        ports.registerUse?.(this, this.constructor.prototype.使用);
      }

      使用(actor = null) {
        return ports.use(actor, this, plant);
      }

      获取提示() {
        return ports.tooltip(this, plant, () => super.获取提示());
      }
    },
  }[name];
}

export function install($game) {
  const ports = {
    getIcon: () => getEntityIcon($game, '种子'),
    use: (actor, item, plant) => usePlantingSeedForRuntime($game, item, actor, plant),
    tooltip: (item, plant, baseTooltip) => getPlantingSeedTooltipForRuntime($game, item, plant, baseTooltip),
    registerUse: (item, method) => registerLocalPlayerItemUse($game, item, method, 'actor-first'),
  };
  // Original statement 389, HTML line 25912.
  $game.addInitializer(389, function () {
    $game.initialize(
      '护卫种子',
      createPlantingSeedType(
        getEntityType($game, '物品'),
        {
          name: '护卫种子',
          plant: '护卫植物',
          quality: 2,
          color: 1,
          overrides: true,
          description: '种下一株永久存在的护卫植物，它会自动攻击周围的敌人，可以用互动键收回。',
        },
        ports,
      ),
    );
  });
  // Original statement 391, HTML line 26071.
  $game.addInitializer(391, function () {
    $game.initialize(
      '远射种子',
      createPlantingSeedType(
        getEntityType($game, '物品'),
        {
          name: '远射种子',
          plant: '远射植物',
          quality: 3,
          color: 2,
          overrides: false,
          description: '种下一株永久存在的远射植物，它会远程攻击并击退敌人，可以用互动键收回。',
        },
        ports,
      ),
    );
  });
}
