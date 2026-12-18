import { useChessPiece } from '../features/items/chess-piece.js';
import { bindChessRoomSession } from './chess-room-session.js';

import { placePlayerItemNearActorForRuntime } from './player-item-placement.js';
import { getLocalActor } from './actor-directory.js';

export const id = 'application/item-chess-piece';

const portsByRuntime = new WeakMap();
const chessSessions = new WeakMap();

function assertLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Chess piece use requires an explicit actor');
  if (actor !== getLocalActor(runtime))
    throw new TypeError('Chess piece use requires this runtime local actor');
}

function getChessSession(runtime) {
  if (!chessSessions.has(runtime)) chessSessions.set(runtime, bindChessRoomSession(runtime));
  return chessSessions.get(runtime);
}

function createPorts(runtime) {
  const assertActor = (actor) => assertLocalActor(runtime, actor);
  return {
    assertActor,
    world: {
      get roomMap() {
        return runtime.state.world.房间地图;
      },
      get rooms() {
        return runtime.state.world.房间列表;
      },
    },
    placement: {
      placePlayerItem(actor, item, canBePickedUp) {
        assertActor(actor);
        return placePlayerItemNearActorForRuntime(runtime, actor, item, canBePickedUp);
      },
    },
    chess: {
      checkSuccess(actor, requiredPieceCount) {
        assertActor(actor);
        return getChessSession(runtime).checkSuccess(actor, requiredPieceCount);
      },
    },
    notifications: {
      notify(actor, ...args) {
        assertActor(actor);
        return runtime.rules.notifications.显示通知.call(void 0, ...args);
      },
    },
    inventory: {
      remove(actor, id) {
        assertActor(actor);
        actor.inventory.delete(id);
      },
      refresh(actor) {
        assertActor(actor);
        return runtime.rules.inventory.更新背包显示.call(void 0);
      },
    },
    equipment: {
      remove(actor, slot) {
        assertActor(actor);
        actor.equipment.delete(slot);
      },
      refresh(actor) {
        assertActor(actor);
        return runtime.rules.equipment.更新装备显示.call(void 0);
      },
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function useChessPieceForRuntime(runtime, item, actor) {
  assertLocalActor(runtime, actor);
  return useChessPiece(actor, item, getPorts(runtime));
}
