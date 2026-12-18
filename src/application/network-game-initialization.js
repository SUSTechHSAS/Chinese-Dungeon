import { getLocalActor } from './actor-directory.js';
import { presentNetworkDowned } from '../ui/network-state.js';

// Hiding the legacy main menu sets 游戏中, even after a snapshot committed death or an ending.
export function hideMenuAfterNetworkConnection(runtime) {
  const game = runtime.state.game,
    ui = runtime.state.ui,
    native = runtime.state.network?.联机模式 === true && runtime.session?.protocol?.enabled === true,
    ending = native && game?.游戏状态 === '胜利',
    downed =
      native && !ending &&
      (game?.游戏状态 === '死亡界面' ||
        ui?.死亡界面已显示 === true ||
        !(getLocalActor(runtime).attributes.当前生命值 > 0));
  runtime.rules.menu?.隐藏主菜单?.call(void 0);
  if (runtime.state.game !== game || runtime.state.ui !== ui) return;
  if (ending) game.游戏状态 = '胜利';
  else if (downed) {
    game.游戏状态 = '死亡界面';
    ui.死亡界面已显示 = true;
    presentNetworkDowned(runtime.platform.document, true);
  }
}

/**
 * initGame: the server's floor becomes the local game. v1535 ran the one-time setup (equipment
 * and inventory listeners, the render loop) on every initGame, so a second one, after a reconnect
 * or for a client that was already playing, doubled every inventory click and the frame loop. The
 * same `已初始化` guard as 启动游戏 now applies (bugfix audit network-init-once). With protocol v2
 * the message may also say which floor it is (`层数`); v1 keeps v1535's floor 0.
 */
export function applyLocalNetworkGameInitialization(runtime, data) {
  runtime.rules.menu.隐藏主菜单.call(void 0);
  runtime.state.network.本地玩家ID = data.玩家ID;
  runtime.state.world.当前层数 =
    runtime.session?.protocol?.enabled === true && Number.isInteger(data.层数) && data.层数 >= 0
      ? data.层数
      : 0;
  const save = {
    所有地牢层数据: { [runtime.state.world.当前层数]: data.地图数据 },
    玩家: { x: data.玩家.x, y: data.玩家.y },
  };
  if (runtime.session?.protocol?.enabled === true) save.当前层数 = runtime.state.world.当前层数;
  runtime.rules.persistence.恢复游戏状态.call(void 0, save);
  initializeLocalNetworkView(runtime);
}

/** Shared one-time view setup; complete-state hydration never invokes the legacy save reset. */
export function initializeLocalNetworkView(runtime) {
  // Read live, as 启动游戏 does: the inventory setup and the first frame each count it down.
  const setUp = () => !(runtime.state.game?.已初始化 <= 0);
  if (setUp()) runtime.rules.equipment.初始化装备系统.call(void 0);
  if (setUp()) runtime.rules.inventory.初始化背包事件监听.call(void 0);
  runtime.rules.canvas.初始化canvas.call(void 0);
  if (setUp()) runtime.rules.renderLoop.动画帧.call(void 0);
}
