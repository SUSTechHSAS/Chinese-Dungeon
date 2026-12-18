/** entities/plants/远射植物: registrations grouped by their actual responsibility. */
import { entityContent } from '../../application/entity-content-context.js';
import {
  getLocalPlantInteractionPorts,
  getPlantWorldPorts,
  markLocalPlantInteractionTarget,
} from '../../application/plants.js';
import { reclaimPlantSeed, removeDeployedPlant, updateRangedPlant } from '../../features/plants/lifecycle.js';

export const id = 'entities/plants/远射植物';

export function install($game) {
  // Original statement 392, HTML line 26123
  $game.addInitializer(392, function () {
    $game.initialize(
      '远射植物',
      class 远射植物 extends entityContent($game).types.物品 {
        constructor(配置 = {}) {
          super({
            类型: '植物',
            名称: '远射植物',
            图标: entityContent($game).state.render.图标映射.远射植物,
            能否拾起: false,
            是否正常物品: false,
            阻碍怪物: false,
            效果描述: '远程攻击敌人。',
            ...配置,
            数据: {
              倒计时: -1,
              爆炸时间: -1,
              攻击力: 4 + (配置.强化 ? 2 : 0),
              攻击范围: 6,
              冷却: 3,
              冷却剩余: 0,
              耐久: 配置.耐久 || 25 + (配置.强化 ? 15 : 0),
              原耐久: 配置.耐久 || 25 + (配置.强化 ? 15 : 0),
              ...配置.数据,
            },
          });
          markLocalPlantInteractionTarget(this, 远射植物.prototype);
        }

        尝试互动(actor) {
          const ports = getLocalPlantInteractionPorts($game, actor);
          return reclaimPlantSeed(
            actor,
            this,
            '远射种子',
            { success: '成功回收了远射种子！', failure: '背包已满，无法回收种子！' },
            ports,
            () => this.移除自身(),
          );
        }

        移除自身() {
          return removeDeployedPlant(this, getPlantWorldPorts($game));
        }

        更新倒计时() {
          return updateRangedPlant(this, getPlantWorldPorts($game), () => this.移除自身());
        }
      },
    );
  });
}
