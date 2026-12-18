import {
  connectCavesForRuntime,
  createCaveStairForRuntime,
  findCaveRegionsForRuntime,
  generateCaveBarricadesForRuntime,
  generateCaveDungeonForRuntime,
  generateCaveRecipeScrollsForRuntime,
  generateCaveScoreMapForRuntime,
  initializeCaveMapForRuntime,
  iterateCaveCellularAutomatonForRuntime,
  placeCaveEntrancesForRuntime,
  placeCaveScoredContentForRuntime,
  processCaveConnectivityForRuntime,
} from '../../application/cave-generation.js';

/**
 * world/generation/caves
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'world/generation/caves';

export function install($game) {
  // Original statement 1045, HTML line 67239
  $game.defineFunction('生成洞穴地牢', async function 生成洞穴地牢() {
    return generateCaveDungeonForRuntime($game);
  });

  // Original statement 1046, HTML line 67332
  $game.defineFunction('生成路障', function 生成路障() {
    return generateCaveBarricadesForRuntime($game);
  });

  // Original statement 1047, HTML line 67416
  $game.defineFunction('生成并放置洞穴配方卷轴', function 生成并放置洞穴配方卷轴(洞穴区域, 层数) {
    return generateCaveRecipeScrollsForRuntime($game, 洞穴区域, 层数);
  });

  // Original statement 1048, HTML line 67454
  $game.defineFunction('初始化洞穴地图', function 初始化洞穴地图(wallChance) {
    return initializeCaveMapForRuntime($game, wallChance);
  });

  // Original statement 1049, HTML line 67467
  $game.defineFunction('执行元细胞自动机迭代', function 执行元细胞自动机迭代() {
    return iterateCaveCellularAutomatonForRuntime($game);
  });

  // Original statement 1050, HTML line 67493
  $game.defineFunction('处理洞穴连通性', function 处理洞穴连通性() {
    return processCaveConnectivityForRuntime($game);
  });

  // Original statement 1051, HTML line 67522
  $game.defineFunction('寻找所有连通区域', function 寻找所有连通区域(目标类型) {
    return findCaveRegionsForRuntime($game, 目标类型);
  });

  // Original statement 1052, HTML line 67557
  $game.defineFunction('连接两个洞穴', function 连接两个洞穴(洞穴A, 洞穴B) {
    return connectCavesForRuntime($game, 洞穴A, 洞穴B);
  });

  // Original statement 1053, HTML line 67590
  $game.defineFunction('生成评分图', function 生成评分图(criteria, options = {}) {
    return generateCaveScoreMapForRuntime($game, criteria, options);
  });

  // Original statement 1054, HTML line 67655
  $game.defineFunction('放置地牢出入口', function 放置地牢出入口(评分图, 可用区域) {
    return placeCaveEntrancesForRuntime($game, 评分图, 可用区域);
  });

  // Original statement 1055, HTML line 67707
  $game.defineFunction('创建楼梯实例', function 创建楼梯实例(类型) {
    return createCaveStairForRuntime($game, 类型);
  });

  // Original statement 1056, HTML line 67725
  $game.defineFunction('使用评分图放置物品', function 使用评分图放置物品(评分图, 可用区域, 类型) {
    return placeCaveScoredContentForRuntime($game, 评分图, 可用区域, 类型);
  });
}
