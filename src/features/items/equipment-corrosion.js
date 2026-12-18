import { getActiveEquipment } from '../player/equipment-query.js';
import { assertItemOwner } from './ownership.js';

import { roundDurability } from './durability.js';

function visitCorrodibleEquipment(actor, visit) {
  getActiveEquipment(actor)
    .filter((item) => item != null)
    .forEach((item) => {
      assertItemOwner(actor, item);
      if (item.自定义数据?.has('耐久') && !item.自定义数据.get('不可破坏')) visit(item);
    });
}

/** Drinking acid uses potion strength; monster sources use a different material-sensitive policy. */
export function corrodePotionEquipment(actor, potion, { effects }) {
  assertItemOwner(actor, potion);
  const amount = potion.强度;
  let changed = false;
  visitCorrodibleEquipment(actor, (item) => {
    const before = item.自定义数据.get('耐久');
    const after = Math.max(0, roundDurability(before - amount * 5));
    item.自定义数据.set('耐久', after);
    if (after < before) changed = true;
    if (before > 0 && after <= 0) {
      effects
        .getLog(actor)
        .call(void 0, `${Reflect.apply(effects.getItemName(actor, item), item, [])} 被腐蚀损坏了！`, '错误');
      effects.getDestroy(actor).call(void 0, item.唯一标识, true);
    }
  });
  if (changed) effects.getRefreshEquipment(actor).call(void 0);
}

export function corrodeMonsterEquipment(actor, source, { data, effects }) {
  const amount = 1 + Math.floor(source.腐蚀强度 / 2);
  let changed = false;
  visitCorrodibleEquipment(actor, (item) => {
    const extra = item.材质 === data.materials.铁质 ? amount : 0;
    const total = amount + extra;
    const before = item.自定义数据.get('耐久');
    item.自定义数据.set('耐久', Math.max(0, roundDurability(before - total)));
    if (before > 0 && item.自定义数据.get('耐久') === 0) {
      effects.getLog(actor).call(void 0, `${item.名称} 被腐蚀损坏了！`, '错误');
      effects.getDestroy(actor).call(void 0, item.唯一标识, true);
      changed = true;
    } else if (item.自定义数据.get('耐久') < before) {
      effects.getLog(actor).call(void 0, `${item.名称} 被腐蚀了！损失 ${total} 点耐久。`, '错误');
      changed = true;
    }
  });
  if (changed) effects.getRefreshEquipment(actor).call(void 0);
}
