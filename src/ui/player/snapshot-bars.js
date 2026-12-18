import { drawHealthBar } from './turn-bars.js';

/** Intermediate server-attribute feedback; preserve the original final bar pass separately. */
export function showSnapshotAttributeFeedback(actor, oldHealth, ports) {
  const maxHealth = 100 + (actor.attributes.最大生命值加成 || 0);
  const maxEnergy = ports.initialEnergy || 100;
  const health = actor.attributes.当前生命值 ?? maxHealth;
  const energy = actor.attributes.当前能量值 ?? maxEnergy;
  const healthBar = ports.document.querySelector('.health-bar');
  if (healthBar) {
    healthBar.style.width = `${Math.min(100, (health / maxHealth) * 100)}%`;
    if (oldHealth !== undefined && health < oldHealth) {
      const damage = oldHealth - health;
      ports.getDamageEffect().call(void 0);
      ports.getShowHUD().call(void 0);
      ports
        .getFloatingText()
        .call(void 0, `-${damage.toFixed(0)}`, actor.position.x, actor.position.y, '#ff0000');
    }
  }
  const powerBar = ports.document.querySelector('.power-bar');
  if (powerBar) powerBar.style.width = `${Math.min(100, (energy / maxEnergy) * 100)}%`;
}

export function refreshSnapshotResourceBars(actor, ports) {
  const healthBar = ports.document.querySelector('.health-bar');
  const powerBar = ports.document.querySelector('.power-bar');
  if (healthBar) drawHealthBar(healthBar, actor.attributes);
  if (powerBar) {
    powerBar.style.width = `${Math.max(0, Math.min(100, actor.attributes.当前能量值))}%`;
    if (actor.attributes.当前能量值 <= 20) powerBar.classList.add('低数值警告');
    else powerBar.classList.remove('低数值警告');
  }
}
