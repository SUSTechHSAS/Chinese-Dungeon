const ACTIVE_GAME_STATES = ['游戏中', '编辑器游玩'];
const gestures = new WeakMap();

function gestureState(ports) {
  let state = gestures.get(ports);
  if (!state) gestures.set(ports, (state = { active: null, pinch: null }));
  return state;
}
function captureGesture(ports, identifiers, event) {
  const input = ports.input,
    game = ports.game,
    actor = ports.actor,
    current = ports.captureGestureInput?.() ?? (() => true);
  return {
    input,
    game,
    actor,
    identifiers,
    startedAt: event?.timeStamp,
    wait: null,
    interval: null,
    offBlur: null,
    current: () => input === ports.input && game === ports.game && actor === ports.actor && current(),
  };
}
function currentGesture(ports, ticket) {
  const state = gestureState(ports);
  return (state.active === ticket || state.pinch === ticket) && ticket.current();
}
function changedTouchesOwn(ticket, event) {
  if (
    Number.isFinite(ticket.startedAt) &&
    Number.isFinite(event?.timeStamp) &&
    event.timeStamp < ticket.startedAt
  )
    return false;
  return Array.from(event?.changedTouches ?? []).some((touch) =>
    ticket.identifiers.includes(touch.identifier),
  );
}
function cancelTask(ports, ticket, field, kind, inputField) {
  const handle = ticket[field];
  ticket[field] = null;
  if (handle == null || !ticket.current()) return;
  if (ports.cancelGestureInput) ports.cancelGestureInput(kind, handle);
  else ports.platform[kind === 'interval' ? 'clearInterval' : 'clearTimeout'].call(undefined, handle);
  if (ticket.current() && ticket.input[inputField] === handle) ticket.input[inputField] = null;
}
function closeGesture(ports, ticket) {
  const state = gestureState(ports);
  if (state.active !== ticket && state.pinch !== ticket) return false;
  const live = ticket.current();
  if (state.active === ticket) state.active = null;
  if (state.pinch === ticket) state.pinch = null;
  ticket.offBlur?.();
  cancelTask(ports, ticket, 'wait', 'timeout', '等待触摸定时器');
  cancelTask(ports, ticket, 'interval', 'interval', 'swipeMoveInterval');
  // Epoch retirement already cancelled old native tasks. Do not clear fields
  // or reused handles belonging to the new input/gesture generation.
  if (!live || !ticket.current() || state.active || state.pinch) return false;
  ticket.game.isSwiping = false;
  ticket.input.isPinching = false;
  ticket.input.initialPinchDistance = 0;
  ticket.input.touchStartX = 0;
  ticket.input.touchStartY = 0;
  return true;
}
function watchBlur(ports, ticket) {
  const window = ports.platform.window;
  if (window && ports.on) ticket.offBlur = ports.on(window, 'blur', () => closeGesture(ports, ticket));
}
function scheduleTask(ports, ticket, field, kind, callback, delay, inputField) {
  if (!currentGesture(ports, ticket)) return;
  const guarded = () => {
    if (currentGesture(ports, ticket)) callback();
  };
  const handle = ports.scheduleGestureInput
    ? ports.scheduleGestureInput(kind, guarded, delay)
    : ports.platform[kind === 'interval' ? 'setInterval' : 'setTimeout'].call(undefined, guarded, delay);
  if (!currentGesture(ports, ticket)) return;
  ticket[field] = handle;
  ticket.input[inputField] = handle;
}

/** A cancelled/blurred gesture is cleanup only, never a synthetic click. */
export function handleCanvasTouchCancel(ports, event = null) {
  event?.preventDefault?.();
  const state = gestureState(ports),
    ticket = state.active ?? state.pinch;
  if (!ticket || (event && !changedTouchesOwn(ticket, event))) return;
  closeGesture(ports, ticket);
}

