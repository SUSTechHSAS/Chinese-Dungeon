/** Adapt HUD component UI types to the current runtime's live browser and rules. */
import { createHudChildElement, getHudElement } from '../ui/hud/elements.js';
import {
  createHudContainerType,
  createHudProgressType,
  createHudTextType,
} from '../ui/hud/component-types.js';

export function createHudComponentPorts(runtime) {
  return {
    now() {
      const DateConstructor = runtime.platform.window.Date;
      return Reflect.apply(DateConstructor.now, DateConstructor, []);
    },
    getRandom() {
      return runtime.state.game.prng;
    },
    getLegacyReceiver() {
      return runtime.compat.thisValue(undefined);
    },
    createElement(tag) {
      return createHudChildElement(runtime.platform.document, tag);
    },
    getHudElement() {
      return getHudElement(runtime.platform.document);
    },
    getIconHTML(icon) {
      const getIconHTML = runtime.rules.icons.getIconHTML;
      return Reflect.apply(getIconHTML, runtime.compat.thisValue(undefined), [icon]);
    },
    show() {
      const showHud = runtime.rules.input.触发HUD显示;
      return Reflect.apply(showHud, runtime.compat.thisValue(undefined), []);
    },
  };
}

export function createHudContainerTypeWithRuntime(runtime) {
  if (runtime.headless === true) {
    // Keep HUD type/instance lifecycles, without browser nodes or game-PRNG presentation IDs.
    return class 界面元素基类 {
      constructor() {
        this.容器元素 = null;
      }

      销毁() {
        this.容器元素 = null;
      }

      更新() {
        throw new Error('必须实现更新方法');
      }
    };
  }
  return createHudContainerType(createHudComponentPorts(runtime));
}

export function createHudTextTypeWithRuntime(runtime) {
  if (runtime.headless === true) {
    return class 文本元素 extends runtime.types.界面元素基类 {
      constructor(configuration) {
        super();
        this.图标元素 = null;
        this.文本元素 = null;
        this.初始化(configuration);
      }

      初始化() {}

      更新() {}
    };
  }
  return createHudTextType(runtime.types.界面元素基类, createHudComponentPorts(runtime));
}

export function createHudProgressTypeWithRuntime(runtime) {
  if (runtime.headless === true) {
    return class 进度条元素 extends runtime.types.界面元素基类 {
      constructor(configuration) {
        super();
        this.进度条元素 = null;
        this.标签元素 = null;
        this.初始化(configuration);
      }

      初始化() {}

      更新() {}
    };
  }
  return createHudProgressType(runtime.types.界面元素基类, createHudComponentPorts(runtime));
}

export function createHudTextElementWithRuntime(runtime, content) {
  return new runtime.types.文本元素({ 内容: content });
}

export function getHudKillCountContentWithRuntime(runtime) {
  return `已击杀怪物：${runtime.state.world.已击杀怪物数}`;
}
