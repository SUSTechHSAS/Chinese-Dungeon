const defaultServerUrl = 'http://localhost:3000';
const transitions = new WeakMap(),
  disabledForms = new WeakMap();

export function showNetworkDialogError(document, message) {
  const element = document.getElementById('联机设置错误');
  if (!element) return;
  element.textContent = message;
  element.style.display = message ? 'block' : 'none';
}
export function showNetworkDialogStatus(document, message) {
  const element = document.getElementById('联机房间状态');
  if (element) element.textContent = message;
}
export function setNetworkDialogConnecting(document, connecting) {
  const dialog = document.getElementById('联机设置窗口');
  if (dialog) {
    dialog.setAttribute('aria-busy', String(connecting));
    if (connecting) {
      const fields =
        disabledForms.get(dialog) ??
        [...dialog.querySelectorAll('input')].map((node) => [node, node.disabled]);
      if (!disabledForms.has(dialog)) disabledForms.set(dialog, fields);
      for (const [node] of fields) node.disabled = true;
    } else {
      for (const [node, disabled] of disabledForms.get(dialog) ?? []) node.disabled = disabled;
      disabledForms.delete(dialog);
    }
  }
  const button = document.getElementById('联机连接按钮');
  if (button) {
    button.disabled = connecting;
    button.textContent = connecting ? '正在连接…' : '连接服务器';
  }
}
function beginTransition(ports, mask, windowElement) {
  const ticket = {};
  transitions.set(mask, ticket);
  return () =>
    transitions.get(mask) === ticket &&
    ports.getElementById('联机设置遮罩') === mask &&
    ports.getElementById('联机设置窗口') === windowElement;
}
export function createNetworkScript(document) {
  return document.createElement('script');
}
export function appendNetworkScript(document, script) {
  return document.body.appendChild(script);
}
export function createNetworkDialogElementPorts(getDocument) {
  return {
    getElementById: (id) => getDocument().getElementById(id),
    createElement: (tag) => getDocument().createElement(tag),
    appendToBody: (element) => getDocument().body.appendChild(element),
  };
}
export function getNetworkDialogButtonElement(document) {
  return document.getElementById('联机按钮');
}
export function buildNetworkDialog(ports) {
  if (ports.getElementById('联机设置窗口')) return;
  const mask = ports.createElement('div');
  mask.id = '联机设置遮罩';
  mask.className = '重铸遮罩';
  mask.style.zIndex = '20000';
  const windowElement = ports.createElement('div');
  windowElement.id = '联机设置窗口';
  windowElement.className = '重铸弹窗';
  Object.assign(windowElement.style, {
    maxWidth: '440px',
    width: 'calc(100vw - 24px)',
    maxHeight: 'calc(100vh - 24px)',
    boxSizing: 'border-box',
    padding: '20px',
    display: 'flex',
    flexDirection: 'column',
  });
  windowElement.innerHTML = `
    <div class="重铸弹窗-header"><h3>本机联机</h3><button class="关闭按钮" onclick="关闭联机设置窗口()">×</button></div>
    <div class="重铸弹窗-items" style="display:flex;flex-direction:column;gap:20px;padding:16px 0;overflow-y:auto;">
      <label for="输入_玩家名称" style="text-align:left;">冒险者昵称
        <input type="text" id="输入_玩家名称" class="属性输入" style="width:100%;box-sizing:border-box;margin-top:8px;" maxlength="128" autocomplete="nickname">
      </label>
      <label for="输入_服务器地址" style="text-align:left;">服务器地址
        <input type="text" id="输入_服务器地址" class="属性输入" style="width:100%;box-sizing:border-box;margin-top:8px;" placeholder="http://localhost:3000">
      </label>
      <p style="margin:0;color:#aaa;font-size:.85em;line-height:1.7;text-align:left;">首次进入当前存档时选择职业；之后使用同一昵称继续游玩。</p>
    </div>
    <p id="联机房间状态" role="status" aria-live="polite" style="font-size:.85em;text-align:left;overflow-wrap:anywhere;"></p>
    <p id="联机设置错误" role="alert" style="display:none;color:#ffaaaa;text-align:left;"></p>
    <div class="交易底部" style="gap:10px;flex-shrink:0;">
      <button type="button" class="菜单按钮" onclick="关闭联机设置窗口()">取消</button>
      <button type="button" id="联机连接按钮" class="菜单按钮" onclick="执行联机连接()" style="background:#4caf50;">连接服务器</button>
    </div>`;
  mask.appendChild(windowElement);
  ports.appendToBody(mask);
  ports.getElementById('输入_玩家名称').value = String(ports.getPlayerName() ?? '');
  ports.getElementById('输入_服务器地址').value = String(
    ports.getServerUrl?.() || ports.getDefaultServerUrl?.() || defaultServerUrl,
  );
  setNetworkDialogConnecting({ getElementById: ports.getElementById }, ports.isConnecting?.() === true);
  mask.onclick = (event) => {
    if (event.target === mask) ports.closeDialog();
  };
}
export function openNetworkDialog(ports) {
  ports.buildDialog();
  const mask = ports.getElementById('联机设置遮罩'),
    windowElement = ports.getElementById('联机设置窗口');
  setNetworkDialogConnecting({ getElementById: ports.getElementById }, ports.isConnecting?.() === true);
  const current = beginTransition(ports, mask, windowElement);
  mask.style.display = 'flex';
  windowElement.style.pointerEvents = 'auto';
  ports.requestAnimationFrame(() => {
    if (!current()) return;
    mask.classList.add('显示');
    windowElement.style.transform = 'translate(-50%, -50%) scale(1)';
    windowElement.style.opacity = '1';
  });
}
export function closeNetworkDialog(ports) {
  const mask = ports.getElementById('联机设置遮罩'),
    windowElement = ports.getElementById('联机设置窗口');
  if (!mask || !windowElement) return;
  const current = beginTransition(ports, mask, windowElement);
  windowElement.style.transform = 'translate(-50%, -50%) scale(0.9)';
  windowElement.style.opacity = '0';
  windowElement.style.pointerEvents = 'none';
  ports.schedule(() => {
    if (current()) {
      mask.classList.remove('显示');
      mask.style.display = 'none';
    }
  }, 300);
}
export function readNetworkDialogInputs(document) {
  return {
    name: document.getElementById('输入_玩家名称').value.trim(),
    url: document.getElementById('输入_服务器地址').value.trim(),
  };
}
