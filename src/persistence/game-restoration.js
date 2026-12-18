import { restoreGameSettings, restoreGameSession } from './game-save-session.js';
import { beginPlayerSave, finishPlayerSave } from './player-save-restoration.js';
import { restoreActivePets, restorePetEquipmentReferences, restorePetStatuses } from './pets.js';
import { restoreSavedFloors, restoreSurvivalBackups, restoreGamePortals } from './game-save-world.js';
import { restoreEditorSave } from './editor-save-restoration.js';

/** Read-only admission shared by callers that prepare seed/recipe state before the decoder. */
export function acceptsGameRestoreVersion(存档数据, gameVersion) {
  return !(存档数据.游戏版本 && 存档数据.游戏版本 > gameVersion);
}

export function beginGameRestore(ports, 存档数据) {
  if (!acceptsGameRestoreVersion(存档数据, ports.data.游戏版本)) {
    Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [
      `存档版本 (${存档数据.游戏版本}) 高于当前游戏版本 (${ports.data.游戏版本})，无法加载！`,
      '错误',
    ]);
    return false;
  }
  ports.console.log('开始恢复游戏状态...');
  if (!存档数据) {
    ports.console.error('无效的存档数据，无法恢复。');
    Reflect.apply(ports.effects.getNotify(ports.actor), undefined, ['存档数据损坏，无法加载！', '错误']);
    return false;
  }
  Reflect.apply(ports.effects.getReset(ports.actor), undefined, []);
  return true;
}
export function restoreGameGraph(ports, 存档数据, 是否是创意关卡) {
  restoreGameSettings(ports, 存档数据);
  restoreGameSession(ports, 存档数据);
  const 全局物品实例映射 = new Map();
  const 全局物品标识映射 = new Map();
  // An empty list, not null: generation during restoration draws the map, and v1535's null made
  // every weather check throw there, aborting the load with "加载存档时发生严重错误".
  ports.world.当前天气效果 = [];
  beginPlayerSave(ports, 存档数据, 是否是创意关卡, 全局物品实例映射, 全局物品标识映射);
  restoreActivePets(ports.actor, 存档数据.当前出战宠物列表, {
    instances: 全局物品实例映射,
    symbols: 全局物品标识映射,
    types: ports.types,
    restoreItem: (record, symbols) =>
      Reflect.apply(ports.effects.getRestoreItem(ports.actor), undefined, [record, symbols]),
  });
  finishPlayerSave(ports, 存档数据, 是否是创意关卡, 全局物品实例映射);
  restoreSavedFloors(ports, 存档数据, 全局物品实例映射, 全局物品标识映射);
  restorePetEquipmentReferences(全局物品实例映射, ports.types, {
    restoreItem: (record) =>
      Reflect.apply(ports.effects.getRestoreItem(ports.actor), undefined, [record, 全局物品标识映射]),
    adopt: (pet, item) => {
      const owned = ports.actor.activePets.includes(pet) || ports.actor.inventory.get(pet.唯一标识) === pet;
      if (!owned) return;
      ports.actor.inventory.set(item.唯一标识, item);
      Reflect.apply(ports.effects.getAdoptItem(ports.actor), undefined, [item]);
    },
  });
  restorePetStatuses(ports.actor, 存档数据.宠物状态, 全局物品实例映射, ports.types);
  restoreSurvivalBackups(ports, 存档数据, 全局物品实例映射);
  ports.world.传送点列表 = 存档数据.传送点列表 || [];
  return 全局物品实例映射;
}
export function finishGameRestore(ports, 存档数据, 是否是创意关卡, 全局物品实例映射) {
  Reflect.apply(ports.effects.getRestoreBars(ports.actor), undefined, [存档数据, 是否是创意关卡]);
  restoreGamePortals(ports, 存档数据, 全局物品实例映射);
  restoreEditorSave(ports, 存档数据);
  ports.console.log('游戏状态恢复完成！');
}
export function reportGameRestoreError(ports, 错误) {
  ports.console.error('恢复游戏状态时发生严重错误:', 错误);
  Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [
    '加载存档时发生严重错误，将开始新游戏。',
    '错误',
  ]);
  Reflect.apply(ports.effects.getMainMenu(ports.actor), undefined, []);
}
