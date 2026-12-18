function dispatch(ports, event, point, phase) {
  const rule = ports.getCanvasEventHandler();
  return ports.invoke(rule, [point.clientX, point.clientY, phase, event]);
}

export function forwardMouseEvent(ports, event, phase) {
  return dispatch(ports, event, event, phase);
}

export function forwardTouchEvent(ports, event, phase, collection) {
  const touch = event[collection][0];
  return dispatch(ports, event, touch, phase);
}
