/** Own workshop initialization element lookup with a live document getter. */
export function createWorkshopInitializationElementPorts(getDocument) {
  return {
    getElementById: (id) => getDocument().getElementById(id),
  };
}

export function bindWorkshopEntryUi(ports) {
  const button = ports.getElementById('创意关卡按钮');
  if (button) button.onclick = ports.getShowBrowser();

  const fileInput = ports.getFileInput();
  if (fileInput) {
    ports.on(fileInput, 'change', (event) => {
      const file = event.target.files[0];
      if (!file) return;
      const reader = ports.createFileReader();
      reader.onload = async (readEvent) => {
        const serialized = readEvent.target.result;
        if (await ports.getImportLevel().call(void 0, serialized)) {
          ports.getHideModeMenu().call(void 0);
        }
      };
      reader.readAsText(file);
      event.target.value = '';
    });
  }
}

export function bindWorkshopActionUi(ports) {
  ports.on(ports.getElementById('返回游戏模式选择按钮'), 'click', ports.getHideBrowser());
  ports.on(ports.getElementById('上传关卡按钮'), 'click', ports.getUpload());
  ports.on(ports.getElementById('搜索关卡按钮'), 'click', ports.getRefreshList());
  ports.on(ports.getElementById('搜索关卡输入'), 'keypress', (event) => {
    if (event.key === 'Enter') ports.getRefreshList().call(void 0);
  });
  ports.on(ports.getElementById('返回浏览器按钮'), 'click', ports.getHideDetails());
}

export function applyWorkshopLocalFallback(ports) {
  const button = ports.getViewButton();
  if (!button) return;
  button.textContent = '加载本地创意关卡';
  button.onclick = () => ports.getFileInput().click();
}
