import { getLocalActor } from './actor-directory.js';
import { acquireNetworkModalInput } from './network-modal-input.js';
import { hasNativePlayerAuthority, onNetworkPlayerInputRetired } from './network-player-lifecycle.js';
import { restoreGameSurfaceFocus } from '../ui/input/game-focus.js';

/** Native inventory visibility owns client input only. Full same-floor hydration replaces the
 * attribute mirror, not this UI lease; a closed/dying/departed view cannot lend it to another one. */
export function createInventoryPanelInput(runtime, view) {
  const scope = { entry: null, surface: null, disposed: false, releasedKeys: new Set() };
  const native = () => runtime.state.network?.联机模式 === true && hasNativePlayerAuthority(runtime);
  const alive = () =>
    !runtime.state.ui.死亡界面已显示 &&
    !['死亡界面', '胜利', '主菜单'].includes(runtime.state.game.游戏状态) &&
    getLocalActor(runtime).attributes.当前生命值 > 0;
  const sameOwner = (entry) =>
    !scope.disposed &&
    scope.entry === entry &&
    entry.session === runtime.session &&
    entry.state === runtime.state &&
    entry.ui === runtime.state.ui &&
    entry.actor === getLocalActor(runtime) &&
    entry.floor === runtime.state.world.当前层数;
  const current = (entry) => sameOwner(entry) && native() && alive() && entry.input?.current();
  const warn = (error) => runtime.platform.console?.warn?.('联机背包界面清理失败', error);
  function retire(entry, { hide = false, focus = false } = {}) {
    if (scope.entry !== entry) return false;
    const canFocus = focus && current(entry) && entry.input.canFocus();
    scope.entry = null;
    try {
      if (hide && entry.state === runtime.state && entry.ui === runtime.state.ui) {
        entry.ui.界面可见性.背包 = false;
        view.setPanelVisible(entry.panel, false);
        view.hideFusionWindow(entry.fusionWindow);
        view.removeFusionVisibleClass(entry.fusionWindow);
        view.clearActiveEntries();
        view.hideTooltip();
      }
    } catch (error) {
      warn(error);
    } finally {
      entry.input?.release();
    }
    if (canFocus) {
      try {
        if (!restoreGameSurfaceFocus(runtime.platform.document, entry.panel))
          restoreGameSurfaceFocus(runtime.platform.document, entry.fusionWindow);
      } catch (error) {
        warn(error);
      }
    }
    return true;
  }
  function open(actor, panel, fusionWindow) {
    if (scope.entry) retire(scope.entry);
    const entry = {
      actor,
      panel,
      fusionWindow,
      session: runtime.session,
      state: runtime.state,
      ui: runtime.state.ui,
      floor: runtime.state.world.当前层数,
      phase: 'opening',
      input: null,
    };
    scope.entry = entry;
    let input;
    try {
      input = acquireNetworkModalInput(runtime);
      if (!sameOwner(entry) || !input) {
        input?.release();
        if (scope.entry === entry) retire(entry);
        return false;
      }
      entry.input = input;
      return true;
    } catch (error) {
      if (scope.entry === entry) retire(entry);
      input?.release();
      throw error;
    }
  }
  function inspect() {
    const entry = scope.entry;
    if (entry) {
      if (!sameOwner(entry) || !native() || !alive() || (entry.input && !entry.input.current()))
        retire(entry, { hide: true });
      else if (entry.phase === 'open' && !view.isVisible(entry.panel)) retire(entry);
      return;
    }
    // A local panel can already be open when the first native bundle replaces its old lock.
    // Adopt the visible surface without incrementing/decrementing the newly authoritative mirror.
    if (
      !scope.disposed &&
      native() &&
      alive() &&
      scope.surface &&
      scope.surface.state === runtime.state &&
      runtime.state.ui.界面可见性.背包 &&
      view.isVisible(scope.surface.panel)
    ) {
      if (open(getLocalActor(runtime), scope.surface.panel, scope.surface.fusionWindow))
        scope.entry.phase = 'open';
    }
  }
  const off = [onNetworkPlayerInputRetired(runtime, inspect)];
  for (const event of ['protocol:reset', 'session:connecting', 'session:disconnected']) {
    const stop = runtime.events?.on?.(event, () => {
      if (scope.entry) {
        retire(scope.entry, { hide: true });
        scope.surface = null;
      } else if (scope.surface?.state !== runtime.state) scope.surface = null;
      scope.releasedKeys.clear();
    });
    if (typeof stop === 'function') off.push(stop);
  }
  for (const event of ['protocol:state', 'protocol:synchronized']) {
    const stop = runtime.events?.on?.(event, inspect);
    if (typeof stop === 'function') off.push(stop);
  }
  const editable = (node) =>
    ['input', 'textarea', 'select'].includes(node?.tagName?.toLowerCase()) || node?.isContentEditable;
  const document = runtime.platform.document;
  const closeKey = (event) => {
    const key = event.key?.toLowerCase();
    if (!key || !native() || event.ctrlKey || event.metaKey || event.altKey) return;
    if (scope.releasedKeys.has(key)) {
      if (event.repeat) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      scope.releasedKeys.delete(key);
    }
    const entry = scope.entry;
    if (!entry || !current(entry) || !entry.input.canFocus() || event.defaultPrevented) return;
    const backpackKey = (runtime.state.game.游戏设置.热键绑定.背包 || 'e').toLowerCase();
    if (key !== 'escape' && key !== backpackKey) return;
    if (key !== 'escape' && (editable(event.target) || editable(document.activeElement))) return;
    const foreignModal = (node) => {
      const modal = node?.closest?.('[role="dialog"], [aria-modal="true"]');
      return modal && !entry.panel.contains(modal) && !entry.fusionWindow.contains(modal);
    };
    if (foreignModal(event.target) || foreignModal(document.activeElement)) return;
    if (
      document.getElementById('设置窗口遮罩')?.classList.contains('显示') ||
      document.getElementById('设置菜单')?.classList.contains('显示') ||
      document.getElementById('编辑器属性面板遮罩')?.style.display === 'block'
    )
      return;
    event.preventDefault();
    event.stopPropagation();
    scope.releasedKeys.add(key);
    runtime.rules.inventory.切换背包显示.call(void 0);
  };
  const releaseKey = (event) => scope.releasedKeys.delete(event.key?.toLowerCase());
  if (typeof document?.addEventListener === 'function') {
    const bind = (event, handler) => {
      document.addEventListener(event, handler, { capture: true });
      off.push(() => document.removeEventListener(event, handler, { capture: true }));
    };
    bind('keydown', closeKey);
    bind('keyup', releaseKey);
  }
  runtime.onDispose?.(() => {
    scope.disposed = true;
    if (scope.entry) retire(scope.entry, { hide: true });
    for (const stop of off) stop();
    scope.surface = null;
    scope.releasedKeys.clear();
  });
  return {
    prepare(actor, visible, panel, fusionWindow) {
      scope.surface = { panel, fusionWindow, state: runtime.state };
      if (!native()) return undefined;
      if (scope.disposed || (visible && !alive())) return false;
      if (visible) return open(actor, panel, fusionWindow);
      if (scope.entry) scope.entry.phase = 'closing';
      return true;
    },
    settle(actor, visible) {
      const entry = scope.entry;
      if (!entry || entry.actor !== actor) return;
      if (visible) entry.phase = 'open';
      else retire(entry, { focus: true });
    },
    cancel(actor) {
      if (scope.entry?.actor === actor) retire(scope.entry, { hide: true });
    },
    requestAnimationFrame(callback) {
      if (!native()) return runtime.platform.requestAnimationFrame.call(void 0, callback);
      const entry = scope.entry;
      return runtime.platform.requestAnimationFrame.call(void 0, () => {
        if (entry && current(entry) && entry.phase === 'open' && view.isVisible(entry.panel)) callback();
      });
    },
  };
}
