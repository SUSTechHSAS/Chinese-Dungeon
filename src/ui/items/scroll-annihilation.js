export function animateScrollAnnihilation(actor, item, presentation) {
  const element = presentation.document.getElementById(
    `装备槽${((item.装备槽位 - 1) % actor.equipmentPageSize) + 1}`,
  );
  if (!element) return;
  const container = presentation.document.createElement('div');
  container.style.position = 'fixed';
  const rect = element.getBoundingClientRect();
  container.style.left = `${rect.left + rect.width / 2}px`;
  container.style.top = `${rect.top + rect.height / 2}px`;
  container.style.zIndex = 99999;
  presentation.document.body.appendChild(container);
  for (let i = 0; i < 12; i++) {
    const particle = presentation.document.createElement('div');
    particle.className = '烟花粒子';
    particle.innerHTML = ['✨', '❄️', '⚡', '⭐', '💥', '🔥'][i % 6];
    particle.style.color = '#fff';
    particle.style.setProperty('--tx', Math.cos((i * 30 * Math.PI) / 180));
    particle.style.setProperty('--ty', Math.sin((i * 30 * Math.PI) / 180));
    container.appendChild(particle);
  }
  presentation.setTimeout.call(void 0, () => container.remove(), 800);
}
