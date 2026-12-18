export function showRestoredResourceBars(ports, 存档数据, 是否是创意关卡) {
  const healthBar = ports.document.querySelector('.health-bar');
  const powerBar = ports.document.querySelector('.power-bar');
  if (是否是创意关卡) {
    if (healthBar) healthBar.style.width = '100%';
    if (powerBar) powerBar.style.width = `100%`;
  } else {
    const 保存的生命百分比 = 存档数据.玩家?.当前生命值百分比 ?? 100;
    const 保存的能量百分比 = 存档数据.玩家?.当前能量值百分比 ?? 100;
    restoreBar(healthBar, 保存的生命百分比);
    restoreBar(powerBar, 保存的能量百分比);
  }
}

function restoreBar(bar, percentage) {
  if (!bar) return;
  bar.style.width = `${Math.max(0, Math.min(100, percentage))}%`;
  if (percentage <= 20) bar.classList.add('低数值警告');
  else bar.classList.remove('低数值警告');
}
