import { getLocalPlayerFieldSetter } from './player-context.js';
import { runtimeDateNow } from './runtime-clock.js';
import { adoptLocalInventoryItem } from './owned-local-items.js';
import { showRestoredResourceBars } from '../ui/player/restored-bars.js';
import { getLocalProfessionApplication } from './professions.js';
import { getLocalActor } from './actor-directory.js';
import { restoreWorldRecipeSession } from './world-recipe-knowledge.js';

const localPorts = new WeakMap();
const setters = {
  getSetProfession: 'profession',
  getSetEquipmentCapacity: 'equipmentCapacity',
  getSetEquipmentPage: 'equipmentPage',
  getSetLastDeath: 'lastDeath',
  getSetSpawnPosition: 'spawnPosition',
  getSetAttributes: 'attributes',
  getSetInventoryCapacity: 'inventoryCapacity',
  getSetTotalTurns: 'totalTurns',
  getSetTotalDamageTaken: 'totalDamageTaken',
  getSetPermanentBuffs: 'permanentBuffs',
};

/** Local reset, item constructors and UI capabilities do not grant remote restore authority. */
export function getLocalGameRestorationPorts(runtime) {
  if (!localPorts.has(runtime)) {
    const ports = {
      actor: getLocalActor(runtime),
      get world() {
        return runtime.state.world;
      },
      get game() {
        return runtime.state.game;
      },
      get render() {
        return runtime.state.render;
      },
      get ui() {
        return runtime.state.ui;
      },
      get editor() {
        return runtime.state.editor;
      },
      get data() {
        return runtime.data;
      },
      get types() {
        return runtime.types;
      },
      get constructors() {
        return runtime.registry.constructors;
      },
      get console() {
        return runtime.platform.console;
      },
      now: () => runtimeDateNow(runtime),
      effects: {
        getNotify: () => runtime.rules.notifications.显示通知,
        getReset: () => runtime.rules.lifecycle.重置所有游戏状态,
        getRestoreRecipeSession: () => (info) => restoreWorldRecipeSession(runtime, info),
        getInitializeRandom: () => runtime.rules.random.初始化随机数生成器,
        getLog: () => runtime.rules.notifications.添加日志,
        getRestoreItem: () => runtime.rules.persistence.恢复物品,
        getRestoreFloor: () => runtime.rules.persistence.恢复楼层,
        getGenerateDungeon: () => runtime.rules.generation.生成地牢,
        getUpdateFov: () => runtime.rules.turns.更新洞穴视野,
        getCatalog: () => runtime.rules.catalog.获取所有可用的定义,
        getMainMenu: () => runtime.rules.menu.显示主菜单,
        getApplyProfession: (actor) => getLocalProfessionApplication(runtime, actor),
        getAdoptItem: (actor) => (item) => adoptLocalInventoryItem(runtime, actor, item),
        getApplyPermanentBuffs: () => runtime.rules.playerBuffs.应用永久Buffs,
        getUseItem: (_actor, item) => item.使用,
        getRestoreBars: () => (saved, creative) =>
          showRestoredResourceBars(
            {
              get document() {
                return runtime.platform.document;
              },
            },
            saved,
            creative,
          ),
      },
    };
    for (const [selector, field] of Object.entries(setters)) {
      ports.effects[selector] = () => getLocalPlayerFieldSetter(runtime, field);
    }
    localPorts.set(runtime, ports);
  }
  return localPorts.get(runtime);
}
