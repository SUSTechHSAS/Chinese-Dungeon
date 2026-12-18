import {
  generateWeatherEffects,
  getVisibleRoomIds,
  refreshEerieRooms,
} from '../features/weather/generation.js';
import { getLocalActor } from './actor-directory.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  const world = {
    getCurrentWeather: () => runtime.state.world.当前天气效果,
    setCurrentWeather: (value) => {
      runtime.state.world.当前天气效果 = value;
    },
    getDungeon: () => runtime.state.world.地牢,
    getDungeonSize: () => runtime.state.world.地牢大小,
    getRooms: () => runtime.state.world.房间列表,
    getVisitedRooms: () => runtime.state.world.已访问房间,
    getRoomMap: () => runtime.state.world.房间地图,
  };
  const ports = {
    world,
    game: { getWeatherSetting: () => runtime.state.game.自定义游戏设置.天气系统 },
    data: {
      getAllWeather: () => runtime.data.所有天气列表,
      getEnvironmentTypes: () => runtime.data.环境类型,
    },
    random: () => runtime.state.game.prng.call(void 0),
    notifications: {
      getShow: () => runtime.rules.notifications.显示通知,
    },
    rules: {
      getVisibleRooms: () => runtime.rules.weather.获取视野内房间ID,
      getRefreshRoomContent: () => runtime.rules.chess.刷新房间内容,
      getVisionRange: () => {
        const visionRange = runtime.rules.lighting.获取玩家视野范围;
        return (...args) => Reflect.apply(visionRange, undefined, [getLocalActor(runtime), ...args]);
      },
    },
  };
  return ports;
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function generateWeatherWithRuntime(runtime) {
  return generateWeatherEffects(getPorts(runtime));
}

export function refreshEerieRoomsWithRuntime(runtime, oldPlayerX, oldPlayerY, playerX, playerY) {
  return refreshEerieRooms(getPorts(runtime), oldPlayerX, oldPlayerY, playerX, playerY);
}

export function getVisibleRoomIdsWithRuntime(runtime, centerX, centerY) {
  return getVisibleRoomIds(getPorts(runtime), centerX, centerY);
}
