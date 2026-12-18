/**
 * Health is absolute HP out of 100 + 最大生命值加成; energy is already a percentage. v1535 drew raw
 * HP as the bar's percentage (wrong with a max-HP bonus) and keyed the health bar's low warning
 * on energy (bugfix audit health-bar-share).
 */
export function drawHealthBar(healthBar, attributes) {
  const share = (attributes.当前生命值 / (100 + (attributes.最大生命值加成 || 0))) * 100;
  healthBar.style.width = `${Math.max(0, Math.min(100, share))}%`;
  if (share <= 20) healthBar.classList.add('低数值警告');
  else healthBar.classList.remove('低数值警告');
}

/** Refresh the existing local HUD after a world turn's actor-facing phases. */
export function updatePlayerTurnBars(actor, ports) {
  const healthBar = ports.getDocument().querySelector('.health-bar');
  const powerBar = ports.getDocument().querySelector('.power-bar');
  if (healthBar) drawHealthBar(healthBar, actor.attributes);
  if (powerBar) {
    powerBar.style.width = `${Math.max(0, Math.min(100, actor.attributes.当前能量值))}%`;
    if (actor.attributes.当前能量值 <= 20) powerBar.classList.add('低数值警告');
    else powerBar.classList.remove('低数值警告');
  }
}
