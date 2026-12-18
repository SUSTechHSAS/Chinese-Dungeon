/** Editor-local modal: collect controls, let the caller veto closing, then animate. */
export function showPropertyInteractionDialog(session, title, markup, confirm) {
  const { ports } = session;
  const overlay = ports.document.createElement('div');
  overlay.className = '重铸遮罩';
  overlay.style.zIndex = '20010';
  const panel = ports.document.createElement('div');
  panel.className = '重铸弹窗';
  panel.style.minWidth = '300px';
  panel.innerHTML = `
                    <div class="重铸弹窗-header">
                        <h3 style="color:#4caf50;margin:0;">${title}</h3>
                        <button class="关闭按钮">×</button>
                    </div>
                    <div class="重铸弹窗-items" style="padding:15px 0; display:flex; flex-direction:column; gap:10px;">
                        ${markup}
                    </div>
                    <div class="交易底部" style="justify-content:flex-end; gap:10px; padding-top:10px; border-top:1px solid #444;">
                        <button class="菜单按钮 确认按钮" style="font-size: 1.4rem; padding: 1rem 2.5rem;">确定</button>
                        <button class="菜单按钮 取消按钮" style="background:#444; border-color:#666;">取消</button>
                        
                    </div>
                `;
  const close = () => {
    panel.style.opacity = 0;
    panel.style.transform = 'translate(-50%, -50%) scale(0.9)';
    Reflect.apply(ports.effects.getSchedule(ports.actor), undefined, [() => overlay.remove(), 200]);
  };
  panel.querySelector('.关闭按钮').onclick = close;
  panel.querySelector('.取消按钮').onclick = close;
  panel.querySelector('.确认按钮').onclick = () => {
    const result = {};
    panel.querySelectorAll('input, select, textarea').forEach((control) => {
      if (control.id) result[control.id] = control.type === 'checkbox' ? control.checked : control.value;
    });
    if (confirm(result) !== false) close();
  };
  overlay.appendChild(panel);
  ports.document.body.appendChild(overlay);
  Reflect.apply(ports.effects.getAnimationFrame(ports.actor), undefined, [
    () => {
      panel.style.opacity = 1;
      panel.style.transform = 'translate(-50%, -50%) scale(1)';
    },
  ]);
}
