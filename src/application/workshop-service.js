import { playWorkshopLevel } from '../features/workshop/level-playback.js';
import { processWorkshopUpload, validateWorkshopUploadSelection } from '../features/workshop/upload.js';
import { createWorkshopLevelListElementPorts, refreshWorkshopLevelList } from '../ui/workshop/level-list.js';
import { createWorkshopUploadElementPorts, submitWorkshopUpload } from '../ui/workshop/upload-form.js';
import { hideWorkshopBrowserPanel, hideWorkshopDetailsPanel } from '../ui/workshop/playback-overlays.js';

function notifications(runtime) {
  return {
    show: (...args) => runtime.rules.notifications.显示通知.call(void 0, ...args),
  };
}

export function handleWorkshopUpload(runtime) {
  return submitWorkshopUpload({
    ...createWorkshopUploadElementPorts(() => runtime.platform.document),
    sanitize: (value) => runtime.rules.workshop.净化HTML.call(void 0, value),
    validate: (file, title, password) =>
      validateWorkshopUploadSelection(file, title, password, { notifications: notifications(runtime) }),
    createFileReader: () => new runtime.platform.FileReader(),
    process: (file, content, fields, clear) =>
      processWorkshopUpload(file, content, fields, {
        security: {
          sign: (value) => runtime.rules.security.生成签名.call(void 0, value),
        },
        sharing: {
          encode: (value) => runtime.rules.share.safeEncode.call(void 0, value),
        },
        files: {
          create: (...args) => new runtime.platform.File(...args),
        },
        notifications: notifications(runtime),
        workshop: {
          upload: (...args) => runtime.rules.workshop.uploadLevel.call(void 0, ...args),
          refresh: () => runtime.rules.workshop.刷新关卡列表.call(void 0),
        },
        form: { clear },
        console: {
          error: (...args) => Reflect.apply(runtime.platform.console.error, runtime.platform.console, args),
        },
      }),
    showReadError: () => runtime.rules.notifications.显示通知.call(void 0, '读取文件失败！', '错误'),
  });
}

export async function uploadWorkshopLevel(runtime, file, { title, author, tags, version, password }) {
  const storagePath = runtime.platform.now() + '_' + file.name;
  const { error } = await runtime.platform.globals.supabase.storage.from('levels').upload(storagePath, file);
  if (error) throw error;

  const {
    data: { publicUrl },
  } = runtime.platform.globals.supabase.storage.from('levels').getPublicUrl(storagePath);
  const { error: insertError } = await runtime.platform.globals.supabase.from('levels').insert([
    {
      filename: file.name,
      title: runtime.rules.share.safeEncode.call(void 0, title),
      author: runtime.rules.share.safeEncode.call(void 0, author),
      file_url: publicUrl,
      tags: tags.map((tag) => runtime.rules.share.safeEncode.call(void 0, tag)),
      version: runtime.rules.share.safeEncode.call(void 0, version),
      upload_password: password,
    },
  ]);
  if (insertError) throw insertError;
}

export async function searchWorkshopLevels(runtime, { keyword }) {
  if (!runtime.platform.globals.supabase) throw new Error('Supabase 客户端未初始化。');
  if (!keyword) return runtime.rules.workshop.getLevelList.call(void 0);

  let { data, error } = await runtime.platform.globals.supabase.rpc('search_levels_decoded', {
    search_keyword: keyword,
  });
  if (error) {
    runtime.platform.console.error('搜索关卡时出错 (RPC):', error);
    throw error;
  }
  return data;
}

export async function getWorkshopLevelList(runtime) {
  let { data, error } = await runtime.platform.globals.supabase
    .from('levels')
    .select('*, clearances')
    .order('uploaded_at', { ascending: false })
    .limit(20);
  if (error) throw error;
  return data;
}

export function refreshWorkshopLevelListWithRuntime(runtime) {
  return refreshWorkshopLevelList({
    ...createWorkshopLevelListElementPorts(() => runtime.platform.document),
    search: (options) => runtime.rules.workshop.searchLevels.call(void 0, options),
    getLevelList: () => runtime.rules.workshop.getLevelList.call(void 0),
    decode: (value) => runtime.rules.share.safeDecode.call(void 0, value),
    on: (element, event, callback) => runtime.dom.on(element, event, callback),
    showDetails: (level) => runtime.rules.workshop.显示关卡详情.call(void 0, level),
    hasGsap: () => typeof runtime.platform.optionalGlobal('gsap') !== 'undefined',
    getGsap: () => runtime.platform.globals.gsap,
    console: {
      error: (...args) => Reflect.apply(runtime.platform.console.error, runtime.platform.console, args),
    },
  });
}

export function playWorkshopLevelWithRuntime(runtime, url, levelId) {
  return playWorkshopLevel(url, levelId, {
    notifications: notifications(runtime),
    game: {
      setCurrentLevelId: (value) => {
        runtime.state.game.当前关卡ID = value;
      },
      getLevelCache: () => runtime.state.game.当前加载的关卡数据缓存,
    },
    workshop: {
      hasClient: () => Boolean(runtime.platform.globals.supabase),
      incrementPlayCount: (id) =>
        runtime.platform.globals.supabase.rpc('increment_play_count', { level_id_to_increment: id }),
    },
    fetch: (value) => runtime.platform.fetch.call(void 0, value),
    ui: {
      hideDetails: () => hideWorkshopDetailsPanel(runtime.platform.document),
      hideBrowser: () => hideWorkshopBrowserPanel(runtime.platform.document),
    },
    customLevels: {
      import: (value) => runtime.rules.customLevels.导入创意关卡.call(void 0, value),
    },
    console: {
      error: (...args) => Reflect.apply(runtime.platform.console.error, runtime.platform.console, args),
    },
  });
}
