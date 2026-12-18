import {
  applyWorkshopLocalFallback,
  bindWorkshopActionUi,
  bindWorkshopEntryUi,
  createWorkshopInitializationElementPorts,
} from '../ui/workshop/initialization.js';

function createUiPorts(runtime) {
  return {
    ...createWorkshopInitializationElementPorts(() => runtime.platform.document),
    getFileInput: () => runtime.view.创意关卡文件输入,
    getViewButton: () => runtime.view.创意关卡按钮,
    on: (element, event, callback) => runtime.dom.on(element, event, callback),
    createFileReader: () => new runtime.platform.FileReader(),
    getShowBrowser: () => runtime.rules.workshop.显示创意关卡浏览器,
    getHideBrowser: () => runtime.rules.workshop.隐藏创意关卡浏览器,
    getUpload: () => runtime.rules.workshop.上传关卡处理函数,
    getRefreshList: () => runtime.rules.workshop.刷新关卡列表,
    getHideDetails: () => runtime.rules.workshop.隐藏关卡详情,
    getImportLevel: () => runtime.rules.customLevels.导入创意关卡,
    getHideModeMenu: () => runtime.rules.menu.隐藏游戏模式选择,
  };
}

export async function initializeWorkshopWithRuntime(runtime, createClient) {
  const ui = createUiPorts(runtime);
  try {
    // Local file import must be bound even when the optional cloud SDK is absent.
    bindWorkshopEntryUi(ui);
    if (runtime.platform.optionalGlobal?.('ChineseDungeonOffline')?.cloudWorkshop === false) {
      runtime.state.game.创意工坊已启用 = false;
      applyWorkshopLocalFallback(ui);
      return;
    }
    if (!runtime.platform.window.supabase) {
      throw new Error('Supabase 客户端库未加载。');
    }

    runtime.platform.globals.supabase = createClient(runtime.platform.window);
    const { error } = await runtime.platform.globals.supabase.from('levels').select('id').limit(1);
    if (error) {
      throw new Error('数据库连接测试失败: ' + error.message);
    }

    runtime.state.game.创意工坊已启用 = true;
    bindWorkshopActionUi(ui);
  } catch (error) {
    runtime.state.game.创意工坊已启用 = false;
    runtime.platform.console.warn('创意工坊初始化失败:', error.message);
    runtime.rules.notifications.显示通知.call(void 0, '创意工坊功能不可用，已切换为本地模式。', '警告');
    applyWorkshopLocalFallback(ui);
  }
}
