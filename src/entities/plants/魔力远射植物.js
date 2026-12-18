/** entities/plants/魔力远射植物: registrations grouped by their actual responsibility. */
import { entityContent } from '../../application/entity-content-context.js';
import { updateMagicRangedPlant } from '../../features/plants/lifecycle.js';
import { getChargedWandPlant } from '../../application/world-actor-charged-plants.js';

export const id = 'entities/plants/魔力远射植物';

export function install($game) {
  // Original statement 466, HTML line 32242
  $game.addInitializer(466, function () {
    $game.initialize(
      '魔力远射植物',
      class 魔力远射植物 extends entityContent($game).types.远射植物 {
        constructor(配置 = {}) {
          super({
            名称: '魔力远射植物',
            能否拾起: false,

            ...配置,
          });
          this.自定义数据.set('倒计时', 25 + (配置.强化 ? 10 : 0));
          this.自定义数据.set('攻击力', 7 + (配置.强化 ? 7 : 0));
        }
        尝试互动() {
          return false;
        }
        更新倒计时() {
          const record = getChargedWandPlant($game, this);
          if (record) return record.update();
          return updateMagicRangedPlant(
            this,
            () => super.更新倒计时(),
            () => this.移除自身(),
          );
        }
        移除自身() {
          const record = getChargedWandPlant($game, this);
          return record ? record.finish() : super.移除自身();
        }
      },
    );
  });
}
