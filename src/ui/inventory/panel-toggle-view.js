/** DOM projection for the inventory panel toggle; rule sequencing stays in the feature. */
export function createInventoryPanelToggleView({ getDocument, requestAnimationFrame }) {
  return {
    getSearchBar() {
      return getDocument().getElementById('背包搜索栏');
    },
    hideSearchBar(searchBar) {
      searchBar.style.display = 'none';
    },
    getPanel() {
      return getDocument().querySelector('.背包弹窗');
    },
    getFusionWindow() {
      return getDocument().getElementById('融合窗口');
    },
    getTitle(panel) {
      return panel.querySelector(':scope > .弹窗头部 > h3');
    },
    isVisible(panel) {
      return panel.classList.contains('显示中');
    },
    hideFusionWindow(fusionWindow) {
      fusionWindow.style.display = 'none';
    },
    removeFusionVisibleClass(fusionWindow) {
      fusionWindow.classList.remove('显示中');
    },
    clearActiveEntries() {
      getDocument()
        .querySelectorAll('.物品条目')
        .forEach((element) => {
          element.classList.remove('active');
          if (element.__物品实例) element.__物品实例.isActive = false;
        });
    },
    hideSortingButton() {
      getDocument().getElementById('背包整理按钮').style.display = 'none';
    },
    setEditorTitle(title) {
      title.innerHTML = '编辑器工具箱';
    },
    showFusionWindow(fusionWindow) {
      fusionWindow.style.display = 'flex';
    },
    showSortingButton() {
      getDocument().getElementById('背包整理按钮').style.display = 'flex';
    },
    scheduleOpenAnimation(fusionWindow) {
      requestAnimationFrame(() => {
        fusionWindow.classList.add('显示中');
        fusionWindow.style.opacity = 1;
        fusionWindow.style.transform = 'translateX(0)';
        fusionWindow.style.pointerEvents = 'auto';
        fusionWindow.style['flex-direction'] = 'row';
      });
    },
    setGameplayTitle(title, capacity) {
      title.innerHTML = `背包 (容量：<span id="当前容量">0</span>/<span id="最大容量">${capacity}</span>)`;
    },
    setPanelVisible(panel, visible) {
      panel.classList.toggle('显示中', visible);
    },
    hideTooltip() {
      getDocument().getElementById('浮动提示框').style.display = 'none';
    },
  };
}
