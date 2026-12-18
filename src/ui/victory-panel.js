function victoryMarkup(buttons) {
  return `
        <div class="死亡内容容器" style="border-color: #ffd700;">
            <div class="骷髅容器">
                <div class="动态骷髅" style="text-shadow: 0 0 30px #ffd700; animation: none;">🏆</div>
            </div>
            <h2 style="color: #ffd700; text-shadow: 0 0 10px #ffd700;">胜利！</h2>
            <div class="重生选项" style="flex-direction: row; gap: 15px;">
                ${buttons}
            </div>
        </div>
    `;
}

function editorButtons() {
  return `
			            <button class="重生按钮" id="返回编辑器按钮_胜利界面" style="border-color: #ffd700;">返回编辑器</button>
			            <button class="重生按钮" id="发布关卡按钮" style="border-color: #4caf50;">发布关卡</button>
			        `;
}

function menuButton() {
  return `<button class="重生按钮" id="返回主菜单按钮_胜利" style="border-color: #ffd700;">返回主菜单</button>`;
}

export function hideEditorReturnButton(document) {
  document.getElementById('返回编辑器按钮').style.display = 'none';
}

/** DOM-only victory presentation; lifecycle and network effects arrive as ports. */
export function showVictoryPanel(view, actor) {
  if (view.getGameState() === '图鉴') return;

  const isEditorPlayMode = view.getGameState() === '编辑器游玩';
  view.setGameState('胜利');
  view.onVictory(actor);

  const overlay = view.getDocument().createElement('div');
  overlay.id = '死亡遮罩';
  overlay.style.background = 'linear-gradient(45deg, rgba(0, 20, 0, 0.9) 0%, rgba(0, 60, 0, 0.95) 100%)';

  const buttons = isEditorPlayMode && !view.isTemporaryTest() ? editorButtons() : menuButton();
  overlay.innerHTML = victoryMarkup(buttons);

  if (isEditorPlayMode) {
    view.hideEditorReturnButton();
    view.on(overlay.querySelector('#返回编辑器按钮_胜利界面'), 'click', () => {
      overlay.remove();
      view.returnToEditor();
    });
    view.on(overlay.querySelector('#发布关卡按钮'), 'click', () => {
      view.publishLevel();
      overlay.remove();
      view.returnToEditor();
    });
  } else {
    view.on(overlay.querySelector('#返回主菜单按钮_胜利'), 'click', () => {
      overlay.remove();
      view.resetGame();
      view.showMainMenu();
    });
  }

  view.getDocument().body.appendChild(overlay);
}
