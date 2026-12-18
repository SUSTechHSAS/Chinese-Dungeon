import { detachFollowingMercenaries, moveTravellingPets } from '../features/player/floor-travel.js';
import { observeDepartingFloor, storeDepartingFloor } from './floor-transition-state.js';
function hideCurrentMonsterBars(ports) {
  ports.world.所有怪物.forEach((monster) => {
    monster.绘制血条(true);
  });
}
export function departCurrentFloor(ports, 新层数, 完全重生, 通过楼梯切换) {
  ports.world.所有地牢层.get(ports.world.当前层数);
  const mercenaries = detachFollowingMercenaries(ports.mercenary || ports);
  // Retain the eager snapshot reads/clone/iterator before blood-bar callbacks.
  observeDepartingFloor(ports);
  hideCurrentMonsterBars(ports);
  ports.actor.summons = [];

  storeDepartingFloor(ports, 完全重生, 通过楼梯切换);
  const 旧层数 = ports.world.当前层数;
  ports.world.当前层数 = 新层数;
  ports.world.已揭示洞穴格子 = new Set();

  return { previousFloor: 旧层数, mercenaries };
}
export function finishFloorArrival(ports, onCompleteCallback) {
  moveTravellingPets(ports);
  Reflect.apply(ports.effects.getUpdateViewport(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getDrawMinimap(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getUpdateInterface(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getUpdateIndicators(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getUpdateFov(ports.actor), undefined, []);
  hideCurrentMonsterBars(ports);
  Reflect.apply(ports.effects.getMovePlayer(ports.actor), undefined, [0, 0]);
  if (typeof onCompleteCallback === 'function') {
    onCompleteCallback();
  }
}
export function shouldOfferFloorReward(ports, 新层数, 旧层数, 通过楼梯切换, 是否新楼层) {
  return (
    新层数 > 旧层数 &&
    新层数 > 0 &&
    ports.game.游戏状态 !== '编辑器游玩' &&
    ports.game.游戏状态 !== '地图编辑器' &&
    !ports.game.是否是自定义关卡 &&
    ports.game.自定义游戏设置.开启升级奖励 &&
    通过楼梯切换 &&
    是否新楼层
  );
}
