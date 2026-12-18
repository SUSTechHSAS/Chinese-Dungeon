export function createEndingParticles(container, ports) {
  if (!container) return;
  container.innerHTML = '';
  const particleCount = 20;
  for (let i = 0; i < particleCount; i++) {
    const particle = ports.getDocument().createElement('div');
    particle.className = '结算粒子';
    particle.style.left = `${ports.getRandom() * 100}%`;
    particle.style.animationDelay = `${ports.getRandom() * 15}s`;
    particle.style.animationDuration = `${5 + ports.getRandom() * 10}s`;
    container.appendChild(particle);
  }
}
