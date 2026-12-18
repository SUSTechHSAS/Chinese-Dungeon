/** Own canvas gesture DOM registration over explicit runtime ports. */
export function dispatchCanvasMapClick(event, dispatchCoordinates) {
  dispatchCoordinates(event.clientX, event.clientY);
}

export function dispatchCanvasTouchClick(event, getClickRule) {
  event.preventDefault();
  const touch = event.touches[0];
  const clickRule = getClickRule();
  Reflect.apply(clickRule, undefined, [touch.clientX, touch.clientY]);
}

export function bindCanvasTouchStart(ports) {
  ports.on(ports.canvas, 'touchstart', (event) => {
    event.preventDefault();
    ports.invoke(ports.getTouchStart(), [event]);
  });
}

export function bindCanvasTouchMove(ports) {
  ports.on(ports.canvas, 'touchmove', ports.getTouchMove());
}

export function bindCanvasTouchEnd(ports) {
  ports.on(ports.canvas, 'touchend', ports.getTouchEnd());
}

export function bindCanvasTouchCancel(ports) {
  ports.on(ports.canvas, 'touchcancel', ports.getTouchEnd());
}

export function bindCanvasClick(ports) {
  ports.on(ports.canvas, 'click', ports.getMapClick());
}

export function bindCanvasWheel(ports) {
  ports.on(ports.canvas, 'wheel', ports.getWheelZoom(), { passive: false });
}
