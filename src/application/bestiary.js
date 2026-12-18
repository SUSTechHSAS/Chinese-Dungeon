import { registerLocalBestiaryApplicationAdapter } from '../features/bestiary/controller.js';
import {
  bindBestiarySelectionButton,
  closeBestiaryPartitionSelection,
  openBestiaryPartitionSelection,
} from '../ui/bestiary/selection.js';
import { hideBestiaryMinimapOnSmallScreen } from '../ui/bestiary/minimap-visibility.js';
import { getLocalActor } from './actor-directory.js';

const localPorts = new WeakMap();
const installedRuntimes = new WeakSet();

/**
 * Bestiary capabilities stay behind lazy getters so generation reads the live rule table,
 * and the local adapter never substitutes an actor the caller did not supply.
 */
function bestiaryEffects(runtime) {
  return {
    getUpdateViewport: () => runtime.rules.camera.更新视口,
    getPlaceItem: () => runtime.rules.placement.放置物品到单元格,
    getPlaceMonster: () => runtime.rules.placement.放置怪物到单元格,
    getPlaceRoom: () => runtime.rules.rooms.放置房间,
    getGenerateWalls: () => runtime.rules.rooms.生成墙壁,
    getUpdateRoomWalls: () => runtime.rules.rooms.更新房间墙壁,
    getGenerateDungeon: () => runtime.rules.bestiary.生成图鉴地牢,
    getEnterDungeon: () => runtime.rules.bestiary.进入图鉴地牢,
    getCloseSelection: () => runtime.rules.bestiary.关闭图鉴分区选择,
    getCollectDefinitions: () => runtime.rules.menu.收集所有定义,
    getShowMainMenu: () => runtime.rules.menu.显示主菜单,
    getHideMainMenu: () => runtime.rules.menu.隐藏主菜单,
    getInitializeCanvas: () => runtime.rules.canvas.初始化canvas,
    getInitializeEquipment: () => runtime.rules.equipment.初始化装备系统,
    getInitializeInventory: () => runtime.rules.inventory.初始化背包事件监听,
    getUpdateInventory: () => runtime.rules.inventory.更新背包显示,
    getUpdateEquipment: () => runtime.rules.equipment.更新装备显示,
    getUpdateInterface: () => runtime.rules.canvas.更新界面状态,
    getAnimationFrame: () => runtime.rules.renderLoop.动画帧,
    getNotify: () => runtime.rules.notifications.显示通知,
    getRequestFrame: () => runtime.platform.requestAnimationFrame,
    getSetTimeout: () => runtime.platform.setTimeout,
  };
}

/** Local compatibility assembly for the bestiary floor and its selection window. */
export function getLocalBestiaryPorts(runtime) {
  if (!localPorts.has(runtime))
    localPorts.set(runtime, {
      actor: getLocalActor(runtime),
      effects: bestiaryEffects(runtime),
      get game() {
        return runtime.state.game;
      },
      get world() {
        return runtime.state.world;
      },
      get data() {
        return runtime.data;
      },
      get render() {
        return runtime.state.render;
      },
      get types() {
        return runtime.types;
      },
      get settings() {
        return runtime.state.game.自定义全局设置;
      },
      get view() {
        return runtime.view;
      },
      get window() {
        return runtime.platform.window;
      },
      get document() {
        return runtime.platform.document;
      },
      get console() {
        return runtime.platform.console;
      },
    });
  return localPorts.get(runtime);
}

/** Register the local bestiary ports before runtime initializers execute. */
export function installLocalBestiary(runtime) {
  if (installedRuntimes.has(runtime)) return;
  const getPorts = () => getLocalBestiaryPorts(runtime);
  registerLocalBestiaryApplicationAdapter(runtime, {
    getPorts,
    openPartitionSelection: () => openBestiaryPartitionSelection(getPorts()),
    closePartitionSelection: () => closeBestiaryPartitionSelection(getPorts()),
    hideMinimapOnSmallScreen: () => hideBestiaryMinimapOnSmallScreen(getPorts()),
    bindSelectionButton() {
      const dom = runtime.dom;
      const on = dom.on;
      const button = runtime.view.图鉴按钮;
      return bindBestiarySelectionButton({
        dom,
        on,
        button,
        getOpenRule: () => runtime.rules.bestiary.打开图鉴分区选择,
      });
    },
  });
  installedRuntimes.add(runtime);
}
