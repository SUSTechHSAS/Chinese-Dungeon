/** Close the editor property panel through explicit presentation capabilities. */
export function closePropertyEditor(ports) {
  ports.hideOverlay();
  ports.clearSelectedInstance();

  const drawMinimap = ports.getDrawMinimap();
  Reflect.apply(drawMinimap, undefined, []);

  const schedule = ports.getSchedule();
  Reflect.apply(schedule, undefined, [() => Reflect.apply(ports.getRender(), undefined, []), 500]);
}
