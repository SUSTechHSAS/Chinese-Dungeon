export function handleResize(ports) {
  ports.clearTimeout(ports.getResizeTimer());
  const timer = ports.schedule(() => {
    ports.invoke(ports.getInitializeCanvas());
    ports.invoke(ports.getUpdateIndicators());
    ports.invoke(ports.getDraw());
  }, 200);
  ports.setResizeTimer(timer);
}
