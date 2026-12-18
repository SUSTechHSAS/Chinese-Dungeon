/** No gameplay callbacks here: authoritative status hydration must not reapply the effect source. */
export function presentNetworkStatuses(actor, oldStatuses, Progress) {
  for (const status of oldStatuses || []) {
    const progress = status.进度条实例;
    status.进度条实例 = null;
    progress?.销毁?.();
  }
  for (const status of actor.statuses) {
    status.进度条实例 = new Progress({
      图标: status.图标,
      颜色: status.颜色,
      初始值: Math.max(0, Math.min(100, (status.剩余回合 / status.持续时间) * 100)),
      标签: `${status.类型} ${status.剩余回合}回合` + (status.强度 > 1 ? ` (强度 ${status.强度})` : ''),
    });
  }
}

export function presentNetworkDowned(document, downed) {
  document.getElementById('死亡遮罩')?.remove();
  let view = document.getElementById('联机倒地提示');
  if (!downed) {
    view?.remove();
    return;
  }
  if (!view) {
    view = document.createElement('div');
    view.id = '联机倒地提示';
    view.setAttribute('role', 'status');
    view.textContent = '你已倒地，等待队友救援';
    Object.assign(view.style, {
      position: 'fixed',
      bottom: '20%',
      left: '50%',
      transform: 'translateX(-50%)',
      padding: '16px 24px',
      background: '#330000e6',
      color: '#fff',
      zIndex: '1200',
      pointerEvents: 'none',
    });
    document.body.appendChild(view);
  }
}
