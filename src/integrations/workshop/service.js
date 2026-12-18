import {
  getWorkshopLevelList,
  handleWorkshopUpload,
  playWorkshopLevelWithRuntime,
  refreshWorkshopLevelListWithRuntime,
  searchWorkshopLevels,
  uploadWorkshopLevel,
} from '../../application/workshop-service.js';

/**
 * integrations/workshop/service
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'integrations/workshop/service';

export function install($game) {
  // Original statement 899, HTML line 55925
  $game.defineFunction('上传关卡处理函数', async function 上传关卡处理函数() {
    return handleWorkshopUpload($game);
  });

  // Original statement 900, HTML line 56000
  $game.defineFunction(
    'uploadLevel',
    async function uploadLevel(file, { title, author, tags, version, password }) {
      return uploadWorkshopLevel($game, file, { title, author, tags, version, password });
    },
  );

  // Original statement 901, HTML line 56024
  $game.defineFunction('searchLevels', async function searchLevels({ keyword }) {
    return searchWorkshopLevels($game, { keyword });
  });

  // Original statement 902, HTML line 56042
  $game.defineFunction('getLevelList', async function getLevelList() {
    return getWorkshopLevelList($game);
  });

  // Original statement 903, HTML line 56048
  $game.defineFunction('刷新关卡列表', async function 刷新关卡列表() {
    return refreshWorkshopLevelListWithRuntime($game);
  });

  // Original statement 904, HTML line 56128
  $game.defineFunction('游玩创意关卡', async function 游玩创意关卡(url, level_id) {
    return playWorkshopLevelWithRuntime($game, url, level_id);
  });
}
