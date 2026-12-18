import { drawSavedLevelMinimapWithRuntime } from '../../application/saved-level-minimap.js';
import {
  deleteWorkshopLevelWithRuntime,
  hideWorkshopLevelDetailsWithRuntime,
  showWorkshopLevelDetailsWithRuntime,
  voteWorkshopLevelWithRuntime,
} from '../../application/workshop-details.js';

/**
 * integrations/workshop/details
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'integrations/workshop/details';

export function install($game) {
  // Original statement 905, HTML line 56166
  $game.defineFunction('显示关卡详情', async function 显示关卡详情(关卡数据) {
    return showWorkshopLevelDetailsWithRuntime($game, 关卡数据);
  });

  // Original statement 906, HTML line 56271
  $game.defineFunction('绘制详情小地图', function 绘制详情小地图(关卡数据, 画布ID) {
    return drawSavedLevelMinimapWithRuntime($game, 关卡数据, 画布ID);
  });

  // Original statement 907, HTML line 56397
  $game.defineFunction('隐藏关卡详情', function 隐藏关卡详情() {
    return hideWorkshopLevelDetailsWithRuntime($game);
  });

  // Original statement 908, HTML line 56425
  $game.defineFunction('点赞或点踩', async function 点赞或点踩(关卡ID, 操作类型) {
    return voteWorkshopLevelWithRuntime($game, 关卡ID, 操作类型);
  });

  // Original statement 909, HTML line 56453
  $game.defineFunction('删除关卡', async function 删除关卡(关卡ID) {
    return deleteWorkshopLevelWithRuntime($game, 关卡ID);
  });
}
