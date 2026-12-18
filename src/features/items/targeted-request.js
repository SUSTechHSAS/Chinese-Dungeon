/** A target request only sends intent. Local payment, effects and cancellation policies are separate. */
export function requestTargetedItem(scope, action, gridX, gridY) {
  'use strict';
  scope.check();
  const transport = scope.ports.transport;
  scope.check();
  const send = transport.send;
  scope.check();
  const identifier = scope.item.唯一标识;
  scope.check();
  const stringify = identifier.toString;
  scope.check();
  const id = Reflect.apply(stringify, identifier, []);
  scope.check();
  const slot = scope.item.装备槽位;
  scope.check();
  const payload = {
    type: action,
    targetX: gridX,
    targetY: gridY,
    id,
    slot,
  };
  scope.check();
  Reflect.apply(send, transport, ['playerAction', payload]);
  scope.check();
  scope.actor.itemTargetHandler = null;
}
