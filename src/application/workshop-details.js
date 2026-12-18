import { deleteWorkshopLevel } from '../features/workshop/deletion.js';
import { voteWorkshopLevel } from '../features/workshop/voting.js';
import {
  createWorkshopDetailsElementPorts,
  hideWorkshopLevelDetails,
  showWorkshopLevelDetails,
} from '../ui/workshop/details.js';
import { incrementVoteCount } from '../ui/workshop/voting.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  const notifications = {
    show: (...args) => runtime.rules.notifications.显示通知.call(void 0, ...args),
  };
  return {
    ...createWorkshopDetailsElementPorts(() => runtime.platform.document),
    on: (element, event, callback) => runtime.dom.on(element, event, callback),
    hasGsap: () => typeof runtime.platform.optionalGlobal('gsap') !== 'undefined',
    getGsap: () => runtime.platform.globals.gsap,
    decode: (value) => runtime.rules.share.safeDecode.call(void 0, value),
    play: (url, levelId) => runtime.rules.workshop.游玩创意关卡.call(void 0, url, levelId),
    vote: (levelId, operationType) => voteWorkshopLevel(levelId, operationType, getPorts(runtime).voting),
    delete: (levelId) => deleteWorkshopLevel(levelId, getPorts(runtime).deletion),
    loadPreview: async (url, levelId, canvasId) => {
      const response = await runtime.platform.fetch.call(void 0, url);
      const levelDataString = await response.text();
      const levelData = JSON.parse(levelDataString);
      runtime.state.game.当前加载的关卡数据缓存 = { id: levelId, data: levelDataString };
      runtime.rules.workshop.绘制详情小地图.call(void 0, levelData, canvasId);
    },
    console: {
      error: (...args) => Reflect.apply(runtime.platform.console.error, runtime.platform.console, args),
    },
    clearCache: () => {
      runtime.state.game.当前加载的关卡数据缓存 = null;
    },
    voting: {
      storage: runtime.platform.localStorage,
      workshop: {
        rpc: (name, args) => runtime.platform.globals.supabase.rpc(name, args),
      },
      incrementVoteCount: (operationType) => incrementVoteCount(runtime.platform.document, operationType),
      notifications,
      console: {
        error: (...args) => Reflect.apply(runtime.platform.console.error, runtime.platform.console, args),
      },
    },
    deletion: {
      prompt: (...args) => runtime.platform.prompt.call(void 0, ...args),
      notifications,
      workshop: {
        rpc: (name, args) => runtime.platform.globals.supabase.rpc(name, args),
        removeStorageFile: (filePath) =>
          runtime.platform.globals.supabase.storage.from('levels').remove([filePath]),
        deleteLevelRecord: (levelId) =>
          runtime.platform.globals.supabase.from('levels').delete().match({ id: levelId }),
        refresh: () => runtime.rules.workshop.刷新关卡列表.call(void 0),
      },
      details: { hide: () => hideWorkshopLevelDetails(getPorts(runtime)) },
      console: {
        error: (...args) => Reflect.apply(runtime.platform.console.error, runtime.platform.console, args),
      },
    },
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function showWorkshopLevelDetailsWithRuntime(runtime, level) {
  return showWorkshopLevelDetails(level, getPorts(runtime));
}

export function hideWorkshopLevelDetailsWithRuntime(runtime) {
  return hideWorkshopLevelDetails(getPorts(runtime));
}

export function voteWorkshopLevelWithRuntime(runtime, levelId, operationType) {
  return voteWorkshopLevel(levelId, operationType, getPorts(runtime).voting);
}

export function deleteWorkshopLevelWithRuntime(runtime, levelId) {
  return deleteWorkshopLevel(levelId, getPorts(runtime).deletion);
}
