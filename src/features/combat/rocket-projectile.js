// Reserving an ammunition unit does not debit it. Failed/stale landings release their reservation;
// parallel launchers cannot promise more units than the original stack contains.
const reservations = new WeakMap();

export function availableRocketAmmo(ammo) {
  return Number.isSafeInteger(ammo.堆叠数量) ? Math.max(0, ammo.堆叠数量 - (reservations.get(ammo) ?? 0)) : 0;
}

export function reserveRocketAmmo(ammo) {
  if (availableRocketAmmo(ammo) < 1) return null;
  reservations.set(ammo, (reservations.get(ammo) ?? 0) + 1);
  let finished = false;
  return () => {
    if (finished) return;
    finished = true;
    const remaining = (reservations.get(ammo) ?? 1) - 1;
    if (remaining > 0) reservations.set(ammo, remaining);
    else reservations.delete(ammo);
  };
}

export function configureRocketProjectile(projectile, upgraded) {
  const damage = projectile.自定义数据.get('伤害') || 30;
  const range = projectile.自定义数据.get('爆炸范围') || 3;
  if (!Number.isFinite(damage) || damage < 0 || !Number.isSafeInteger(range) || range < 0) return false;
  if (upgraded && (!Number.isFinite(damage * 1.5) || !Number.isSafeInteger(range + 1))) return false;
  projectile.堆叠数量 = 1;
  projectile.能否拾起 = false;
  projectile.自定义数据.set('倒计时', 1);
  projectile.自定义数据.set('爆炸时间', 1);
  if (upgraded) {
    projectile.自定义数据.set('伤害', Math.round(damage * 1.5));
    projectile.自定义数据.set('爆炸范围', range + 1);
  }
  return true;
}
