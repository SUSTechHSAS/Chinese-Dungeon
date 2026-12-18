import { createCustomGameSettings } from '../state/defaults.js';
import { createGlobalSettings } from '../state/global-settings.js';
import { normalizeGameSetup } from '../features/network/game-setup.js';

export function restoreGameSettings(ports, 存档数据) {
  ports.world.当前层数 = 存档数据.当前层数 ?? 0;
  ports.render.地图标记 = new Map(
    Object.entries(存档数据.地图标记 || {}).map(([k, v]) => [parseInt(k, 10), v]),
  );
  ports.game.游戏开始时间 = 存档数据.游戏开始时间 || ports.now();
  ports.game.当前游戏种子 = 存档数据.当前游戏种子 || ports.now().toString();
  Reflect.apply(ports.effects.getInitializeRandom(ports.actor), undefined, [ports.game.当前游戏种子]);
  ports.game.自定义全局设置 = 存档数据.自定义全局设置 || createGlobalSettings('restore');
  if (存档数据.作者设置_相机视野) {
    ports.render.相机显示边长 = 存档数据.作者设置_相机视野;
    ports.game.游戏设置.相机视野大小 = 存档数据.作者设置_相机视野;
    ports.game.自定义全局设置.作者设置_相机视野 = 存档数据.作者设置_相机视野;
  }
  if (存档数据.作者设置_受伤击退 !== undefined) {
    ports.game.游戏设置.受伤时击退 = 存档数据.作者设置_受伤击退;
    ports.game.自定义全局设置.作者设置_受伤击退 = 存档数据.作者设置_受伤击退;
  }
  if (存档数据.强制动画模式 !== undefined) {
    ports.render.切换动画 = 存档数据.强制动画模式;
    ports.game.自定义全局设置.强制动画模式 = 存档数据.强制动画模式;
  }
}
export function restoreGameSession(ports, 存档数据) {
  ports.game.教程阶段 = 存档数据.教程?.阶段 ?? 0;
  Reflect.apply(ports.effects.getSetProfession(ports.actor), undefined, [存档数据.玩家职业 || null]);
  ports.game.最高教程阶段 = 存档数据.教程?.最高阶段 ?? 0;
  ports.game.是否为教程层 = 存档数据.教程?.是否教程层 ?? false;
  ports.ui.hud模式 = 存档数据.UI?.hud模式 ?? '默认';
  ports.ui.显示模式 = 存档数据.UI?.显示模式 ?? '装备';
  ports.ui.日志历史 = 存档数据.UI?.日志历史 || [];
  Reflect.apply(ports.effects.getSetEquipmentCapacity(ports.actor), undefined, [
    存档数据.玩家?.最大装备槽数量 ?? 8,
  ]);
  ports.world.红蓝开关状态 = 存档数据?.红蓝开关状态 ?? '红';
  ports.world.绿紫开关状态 = 存档数据?.绿紫开关状态 ?? '绿';
  Reflect.apply(ports.effects.getSetEquipmentPage(ports.actor), undefined, [存档数据.UI?.当前装备页 ?? 0]);
  Reflect.apply(ports.effects.getSetLastDeath(ports.actor), undefined, [存档数据.上次死亡地点 || null]);
  ports.game.自定义游戏设置 = 存档数据.自定义游戏设置 || createCustomGameSettings();
  ports.game.联机开局配置 = normalizeGameSetup(存档数据.联机开局配置);
  if (ports.effects.getRestoreRecipeSession) {
    Reflect.apply(ports.effects.getRestoreRecipeSession(ports.actor), undefined, [存档数据.配方信息 ?? {}]);
  } else {
    // Compatibility-only DI ports retain the old leaf; real runtimes supply a pinned catalog.
    ports.game.程序生成配方列表 = 存档数据.配方信息?.程序生成配方列表 || [];
    ports.game.已发现的程序生成配方 = 存档数据.配方信息?.已发现的程序生成配方 || [];
    ports.game.已发现的程序生成配方.forEach((discoveredRecipe) => {
      if (!ports.data.融合配方列表.some((r) => r.说明 === discoveredRecipe.说明))
        ports.data.融合配方列表.push(discoveredRecipe);
    });
  }
  // Replaying through the log rule pushes every entry again; v1535 replayed into the restored
  // list itself, so each load doubled the history (and its save size) without bound.
  const savedLogs = ports.ui.日志历史;
  ports.ui.日志历史 = [];
  savedLogs.forEach((log) =>
    Reflect.apply(ports.effects.getLog(ports.actor), undefined, [log.内容, log.类型]),
  );
}
