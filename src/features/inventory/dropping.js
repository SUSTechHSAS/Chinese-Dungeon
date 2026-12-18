import { runInventoryOperationWithLocalFallback } from '../../application/player-items.js';
/**
 * features/inventory/dropping
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'features/inventory/dropping';

export function install($game) {
  // Original statement 686, HTML line 45948
  $game.defineFunction('处理丢弃物品', function 处理丢弃物品(唯一标识, actor = null) {
    return runInventoryOperationWithLocalFallback($game, actor, 'dropItem', 唯一标识);
  });
}
