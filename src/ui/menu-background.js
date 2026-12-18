export function getMenuBackgroundCanvasElement(document) {
  return document.getElementById('backgroundCanvas');
}

export function bindMenuBackgroundResize(ports) {
  ports.on(ports.window, 'resize', () => {
    ports.resizeBackgroundCanvas();
    ports.initParticles();
  });
}
