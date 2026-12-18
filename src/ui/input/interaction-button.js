/**
 * Mobile interaction-button gesture wiring.
 *
 * This module owns only DOM listeners and gesture timing.  Game state and
 * player operations are supplied through explicit ports so the UI does not
 * reach into a global player or a concrete runtime.
 */
const ACTIVE_GAME_STATES = Object.freeze(['游戏中', '编辑器游玩', '图鉴']);

export function getInteractionButtonElement(document) {
  return document.getElementById('互动按钮');
}

export function bindInteractionButton(ports) {
  const button = ports.getButton();
  if (!button) return;
  let active = null;
  const stops = [];
  const matches = (ticket, event) => {
    if (
      Number.isFinite(ticket.startedAt) &&
      Number.isFinite(event.timeStamp) &&
      event.timeStamp < ticket.startedAt
    )
      return false;
    return (
      !ticket.touch ||
      Array.from(event.changedTouches ?? []).some((touch) => touch.identifier === ticket.identifier)
    );
  };
  const retire = () => {
    const ticket = active;
    if (!ticket) return;
    active = null;
    ticket.current.release?.();
    ports.cancel(ticket.timer);
    if (ports.state.timer === ticket.timer) ports.state.timer = null;
  };
  const release = (event, cancelled) => {
    event.preventDefault();
    const ticket = active;
    if (!ticket || !matches(ticket, event)) return;
    const current = ticket.current();
    retire();
    // Full snapshots, reconnects and an opened menu retire the original gesture.
    // Its end event must never click the current button or stop a newer rest.
    if (!current) return;
    if (cancelled) {
      if (ports.isResting()) ports.stopRest(ports.actor);
    } else if (ports.state.longPressed) {
      ports.stopRest(ports.actor);
    } else if (!ports.state.moved) {
      ports.getButton().click();
    }
  };
  const listen = (type, listener) => {
    const stop = ports.dom.on(button, type, listener, { passive: false });
    if (typeof stop === 'function') stops.push(stop);
  };
  const stopRetirement = ports.onInputRetired?.(retire);
  if (typeof stopRetirement === 'function') stops.push(stopRetirement);

  listen('touchstart', (event) => {
    event.preventDefault();
    if (ports.isGestureInputBlocked?.()) return;
    const touch = Array.from(event.changedTouches ?? event.touches ?? [])[0];
    if (!touch && (event.changedTouches || event.touches)) return;
    retire();
    ports.state.moved = false;
    ports.state.longPressed = false;
    ports.cancel(ports.state.timer);
    const ticket = {
      touch: touch !== undefined,
      identifier: touch?.identifier,
      startedAt: event.timeStamp,
      current: ports.captureGestureInput?.() ?? (() => true),
      timer: null,
    };
    if (!ticket.current()) {
      ticket.current.release?.();
      return;
    }
    active = ticket;
    ticket.timer = ports.schedule(() => {
      if (active !== ticket || !ticket.current()) return;
      if (!ports.state.moved && ACTIVE_GAME_STATES.includes(ports.getGameState())) {
        ports.state.longPressed = true;
        ports.startRest(ports.actor);
      }
    }, 500);
    if (active === ticket && ticket.current()) ports.state.timer = ticket.timer;
    else ports.cancel(ticket.timer);
  });

  listen('touchend', (event) => release(event, false));
  listen('touchcancel', (event) => release(event, true));

  return () => {
    retire();
    for (const stop of stops.splice(0)) stop();
  };
}
