/** Shared view actions retain native button receivers and deferred live monster lookup. */
export function animateDeathRespawnButton(receiver, view) {
  if (view.isNativePlayerAuthority?.()) return false;
  view.normalizeThis(receiver).style.transform = 'scale(0.95)';
  view.getTimeout().call(
    void 0,
    () => {
      if (view.isNativePlayerAuthority?.()) return;
      view.normalizeThis(receiver).style.transform = '';
      view.getMonsters().forEach((monster) => {
        monster.绘制血条(true);
      });
    },
    500,
  );
}

const spectateStyles = Object.freeze({
  terminal: Object.freeze({
    className: '重生按钮-命令行',
    text: '> Return to Death Screen',
    css: 'position:fixed; bottom:20px; left:50%; transform:translateX(-50%); z-index:20000; width:auto; border:1px solid #fff; background:#000;',
  }),
  graphical: Object.freeze({
    className: '菜单按钮',
    text: '返回结算界面',
    css: 'position:fixed; bottom:20px; left:50%; transform:translateX(-50%); z-index:20000; padding:10px 20px; font-size:1rem;',
  }),
});

export function spectateFromDeathPanel(overlay, variant, view) {
  if (view.isNativePlayerAuthority?.()) return false;
  overlay.style.display = 'none';
  const button = view.getDocument().createElement('button');
  const style = spectateStyles[variant];
  button.className = style.className;
  button.textContent = style.text;
  button.style.cssText = style.css;
  button.onclick = () => {
    if (view.isNativePlayerAuthority?.()) return;
    overlay.style.display = 'flex';
    button.remove();
  };
  view.getDocument().body.appendChild(button);
}

export function confirmDeathRestart(view) {
  if (view.isNativePlayerAuthority?.()) return false;
  const overlay = view.getDocument().createElement('div');
  overlay.className = '确认对话框遮罩';
  overlay.innerHTML = `
        <div class="确认对话框">
            <h3>警告</h3>
            <p>你确定要放弃所有进度，从头开始吗？<br>这将清除你所有的物品和探索记录！</p>
            <div class="确认按钮容器">
                <button class="确认按钮 确认按钮-确认">确认放弃</button>
                <button class="确认按钮 确认按钮-取消">再想想</button>
            </div>
        </div>
    `;
  view.getDocument().body.appendChild(overlay);
  overlay.querySelector('.确认按钮-确认').onclick = () => {
    if (view.isNativePlayerAuthority?.()) return;
    overlay.remove();
    view.getRespawn().call(void 0, false);
    if (view.isNativePlayerAuthority?.()) return;
    view.setGameState('游戏中');
  };
  overlay.querySelector('.确认按钮-取消').onclick = () => {
    overlay.remove();
  };
}

export function bindTerminalDeathActions(overlay, wasInEditorPlaytest, view) {
  if (view.isNativePlayerAuthority?.()) return false;
  view.on(overlay.querySelector('#保留重生'), 'click', function () {
    if (view.isNativePlayerAuthority?.()) return;
    view.getRespawn().call(void 0, true);
    if (view.isNativePlayerAuthority?.()) return;
    view.setGameState(view.isCustomLevel() ? '游戏中' : wasInEditorPlaytest ? '编辑器游玩' : '游戏中');
    if (view.getGameState() === '编辑器游玩') {
      view.getDocument().body.classList.add('编辑器游玩模式', '游戏进行中');
      view.getDocument().body.classList.remove('地图编辑器模式');
    }
  });
  const restart = overlay.querySelector('#重新开始');
  if (restart) {
    view.on(restart, 'click', function () {
      if (view.isNativePlayerAuthority?.()) return;
      const message = '你确定要放弃所有进度，从头开始吗？\n这将清除你所有的物品和探索记录！';
      if (view.getConfirm().call(void 0, message)) {
        if (view.isNativePlayerAuthority?.()) return;
        view.getRespawn().call(void 0, false);
        if (view.isNativePlayerAuthority?.()) return;
        view.setGameState('游戏中');
      }
    });
  }
  view.on(overlay.querySelector('#查看现场'), 'click', function () {
    if (view.isNativePlayerAuthority?.()) return;
    spectateFromDeathPanel(overlay, 'terminal', view);
  });
}

export function bindGraphicalDeathActions(overlay, restricted, view) {
  if (view.isNativePlayerAuthority?.()) return false;
  view.on(overlay.querySelector('#保留重生'), 'click', function () {
    if (view.isNativePlayerAuthority?.()) return;
    view.getRespawn().call(void 0, true);
    if (view.isNativePlayerAuthority?.()) return;
    if (restricted) {
      // Includes multiplayer's historical editor-playtest return state.
      view.setGameState(view.isCustomLevel() ? '游戏中' : '编辑器游玩');
      view.getDocument().body.classList.add('编辑器游玩模式', '游戏进行中');
      view.getDocument().body.classList.remove('地图编辑器模式');
    } else view.setGameState('游戏中');
    animateDeathRespawnButton(this, view);
  });
  if (restricted) return;
  view.on(overlay.querySelector('#重新开始'), 'click', function () {
    if (view.isNativePlayerAuthority?.()) return;
    confirmDeathRestart(view);
  });
  view.on(overlay.querySelector('#查看现场'), 'click', function () {
    if (view.isNativePlayerAuthority?.()) return;
    spectateFromDeathPanel(overlay, 'graphical', view);
  });
}
