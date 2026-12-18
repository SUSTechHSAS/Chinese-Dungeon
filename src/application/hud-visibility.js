import { hideHud, toggleHudMode } from '../features/rendering/hud-visibility.js';

function createVisibilityPorts(runtime) {
  return {
    state: {
      getHudMode: () => runtime.state.ui.hud模式,
      setHudMode: (value) => {
        runtime.state.ui.hud模式 = value;
      },
      getIconMap: () => runtime.state.render.图标映射,
    },
    dom: {
      getHud: () => runtime.platform.document.querySelector('.hud'),
      getToggleButton: () => runtime.platform.document.getElementById('hudToggle'),
    },
    actions: {
      hideHud: () => runtime.rules.input.隐藏HUD.call(void 0),
    },
  };
}

function showHudInDefaultMode(runtime) {
  if (runtime.state.world.显示HUD计时器)
    runtime.platform.clearTimeout.call(void 0, runtime.state.world.显示HUD计时器);
  runtime.platform.document.querySelector('.hud').classList.add('可见');
  runtime.state.world.显示HUD计时器 = runtime.platform.setTimeout.call(
    void 0,
    () => {
      runtime.rules.input.隐藏HUD.call(void 0);
    },
    700,
  );
}

export function showHudWithRuntime(runtime) {
  if (runtime.state.ui.hud模式 === '常隐') return;
  if (runtime.state.ui.hud模式 === '默认') {
    showHudInDefaultMode(runtime);
  } else {
    runtime.platform.document.querySelector('.hud').classList.add('可见');
  }
}

export function hideHudWithRuntime(runtime) {
  return hideHud(createVisibilityPorts(runtime));
}

export function toggleHudModeWithRuntime(runtime) {
  return toggleHudMode(createVisibilityPorts(runtime));
}

export function triggerHudDisplayWithRuntime(runtime) {
  if (runtime.state.ui.hud模式 === '默认') {
    showHudInDefaultMode(runtime);
  }
}
