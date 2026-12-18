import { mergeEnchantments } from '../enchantments/merge.js';
import { hashString, seededRandom } from '../game/deterministic-random.js';
import {
  formatLocalBuffDescription,
  generateLocalFusionBuffs,
  isLocalFusionEquipment,
  isLocalFusionMaterial,
  mergeLocalBuffLists,
} from '../../application/buffs.js';

/**
 * features/crafting/buffs
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'features/crafting/buffs';

export function install($game) {
  // Original statement 707, HTML line 47570
  $game.defineFunction('合并Buff列表', function 合并Buff列表(list1, list2) {
    return mergeLocalBuffLists($game, list1, list2);
  });

  // Original statement 708, HTML line 47638
  $game.defineFunction('合并附魔列表', function 合并附魔列表(list1, list2) {
    return mergeEnchantments(list1, list2);
  });

  // Original statement 709, HTML line 47656
  $game.defineFunction('哈希字符串', function 哈希字符串(str) {
    return hashString(str);
  });

  // Original statement 710, HTML line 47667
  $game.defineFunction('种子伪随机数', function 种子伪随机数(seed) {
    return seededRandom(seed);
  });

  // Original statement 711, HTML line 47674
  $game.defineFunction('是否为有效融合武器', function 是否为有效融合武器(物品) {
    return isLocalFusionEquipment($game, 物品);
  });

  // Original statement 712, HTML line 47678
  $game.defineFunction('是否为有效融合材料', function 是否为有效融合材料(物品) {
    return isLocalFusionMaterial($game, 物品);
  });

  // Original statement 713, HTML line 47688
  $game.defineFunction('计算融合Buff', function 计算融合Buff(武器, 材料列表, 金币数量) {
    return generateLocalFusionBuffs($game, 武器, 材料列表, 金币数量);
  });

  // Original statement 714, HTML line 48374
  $game.defineFunction('格式化Buff提示', function 格式化Buff提示(buff) {
    return formatLocalBuffDescription($game, buff);
  });
}
