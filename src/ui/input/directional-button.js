/** Bind one directional gesture; actor state and movement are explicit ports. */
export function bindDirectionalButton(element, direction, ports) {
  const eventTypes = {
    start: 'ontouchstart' in ports.window ? 'touchstart' : 'mousedown',
    end: 'ontouchend' in ports.window ? 'touchend' : 'mouseup',
  };

  let active = null;
  const listen = (target, type, listener) => {
    if (!target) return () => {};
    const off = ports.dom.on(target, type, listener, { passive: false });
    return typeof off === 'function' ? off : () => {};
  };
  const matches = (ticket, event) => {
    if (
      Number.isFinite(ticket.startedAt) &&
      Number.isFinite(event.timeStamp) &&
      event.timeStamp < ticket.startedAt
    )
      return false;
    if (ticket.touch)
      return Array.from(event.changedTouches ?? []).some((touch) => touch.identifier === ticket.identifier);
    return event.button === undefined || event.button === 0;
  };
  const release = (ticket, event = null, all = false) => {
    if (active !== ticket || (event && !matches(ticket, event))) return;
    active = null;
    for (const off of ticket.off) off();
    // A reconnect/full snapshot has already retired its callbacks. Never use
    // an old end/cancel event to stop a newer gesture or movement generation.
    const current = ticket.current();
    ticket.current.release?.();
    if (!current) return;
    ports.setDirection(ports.actor, direction, false);
    ports.stopMovement(ports.actor, direction, { all });
  };

  const offStart = listen(element, eventTypes.start, (event) => {
    event.preventDefault();
    if (ports.isGestureInputBlocked?.()) return;
    const touch = Array.from(event.changedTouches ?? event.touches ?? [])[0];
    const isTouch = eventTypes.start === 'touchstart';
    if ((isTouch && !touch) || (!isTouch && event.button !== undefined && event.button !== 0)) return;
    if (active) release(active);
    ports.setDirection(ports.actor, direction, true);
    ports.startMovement(ports.actor);
    // Control-loop replacement rotates the native input epoch synchronously;
    // capture its resulting lease, not the pre-start callback generation.
    const current = ports.captureGestureInput?.() ?? (() => true);
    if (!current()) {
      current.release?.();
      return;
    }
    const ticket = {
      touch: isTouch,
      identifier: touch?.identifier,
      startedAt: event.timeStamp,
      current,
      off: [],
    };
    active = ticket;
    const end = (event) => release(ticket, event);
    const cancel = (event) => release(ticket, event);
    ticket.off.push(listen(element, eventTypes.end, end));
    if (isTouch) ticket.off.push(listen(element, 'touchcancel', cancel));
    const document = ports.document ?? element.ownerDocument;
    if (document && document !== element) {
      ticket.off.push(listen(document, eventTypes.end, end));
      if (isTouch) ticket.off.push(listen(document, 'touchcancel', cancel));
    }
    ticket.off.push(listen(ports.window, 'blur', () => release(ticket, null, true)));
  });

  return () => {
    offStart();
    if (active) release(active);
  };
}
