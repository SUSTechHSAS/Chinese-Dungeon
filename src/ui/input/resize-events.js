/** Install the resize listener around the already-registered resize rule. */
export function bindResizeListener(ports) {
  const register = ports.getWindowResizeListenerRegistrar();
  const target = ports.getWindow();
  const handler = ports.getResizeHandler();
  register(target, 'resize', handler);
}

export function invokeInitialResize(ports) {
  ports.invokeInitialResize();
}