export function handleCanvasTouchStart(ports, event) {
  event.preventDefault();
  const state = gestureState(ports);
  if (state.active) closeGesture(ports, state.active);
  if (state.pinch) closeGesture(ports, state.pinch);
  if (ports.isGestureInputBlocked?.()) return;
  if (event.touches.length === 2) {
    const ticket = captureGesture(
      ports,
      Array.from(event.touches).map((touch) => touch.identifier),
      event,
    );
    state.pinch = ticket;
    watchBlur(ports, ticket);
    ports.input.isPinching = true;
    ports.game.isSwiping = false;
    const touch1 = event.touches[0];
    const touch2 = event.touches[1];
    ports.input.initialPinchDistance = Math.hypot(
      touch2.clientX - touch1.clientX,
      touch2.clientY - touch1.clientY,
    );
    return;
  }

  const touch = Array.from(event.changedTouches ?? event.touches ?? [])[0];
  if (!touch) return;
  const ticket = captureGesture(ports, [touch.identifier], event);
  state.active = ticket;
  watchBlur(ports, ticket);
  ports.input.isPinching = false;
  ticket.startX = touch.clientX;
  ticket.startY = touch.clientY;
  ports.input.touchStartX = touch.clientX;
  ports.input.touchStartY = touch.clientY;
  ports.input.touchCurrentX = touch.clientX;
  ports.input.touchCurrentY = touch.clientY;
  ports.input.touchStartTime = ports.now();
  if (ports.game.游戏状态 !== '地图编辑器') {
    ports.game.isSwiping = true;

    const rect = ports.canvas.getBoundingClientRect();
    const touchX = touch.clientX - rect.left;
    const touchY = touch.clientY - rect.top;
    const cellX = Math.floor(ports.render.当前相机X + touchX / ports.game.单元格大小);
    const cellY = Math.floor(ports.render.当前相机Y + touchY / ports.game.单元格大小);

    if (cellX === ports.actor.position.x && cellY === ports.actor.position.y) {
      scheduleTask(
        ports,
        ticket,
        'wait',
        'timeout',
        () => {
          if (
            ports.game.isSwiping &&
            Math.abs(ports.input.touchCurrentX - ports.input.touchStartX) < 10 &&
            Math.abs(ports.input.touchCurrentY - ports.input.touchStartY) < 10
          ) {
            if (closeGesture(ports, ticket))
              ports.effects.getWait(ports.actor).call(void 0, false, ports.actor);
          }
        },
        700,
        '等待触摸定时器',
      );
    }
  }
}

export function handleCanvasTouchMove(ports, event) {
  const state = gestureState(ports);
  if (state.pinch) {
    const ticket = state.pinch;
    if (
      Number.isFinite(ticket.startedAt) &&
      Number.isFinite(event.timeStamp) &&
      event.timeStamp < ticket.startedAt
    )
      return;
    if (!currentGesture(ports, ticket)) return closeGesture(ports, ticket);
    if (event.touches.length !== 2) return;
    event.preventDefault();
    const touch1 =
      ticket.identifiers[0] === undefined
        ? event.touches[0]
        : Array.from(event.touches).find((touch) => touch.identifier === ticket.identifiers[0]);
    const touch2 =
      ticket.identifiers[1] === undefined
        ? event.touches[1]
        : Array.from(event.touches).find((touch) => touch.identifier === ticket.identifiers[1]);
    if (!touch1 || !touch2) return;
    const currentPinchDistance = Math.hypot(touch2.clientX - touch1.clientX, touch2.clientY - touch1.clientY);
    const pinchDifference = currentPinchDistance - ports.input.initialPinchDistance;

    if (Math.abs(pinchDifference) > ports.data.pinchThreshold) {
      const slider = ports.platform.document.getElementById('相机视野滑块');
      const min = parseInt(slider.min);
      const max = parseInt(slider.max);

      if (pinchDifference < 0) {
        ports.render.相机显示边长 = Math.min(max, ports.render.相机显示边长 + 1);
      } else {
        ports.render.相机显示边长 = Math.max(min, ports.render.相机显示边长 - 1);
      }

      slider.value = ports.render.相机显示边长;
      ports.platform.document.getElementById('相机视野值').textContent = ports.render.相机显示边长;
      ports.game.游戏设置.相机视野大小 = ports.render.相机显示边长;

      ports.input.initialPinchDistance = currentPinchDistance;

      ports.effects.getInitializeCanvas(ports.actor).call(void 0);
      ports.effects.getUpdateViewport(ports.actor).call(void 0, true);
      ports.effects.getDraw(ports.actor).call(void 0);
    }
    return;
  }

  event.preventDefault();
  const ticket = state.active;
  if (!ticket) return;
  if (
    Number.isFinite(ticket.startedAt) &&
    Number.isFinite(event.timeStamp) &&
    event.timeStamp < ticket.startedAt
  )
    return;
  if (!currentGesture(ports, ticket)) return closeGesture(ports, ticket);
  const touch = Array.from(event.touches ?? []).find((entry) => entry.identifier === ticket.identifiers[0]);
  if (!touch) return;
  if (
    ticket.wait != null &&
    (Math.abs(touch.clientX - ticket.startX) > 10 || Math.abs(touch.clientY - ticket.startY) > 10)
  ) {
    cancelTask(ports, ticket, 'wait', 'timeout', '等待触摸定时器');
  }
  if (!currentGesture(ports, ticket)) return;
  if (!ports.game.isSwiping) return;

  ports.input.touchCurrentX = touch.clientX;
  ports.input.touchCurrentY = touch.clientY;

  if (ticket.interval === null) {
    ports.effects.getProcessSwipeMove(ports.actor).call(void 0);
    const move = ports.effects.getProcessSwipeMove(ports.actor);
    scheduleTask(
      ports,
      ticket,
      'interval',
      'interval',
      () => move.call(undefined),
      ports.input.移动间隔,
      'swipeMoveInterval',
    );
  }
}

