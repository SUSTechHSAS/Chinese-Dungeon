import { checkChessPuzzleSuccess, refreshEerieRoomContents } from '../features/world/chess-room-session.js';
import { getLocalActor } from './actor-directory.js';

function createPorts(runtime) {
  const boundWorld = runtime.state.world;
  return {
    assignment: { world: boundWorld },
    world: {
      getDungeon: () => runtime.state.world.地牢,
      getVisitedRooms: () => runtime.state.world.已访问房间,
      getMonsterStatuses: () => runtime.state.world.怪物状态表,
      getCurrentFloor: () => runtime.state.world.当前层数,
      getMonsterPlan: () => runtime.state.world.怪物引入计划,
      getRoomMap: () => runtime.state.world.房间地图,
      getRooms: () => runtime.state.world.房间列表,
    },
    game: {
      getMode: () => runtime.state.game.游戏状态,
      getIsCustomLevel: () => runtime.state.game.是否是自定义关卡,
      getCustomSettings: () => runtime.state.game.自定义全局设置,
      getRandom: () => runtime.state.game.prng.call(void 0),
    },
    data: {
      getColors: () => runtime.data.颜色表,
      getCellTypes: () => runtime.data.单元格类型,
    },
    types: {
      getKey: () => runtime.types.钥匙,
      getGold: () => runtime.types.金币,
      getChessPiece: () => runtime.types.棋子,
    },
    rules: {
      getAddLog: () => runtime.rules.notifications.添加日志,
      getDestroyItem: () => runtime.rules.inventory.处理销毁物品,
      getPositionAvailable: () => runtime.rules.placement.位置是否可用,
      getPlaceMonster: () => runtime.rules.placement.放置怪物到单元格,
      getPlaceItem: () => runtime.rules.placement.放置物品到房间,
      getGenerateItems: () => runtime.rules.spawning.生成物品,
      getResolvePuzzleSuccess: () => runtime.rules.rooms.解谜成功,
    },
  };
}

export function bindChessRoomSession(runtime) {
  const ports = createPorts(runtime);
  const localActor = () => getLocalActor(runtime);
  const requireLocalActor = (actor) => {
    if (actor !== localActor()) throw new TypeError('Chess room operations require this runtime local actor');
  };

  return {
    refreshFromLegacy(room) {
      return refreshEerieRoomContents(localActor(), ports, room);
    },
    refresh(actor, room) {
      requireLocalActor(actor);
      return refreshEerieRoomContents(actor, ports, room);
    },
    checkSuccessFromLegacy(requiredPieceCount) {
      return checkChessPuzzleSuccess(localActor(), ports, requiredPieceCount);
    },
    checkSuccess(actor, requiredPieceCount) {
      requireLocalActor(actor);
      return checkChessPuzzleSuccess(actor, ports, requiredPieceCount);
    },
  };
}
