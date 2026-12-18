import { encodeFloorModel } from '../core/floor-model.js';
import { buildLocalFloorModel } from './floor-model.js';
import { getLocalActor } from './actor-directory.js';
import { startGameForRuntime } from './game-start.js';

/**
 * Hosting (protocol v2): a server without the game rules asks one client, the host, for its
 * current floor. The host answers with the floor's save record (what initGame gives a joiner), the
 * movement model the server validates steps against, the switch colours and its own position.
 */
export function describeHostedFloor(runtime) {
  const saved = runtime.rules.persistence.保存游戏状态.call(void 0);
  if (!saved) return null;
  const save = JSON.parse(saved);
  const floor = runtime.state.world.当前层数;
  const position = getLocalActor(runtime).position;
  return {
    层数: floor,
    地图数据: save.所有地牢层数据?.[floor] ?? null,
    模型: encodeFloorModel(buildLocalFloorModel(runtime)),
    开关: { redBlue: runtime.state.world.红蓝开关状态, greenPurple: runtime.state.world.绿紫开关状态 },
    玩家: { x: position.x, y: position.y },
  };
}

/**
 * requestHostFloor { requestId, 玩家ID?, seed? }. The server names this client's player id (the
 * roster uses it). A client that joined from the main menu has no floor yet: it starts a new game
 * with the room's seed first, offline for the duration (online, 切换楼层 would ask the server for
 * the floor), so everyone in the room plays the floor it generates.
 */
export async function answerHostFloorRequest(runtime, request) {
  if (typeof request?.玩家ID === 'string') runtime.state.network.本地玩家ID = request.玩家ID;
  // Connecting already hid the menu (游戏状态 reads 游戏中), so look for a floor instead.
  const world = runtime.state.world;
  if (!Number.isInteger(world.当前层数) || !(world.地牢?.length > 0)) {
    const seed = typeof request?.seed === 'string' ? request.seed : null;
    // Online, the game asks the server for floors instead of generating them; this one is local.
    const network = runtime.state.network;
    network.联机模式 = false;
    try {
      await startGameForRuntime(runtime, [null, false, seed, null], runtime.platform.window);
    } finally {
      network.联机模式 = true;
    }
  }
  const floor = describeHostedFloor(runtime);
  if (!floor?.地图数据) return false;
  return runtime.session.send('hostFloor', { requestId: request?.requestId ?? null, ...floor }) !== false;
}
