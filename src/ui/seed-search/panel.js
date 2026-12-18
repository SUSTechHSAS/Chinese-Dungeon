import {
  closeSeedSearchWindowWithRuntime,
  fillSeedSearchItemsWithRuntime,
  openSeedSearchWindowWithRuntime,
} from '../../application/seed-search-window.js';

export function readSeedSearchCriteria(controls) {
  return {
    level: parseInt(controls.levelInput.value),
    roomId: parseInt(controls.roomIdInput.value),
    itemName: controls.itemSelect.value,
  };
}

export function createSeedSearchPanel(getDocument) {
  return {
    getControls() {
      return {
        levelInput: getDocument().getElementById('sifter-level-input'),
        roomIdInput: getDocument().getElementById('sifter-room-id-input'),
        itemSelect: getDocument().getElementById('sifter-item-select'),
        statusDisplay: getDocument().getElementById('sifter-status'),
        startButton: getDocument().getElementById('开始筛选按钮'),
        cancelButton: getDocument().getElementById('取消筛选按钮'),
      };
    },
    showInvalidCriteria(controls) {
      controls.statusDisplay.textContent = '错误：请输入有效的筛选条件。';
    },
    setControlsDisabled(controls, disabled) {
      controls.levelInput.disabled = disabled;
      controls.roomIdInput.disabled = disabled;
      controls.itemSelect.disabled = disabled;
      controls.startButton.style.display = disabled ? 'none' : 'block';
      controls.cancelButton.style.display = disabled ? 'block' : 'none';
    },
    showCanceled(controls) {
      controls.statusDisplay.textContent = '筛选已取消。';
    },
    showLimitReached(controls, maxChecks) {
      controls.statusDisplay.textContent = `已达到最大筛选次数 (${maxChecks})，未找到。`;
    },
    showProgress(controls, seedsChecked, seed) {
      controls.statusDisplay.textContent = `筛选中... 已检查: ${seedsChecked} (种子: ${seed})`;
    },
    fillFoundSeed(seed) {
      getDocument().getElementById('游戏种子输入').value = seed;
    },
    showFoundSeed(controls, seed) {
      controls.statusDisplay.innerHTML = `<b>找到种子: <span style="color:#4caf50">${seed}</span></b><br>已自动填入种子输入框。`;
    },
  };
}

export const id = 'ui/seed-search/panel';

export function install($game) {
  // Original statement 1030, HTML line 66918
  $game.defineFunction('填充筛选器物品列表', function 填充筛选器物品列表() {
    return fillSeedSearchItemsWithRuntime($game);
  });

  // Original statement 1031, HTML line 66957
  $game.defineFunction('打开种子筛选器窗口', function 打开种子筛选器窗口() {
    return openSeedSearchWindowWithRuntime($game);
  });

  // Original statement 1032, HTML line 66974
  $game.defineFunction('关闭种子筛选器窗口', function 关闭种子筛选器窗口() {
    return closeSeedSearchWindowWithRuntime($game);
  });
}
