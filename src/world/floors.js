import { getLocalFloorTransitionPorts } from '../application/floor-transition.js';
import { consumeFloorLocator } from '../features/player/floor-travel.js';
import { departCurrentFloor, finishFloorArrival, shouldOfferFloorReward } from './floor-transition.js';
import { activateCachedFloor } from './floor-transition-state.js';
import {
  selectSpecialFloor,
  generateSpecialFloor,
  prepareOrdinaryFloor,
  finishOrdinaryFloor,
} from './floor-transition-generation.js';
import {
  getFloorTransitionView,
  showWaitingForFloor,
  beginFloorTransition,
  revealFloorTitle,
  hideFloorTransition,
} from '../ui/world/floor-transition.js';
export const id = 'world/floors';
export function install($game) {
  // Original statement 621, HTML line 41789
  $game.defineFunction(
    '切换楼层',
    async function 切换楼层(
      新层数,
      完全重生 = false,
      目标坐标 = null,
      通过楼梯切换 = false,
      onCompleteCallback = null,
      actor = null,
    ) {
      const ports = getLocalFloorTransitionPorts($game);
      if (actor && actor !== ports.actor) {
        ports.console?.warn?.(`切换楼层：拒绝将本地世界切换归属给未装配的 actor ${String(actor?.id)}`);
        return false;
      }
      if (ports.network.联机模式) {
        if (!完全重生) showWaitingForFloor(getFloorTransitionView(ports));
        ports.session.send('playerAction', { type: 'requestFloor', targetFloor: 新层数 });
        return;
      }
      // Several players in this world: stairs change the floor only with the whole team there.
      if (通过楼梯切换 && ports.team && !ports.team.readyForStairs(新层数)) return false;
      const view = beginFloorTransition(ports, 新层数);
      consumeFloorLocator(ports, 新层数);
      Reflect.apply(ports.effects.getSchedule(ports.actor), undefined, [() => revealFloorTitle(view), 200]);
      await new Promise((resolve) =>
        Reflect.apply(ports.effects.getSchedule(ports.actor), undefined, [
          async () => {
            const departure = departCurrentFloor(ports, 新层数, 完全重生, 通过楼梯切换);
            let isNew = false;
            if (ports.world.所有地牢层.has(新层数)) {
              activateCachedFloor(ports, 新层数, departure.mercenaries, 目标坐标);
            } else {
              isNew = true;
              const policy = selectSpecialFloor(ports);
              if (policy) generateSpecialFloor(ports, policy);
              else {
                prepareOrdinaryFloor(ports);
                await Reflect.apply(ports.effects.getGenerateDungeon(ports.actor), undefined, []);
                finishOrdinaryFloor(ports);
              }
            }
            ports.team?.arrive();
            finishFloorArrival(ports, onCompleteCallback);
            hideFloorTransition(view);
            if (shouldOfferFloorReward(ports, 新层数, departure.previousFloor, 通过楼梯切换, isNew)) {
              await Reflect.apply(ports.effects.getShowUpgrade(ports.actor), undefined, []);
            }
            resolve();
          },
          1200,
        ]),
      );
    },
  );
}
