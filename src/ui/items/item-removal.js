/** Local presentation only; inventory mutation is owned by the actor operation. */
export function animateItemRemoval(platform, item, element, direct) {
  if (direct || !element || !platform.document.body.contains(element)) return;
  const container = platform.document.createElement('div');
  container.style.position = 'fixed';
  const rect = element.getBoundingClientRect();
  container.style.left = `${rect.left + rect.width / 2}px`;
  container.style.top = `${rect.top + rect.height / 2}px`;
  container.style.zIndex = 99999;
  platform.document.body.appendChild(container);
  for (let index = 0; index < 12; index++) {
    const particle = platform.document.createElement('div');
    particle.className = '烟花粒子';
    particle.innerHTML = ['✨', '❄️', '⚡', '⭐', '💥', '🔥'][index % 6];
    particle.style.color = item.颜色表[item.颜色索引] || '#fff';
    particle.style.setProperty('--tx', Math.cos((index * 30 * Math.PI) / 180));
    particle.style.setProperty('--ty', Math.sin((index * 30 * Math.PI) / 180));
    container.appendChild(particle);
  }
  platform.setTimeout.call(void 0, () => container.remove(), 800);
  element.style.opacity = '0';
  element.style.transition = 'opacity 0.2s';
}
