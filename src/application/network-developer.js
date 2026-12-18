import { DEVELOPER_TOOLS_CAPABILITY } from '../features/debug/network-commands.js';
import { isTitleDeveloperUnlocked } from './title-developer.js';

const installed = new WeakMap();

export function requestNetworkDeveloper(runtime, request) {
  if (request.command === 'enable' || !isTitleDeveloperUnlocked(runtime)) return false;
  if (!runtime.session?.ready || !runtime.session.hasCapability?.(DEVELOPER_TOOLS_CAPABILITY)) {
    runtime.rules.notifications.显示通知.call(
      undefined,
      '服务器尚未就绪或不支持调试工具，请更新服务器后重连。',
      '警告',
    );
    return false;
  }
  return runtime.session.send('playerAction', { type: 'developer', ...request }) !== false;
}

export function prepareNetworkDeveloper(runtime) {
  if (!runtime.events?.on) return;
  let state = installed.get(runtime);
  if (!state) {
    state = { enableOnJoin: false };
    installed.set(runtime, state);
    const updateButton = () => {
      const document = runtime.platform.document;
      const menu = document.getElementById('设置菜单');
      if (!menu) return;
      let button = document.getElementById('联机开发者工具按钮');
      if (!button) {
        button = document.createElement('button');
        button.id = '联机开发者工具按钮';
        button.type = 'button';
        button.addEventListener('click', () => {
          runtime.rules.settings.关闭设置菜单.call(undefined);
          requestNetworkDeveloper(runtime, { command: 'open' });
        });
        menu.appendChild(button);
      }
      button.textContent = '调试工具';
      button.style.display =
        runtime.state.network.联机模式 &&
        isTitleDeveloperUnlocked(runtime) &&
        runtime.state.game.开发者模式 &&
        runtime.session.hasCapability?.(DEVELOPER_TOOLS_CAPABILITY)
          ? ''
          : 'none';
    };
    runtime.events.on('protocol:state', updateButton);
    runtime.events.on('session:disconnected', updateButton);
    runtime.events.on('protocol:synchronized', () => {
      if (state.enableOnJoin) {
        state.enableOnJoin = false;
        if (isTitleDeveloperUnlocked(runtime) && runtime.session.hasCapability?.(DEVELOPER_TOOLS_CAPABILITY))
          runtime.session.send('playerAction', { type: 'developer', command: 'enable' });
      }
    });
    runtime.events.on('protocol:rejected', ({ action, message, code }) => {
      if (action?.type === 'developer')
        runtime.rules.notifications.显示通知.call(undefined, `调试操作未完成：${message ?? code}`, '错误');
    });
    runtime.events.on('session:disconnected', () => {
      state.enableOnJoin = false;
    });
  }
  if (!runtime.state.network.联机模式 && isTitleDeveloperUnlocked(runtime)) state.enableOnJoin = true;
}
