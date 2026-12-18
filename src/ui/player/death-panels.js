import { bindTerminalDeathActions, bindGraphicalDeathActions } from './death-actions.js';

export function getDeathOverlayElement(document) {
  return document.getElementById('死亡遮罩');
}

export function showTerminalDeathPanel(view) {
  view.setDeathShown(true);
  const wasInEditorPlaytest = view.getGameState() === '编辑器游玩';
  view.setGameState('死亡界面');
  const overlay = view.getDocument().createElement('div');
  overlay.id = '死亡遮罩';
  const skullArt = `
           _____
          /     \\
         |  X X  |
          \\  ^  /
           |||||
           |||||
    `;
  let optionsHTML = '';
  if (wasInEditorPlaytest || view.isCustomLevel()) {
    optionsHTML = `<button class="重生按钮-命令行" id="保留重生">> Respawn on this level</button><button class="重生按钮-命令行" id="查看现场">> Spectate</button>`;
  } else {
    optionsHTML = `
                <button class="重生按钮-命令行" id="保留重生">> Respawn on this level (keep items)</button>
                <button class="重生按钮-命令行" id="重新开始">> Start a new game (from level 0)</button>
                <button class="重生按钮-命令行" id="查看现场">> Spectate</button>
            `;
  }
  overlay.innerHTML = `
            <div class="死亡内容容器-命令行">
<pre style="color: #FF4444; margin: 0; font-family: 'Courier New', monospace;">${skullArt}</pre>
<pre style="margin: 10px 0; font-family: 'Courier New', monospace;">
=================================
        G A M E   O V E R
=================================
     You have died.
</pre>
                <div class="重生选项-命令行">
                    ${optionsHTML}
                </div>
            </div>
        `;
  view.getDocument().body.appendChild(overlay);
  bindTerminalDeathActions(overlay, wasInEditorPlaytest, view);
}

function restrictedDeathMarkup(icon) {
  return `
        <div class="死亡内容容器">
            <div class="骷髅容器">
                <div class="动态骷髅">${icon}</div>
            </div>
            <div class="重生选项">
                <button class="重生按钮" id="保留重生">
                    <span class="按钮图标">⚡</span>
                    在本层重生
                </button>
                
            </div>
        </div>
        `;
}

function standardDeathMarkup(icon) {
  return `
    <div class="死亡内容容器">
        <div class="骷髅容器">
            <div class="动态骷髅">${icon}</div>
        </div>
        <div class="重生选项">
            <button class="重生按钮" id="保留重生">
                <span class="按钮图标">⚡</span>
                从本层重生（保留物品）
            </button>
            <button class="重生按钮" id="重新开始">
                <span class="按钮图标">🔄</span>
                全新开始（第0层）
            </button>
            <button class="重生按钮" id="查看现场">
                
                查看现场
            </button>
        </div>
    </div>
`;
}

export function showRestrictedDeathPanel(view) {
  view.setDeathShown(true);
  const overlay = view.getDocument().createElement('div');
  overlay.id = '死亡遮罩';
  overlay.innerHTML = restrictedDeathMarkup(view.getDeathIcon());
  view.setGameState('死亡界面');
  bindGraphicalDeathActions(overlay, true, view);
  view.getDocument().body.appendChild(overlay);
}

function publishDeathCertificate(view) {
  if (!view.isTutorial() && view.getFloor() !== null) {
    const certificate = view.getCertificate().call(void 0, view.getFloor());
    view
      .getLog()
      .call(void 0, `您已死亡，但您曾经到达 ${view.getFloor()} 层，您的凭证是：` + certificate, '信息');
    view.getCopy().call(void 0, certificate);
  }
}

export function showStandardDeathPanel(view, publishCertificate = true) {
  view.setDeathShown(true);
  const settings = view.getDocument().getElementById('设置菜单');
  if (settings && settings.classList.contains('显示')) view.getCloseSettings().call(void 0);
  const overlay = view.getDocument().createElement('div');
  overlay.id = '死亡遮罩';
  overlay.innerHTML = standardDeathMarkup(view.getDeathIcon());
  if (publishCertificate) publishDeathCertificate(view);
  view.setGameState('死亡界面');
  const particles = view.getDocument().createElement('div');
  particles.className = '死亡粒子';
  overlay.appendChild(particles);
  view.getParticles().call(void 0, particles);
  bindGraphicalDeathActions(overlay, false, view);
  view.getDocument().body.appendChild(overlay);
}
