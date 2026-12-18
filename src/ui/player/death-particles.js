export function createDeathParticleElement(document, tag) {
  return document.createElement(tag);
}

export function populateDeathParticles(container, ports) {
  const particleCount = 30;
  const colors = ['#ff0000', '#ff4444', '#ff8888'];

  for (let i = 0; i < particleCount; i++) {
    const particle = ports.createParticle('div');
    particle.className = '死亡粒子';
    particle.style.cssText =
      '\n\t\t\t                                                            position: absolute;\n\t\t\t                                                            width: ' +
      (ports.random() * 4 + 2) +
      'px;\n\t\t\t                                                            height: ' +
      (ports.random() * 4 + 2) +
      'px;\n\t\t\t                                                            background: ' +
      colors[Math.floor(ports.random() * colors.length)] +
      ';\n\t\t\t                                                            border-radius: 50%;\n\t\t\t                                                            left: ' +
      ports.random() * 100 +
      '%;\n\t\t\t                                                            top: ' +
      ports.random() * 100 +
      '%;\n\t\t\t                                                            animation: 粒子飘落 ' +
      (ports.random() * 3 + 2) +
      's linear infinite;\n\t\t\t                                                            opacity: ' +
      (ports.random() * 0.6 + 0.4) +
      ';\n\t\t\t                                                        ';
    particle.style.setProperty('--random', ports.random());
    container.appendChild(particle);
  }
}
