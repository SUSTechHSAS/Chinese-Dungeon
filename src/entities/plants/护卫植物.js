/** entities/plants/护卫植物: registrations grouped by their actual responsibility. */
import { entityContent } from '../../application/entity-content-context.js';
import {
  getLocalPlantInteractionPorts,
  getPlantWorldPorts,
  markLocalPlantInteractionTarget,
} from '../../application/plants.js';
import { reclaimPlantSeed, removeDeployedPlant, updateGuardPlant } from '../../features/plants/lifecycle.js';

export const id = 'entities/plants/护卫植物';

export function install($game) {
  // Original statement 390, HTML line 25964
  $game.addInitializer(390, function () {
    $game.initialize(
      '护卫植物',
      class 护卫植物 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '植物',
            名称: '护卫植物',
            图标: entityContent($game).state.render.图标映射.护卫植物,
            能否拾起: false,
            是否正常物品: false,
            阻碍怪物: false,
            效果描述: '攻击周围的敌人。',
            ...配置,
            数据: {
              倒计时: -1,
              爆炸时间: -1,
              攻击力: 5 + (配置.强化 ? 3 : 0),
              耐久: 配置.耐久 || 30 + (配置.强化 ? 20 : 0),
              原耐久: 配置.耐久 || 30 + (配置.强化 ? 20 : 0),
              冷却: 2,
              冷却剩余: 0,
              ...配置.数据,
            },
          });
          markLocalPlantInteractionTarget(this, 护卫植物.prototype);
        }

        尝试互动(actor) {
          const ports = getLocalPlantInteractionPorts($game, actor);
          return reclaimPlantSeed(
            actor,
            this,
            '护卫种子',
            { success: '成功回收了护卫种子！', failure: '背包已满，无法回收种子！' },
            ports,
            () => this.移除自身(),
          );
        }

        移除自身() {
          return removeDeployedPlant(this, getPlantWorldPorts($game));
        }

        更新倒计时() {
          return updateGuardPlant(this, getPlantWorldPorts($game), () => this.移除自身());
        }
      },
    );
  });
}
