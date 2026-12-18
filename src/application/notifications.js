import { createRuntimeDate } from './runtime-clock.js';
import { showNotification } from '../features/notifications/notification-policy.js';
import {
  addNotificationLog,
  createNotificationElementPorts,
  hideNotification,
  renderNotification,
  toggleNotificationCollection,
} from '../ui/notifications-panel.js';

const portsByRuntime = new WeakMap();

function createPorts(runtime) {
  const ui = {
    ...createNotificationElementPorts(() => runtime.platform.document),
    on: (...args) => runtime.dom.on(...args),
    timestamp: () => createRuntimeDate(runtime).toLocaleTimeString(),
    pushHistory: (entry) => runtime.state.ui.日志历史.push(entry),
    // Browser platforms batch log scrolling per frame; test platforms without frames keep v1535's.
    requestFrame: runtime.platform.requestAnimationFrame
      ? (callback) => runtime.platform.requestAnimationFrame.call(void 0, callback)
      : undefined,
    isVisible: () => runtime.state.ui.是否显示通知,
    setVisible: (value) => {
      runtime.state.ui.是否显示通知 = value;
    },
    clearTimeout: (id) => runtime.platform.clearTimeout.call(void 0, id),
    setTimeout: (callback, delay) => runtime.platform.setTimeout.call(void 0, callback, delay),
    warn: (...args) => Reflect.apply(runtime.platform.console.warn, runtime.platform.console, args),
    icons: {
      get 成功() {
        return runtime.state.render.图标映射.成功;
      },
      get 错误() {
        return runtime.state.render.图标映射.错误;
      },
    },
    hide: (notification) => runtime.rules.notifications.隐藏通知.call(void 0, notification),
    show: (...args) => runtime.rules.notifications.显示通知.call(void 0, ...args),
  };
  return {
    policy: {
      isMultiplayer: () => runtime.state.network.联机模式,
      addLog: (...args) => runtime.rules.notifications.添加日志.call(void 0, ...args),
      isVisible: () => runtime.state.ui.是否显示通知,
      render: (...args) => renderNotification(...args, ui),
    },
    ui,
  };
}

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime));
  return portsByRuntime.get(runtime);
}

export function showNotificationWithRuntime(runtime, ...args) {
  showNotification(...args, getPorts(runtime).policy);
}

export function hideNotificationWithRuntime(runtime, notification) {
  hideNotification(notification, getPorts(runtime).ui);
}

export function addNotificationLogWithRuntime(runtime, ...args) {
  addNotificationLog(...args, getPorts(runtime).ui);
}

export function toggleNotificationCollectionWithRuntime(runtime) {
  toggleNotificationCollection(getPorts(runtime).ui);
}
