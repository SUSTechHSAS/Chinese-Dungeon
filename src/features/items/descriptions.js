/**
 * features/items/descriptions
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { formatEnchantmentDescription } from '../../ui/items/enchantment-description.js';

export const id = 'features/items/descriptions';

export function install($game) {
  // Original statement 814, HTML line 52683
  $game.defineFunction('获取附魔描述', function 获取附魔描述(enchantments) {
    return formatEnchantmentDescription(enchantments);
  });
}
