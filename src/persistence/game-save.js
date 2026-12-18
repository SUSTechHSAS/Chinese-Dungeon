import { createGameSaveReferences } from './game-save-references.js';
import {
  serializePlayerSaveResources,
  capturePlayerSavePercentages,
  snapshotPlayerSave,
} from './player-save-snapshot.js';
import { snapshotWorldSave, snapshotSurvivalBackups } from './world-save-snapshot.js';
import { snapshotEditorSave } from './editor-save-snapshot.js';
import { serializePetStatuses } from './pets.js';
export function createGameSave(ports) {
  const references = createGameSaveReferences(ports);
  const resources = serializePlayerSaveResources(ports, references.items);
  const world = snapshotWorldSave(ports, references.items);
  const percentages = capturePlayerSavePercentages(ports);
  const editor = snapshotEditorSave(ports);
  return assembleGameSave(ports, references, resources, world, percentages, editor);
}
export function assembleGameSave(ports, references, resources, world, percentages, 编辑器状态数据) {
  return {
    版本: ports.data.存档版本,
    游戏版本: ports.data.游戏版本,
    保存时间: ports.createDate().toISOString(),
    当前游戏种子: ports.game.当前游戏种子 || ports.now().toString(),
    玩家职业: ports.actor.profession,
    所有传送门: world.portals,
    游戏开始时间: ports.game.游戏开始时间,
    红蓝开关状态: ports.world.红蓝开关状态,
    绿紫开关状态: ports.world.绿紫开关状态,
    自定义全局设置: {
      ...ports.game.自定义全局设置,
      全局天气:
        ports.game.自定义全局设置.全局天气.length > 0
          ? ports.game.自定义全局设置.全局天气
          : ports.world.当前天气效果,
    },
    自定义游戏设置: ports.game.自定义游戏设置,
    ...(ports.game.联机开局配置 == null ? {} : { 联机开局配置: ports.game.联机开局配置 }),
    ...(ports.game.联机自制地图 == null
      ? {}
      : {
          联机自制地图: ports.game.联机自制地图,
          联机自制地图玩家: ports.game.联机自制地图玩家,
        }),
    编辑器状态数据: 编辑器状态数据,
    地图标记: Object.fromEntries(ports.render.地图标记),
    当前层数: ports.world.当前层数,
    玩家: snapshotPlayerSave(ports, resources, percentages),
    当前出战宠物列表: ports.actor.activePets
      .map((pet) => Reflect.apply(ports.effects.getSerializeItem(ports.actor), undefined, [pet]))
      .filter(Boolean),
    宠物状态: serializePetStatuses(ports.actor, references.items),
    教程: {
      阶段: ports.game.教程阶段,
      最高阶段: ports.game.最高教程阶段,
      是否教程层: ports.game.是否为教程层,
    },
    UI: {
      hud模式: ports.ui.hud模式,
      显示模式: ports.ui.显示模式,
      激活卷轴列表: resources.scrolls,
      日志历史: ports.game.游戏状态 !== '地图编辑器' ? ports.ui.日志历史 : [],
      当前装备页: ports.actor.equipmentPage,
    },
    游戏统计: {
      已击杀怪物数: ports.world.已击杀怪物数,
      玩家总移动回合数: ports.actor.totalTurns,
      玩家总受到伤害: ports.actor.totalDamageTaken,
    },
    所有地牢层数据: world.floors,
    传送点列表: ports.world.传送点列表.map((点) => ({ ...点 })),
    上次死亡地点: ports.actor.lastDeath ? { ...ports.actor.lastDeath } : null,
    最后移动方向: ports.actor.lastMoveDirection ?? null,
    永久Buffs: {
      ...ports.actor.permanentBuffs,
      已获得效果: Array.from(ports.actor.permanentBuffs.已获得效果 || []),
    },
    生存挑战激活: ports.game.生存挑战激活,
    序列化生存挑战备份单元格: snapshotSurvivalBackups(ports, references.items, references.monsters),
    配方信息: {
      程序生成配方列表: ports.game.程序生成配方列表,
      已发现的程序生成配方: ports.game.已发现的程序生成配方,
    },
  };
}
