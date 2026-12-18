/**
 * entities/items/objects/空罐子
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
import { entityContent } from '../../../application/entity-content-context.js';
export const id = 'entities/items/objects/空罐子';

export function install($game) {
  // Original statement 506, HTML line 35782
  $game.addInitializer(506, function () {
    $game.initialize(
      '空罐子',
      class 空罐子 extends entityContent($game).types.罐子 {
        constructor(配置 = {}) {
          super({
            名称: '空罐子',
            数据: {
              已破碎: false,
              内容物类型: null,
              内容物类名: null,
            },
            ...配置,
          });
        }
        决定罐子内容() {}
      },
    );
  });
}
