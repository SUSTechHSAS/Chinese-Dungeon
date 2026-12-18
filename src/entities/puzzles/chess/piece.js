import { entityContent } from '../../../application/entity-content-context.js';
import { useChessPieceForRuntime } from '../../../application/item-chess-piece.js';
import { registerLocalPlayerItemUse } from '../../../application/player-item-use.js';
import { useChessPieceWithoutPlayer } from '../../../features/items/chess-piece.js';

/**
 * entities/puzzles/chess/piece
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'entities/puzzles/chess/piece';

export function install($game) {
  // Original statement 333, HTML line 20833
  $game.addInitializer(333, function () {
    $game.initialize(
      '棋子',
      class 棋子 extends entityContent($game).types.物品 {
        constructor(配置) {
          super({
            类型: '棋子',
            名称: 配置.名称 || '棋子',
            图标: 配置.图标,
            品质: 1,
            颜色索引: 4,
            最大堆叠数量: 8,
            效果描述: '使用可以在玩家位置落子，按互动键可以提子',
            材质: entityContent($game).data.材质.普通,
            ...配置,
          });
          this.能否拾起 = true;
          // The bag and equipment-bar entries must hand the piece its actor. This registration was
          // lost in migration (the import stayed), so every player placement threw.
          registerLocalPlayerItemUse($game, this, 棋子.prototype.使用, 'actor-first');
        }

        可攻击位置(x, y, 棋盘) {
          return [];
        }
        使用(actorOrPlayerUse = null, x0 = 0, y0 = 0) {
          if (typeof actorOrPlayerUse === 'boolean')
            return useChessPieceWithoutPlayer(this, actorOrPlayerUse, x0, y0);
          return useChessPieceForRuntime($game, this, actorOrPlayerUse);
        }
      },
    );
  });
}
