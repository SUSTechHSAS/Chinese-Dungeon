/** Pure menu-background rules; browser access arrives through ports. */
export function resizeBackgroundCanvas(ports) {
  ports.view.getCanvas().width = ports.platform.getInnerWidth();
  ports.view.getCanvas().height = ports.platform.getInnerHeight();
}

export function initParticles(ports) {
  ports.state.setParticles([]);
  for (let i = 0; i < ports.data.getParticleCount(); i++) {
    const particles = ports.state.getParticles();
    const push = particles.push;
    Reflect.apply(push, particles, [
      {
        x: ports.random() * ports.view.getCanvas().width,
        y: ports.random() * ports.view.getCanvas().height,
        speed: ports.random() * 0.5 + 0.1,
        size: ports.random() * 1.5 + 0.5,
        opacity: ports.random() * 0.5 + 0.2,
      },
    ]);
  }
}

export function animateBackground(ports) {
  ports.view.getContext().clearRect(0, 0, ports.view.getCanvas().width, ports.view.getCanvas().height);
  ports.view.getContext().fillStyle = 'rgba(76, 175, 80, 0.8)';

  ports.state.getParticles().forEach((particle) => {
    particle.y -= particle.speed;
    if (particle.y < 0) {
      particle.y = ports.view.getCanvas().height;
      particle.x = ports.random() * ports.view.getCanvas().width;
    }

    ports.view.getContext().globalAlpha = particle.opacity;
    ports.view.getContext().beginPath();
    ports.view.getContext().arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
    ports.view.getContext().fill();
  });

  ports.view.getContext().globalAlpha = 1.0;
  ports.platform.requestFrame(ports.effects.getAnimateBackground());
}