export function handleCanvasTouchEnd(ports, event) {
  if (event.type === 'touchcancel') return handleCanvasTouchCancel(ports, event);
  const state = gestureState(ports);
  if (state.pinch) {
    if (changedTouchesOwn(state.pinch, event) && event.touches.length < 2) closeGesture(ports, state.pinch);
    return;
  }

  event.preventDefault();
  const ticket = state.active;
  if (!ticket || !changedTouchesOwn(ticket, event)) return;
  const touch = Array.from(event.changedTouches).find((entry) => entry.identifier === ticket.identifiers[0]);
  const touchEndX = touch.clientX;
  const touchEndY = touch.clientY;
  const wasSwiping = ticket.game.isSwiping;
  const deltaX = touchEndX - ticket.startX;
  const deltaY = touchEndY - ticket.startY;
  const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);

  if (closeGesture(ports, ticket) && wasSwiping && distance < ports.data.swipeThreshold) {
    ports.effects.getClick(ports.actor).call(void 0, touchEndX, touchEndY);
  }
}

export function processSwipeMove(ports) {
  const ticket = gestureState(ports).active;
  if (!ticket) return;
  if (!currentGesture(ports, ticket)) return closeGesture(ports, ticket);
  if (!ports.game.isSwiping) {
    closeGesture(ports, ticket);
    return;
  }

  const deltaX = ports.input.touchCurrentX - ports.input.touchStartX;
  const deltaY = ports.input.touchCurrentY - ports.input.touchStartY;

  if (Math.abs(deltaX) < ports.data.swipeThreshold && Math.abs(deltaY) < ports.data.swipeThreshold) {
    return;
  }

  let moveDx = 0;
  let moveDy = 0;

  if (Math.abs(deltaX) > Math.abs(deltaY)) {
    moveDx = deltaX > 0 ? 1 : -1;
  } else {
    moveDy = deltaY > 0 ? 1 : -1;
  }

  ports.effects
    .getMove(ports.actor)
    .call(
      void 0,
      moveDx * ports.actor.attributes.移动步数,
      moveDy * ports.actor.attributes.移动步数,
      true,
      ports.effects.getMovementSteps(ports.actor).call(void 0),
    );
}

export function handleCanvasWheelZoom(ports, event) {
  if (!ACTIVE_GAME_STATES.includes(ports.game.游戏状态)) return;
  if (event.target !== ports.canvas) return;

  event.preventDefault();
  const slider = ports.platform.document.getElementById('相机视野滑块');
  const minZoom = parseInt(slider.min);
  const maxZoom = parseInt(slider.max);
  const zoomDirection = Math.sign(event.deltaY);
  let newCameraViewSize = ports.render.相机显示边长 + zoomDirection;
  // v1535 clamped to undeclared `min`/`max` globals here (a ReferenceError in the page, and a NaN
  // camera size once those reads were routed through the platform globals).
  newCameraViewSize = Math.max(minZoom, Math.min(newCameraViewSize, maxZoom));

  if (newCameraViewSize !== ports.render.相机显示边长) {
    ports.render.相机显示边长 = newCameraViewSize;
    ports.game.游戏设置.相机视野大小 = ports.render.相机显示边长;
    slider.value = ports.render.相机显示边长;
    ports.platform.document.getElementById('相机视野值').textContent = ports.render.相机显示边长;
    ports.effects.getInitializeCanvas(ports.actor).call(void 0);
    ports.effects.getUpdateViewport(ports.actor).call(void 0, true);
    ports.effects.getDraw(ports.actor).call(void 0);
  }
}
