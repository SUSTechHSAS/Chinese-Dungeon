import {
  bindEquipmentMiddleClick,
  bindEquipmentWheel,
  createEquipmentWheelElementPorts,
} from '../ui/input/equipment-wheel-panel.js';
import { getLocalActor } from './actor-directory.js';

const portsByRuntime = new WeakMap();

function requireLocalActor(runtime, actor) {
  if (actor == null) throw new TypeError('Equipment wheel requires an explicit actor');
  if (actor !== getLocalActor(runtime)) {
    throw new TypeError('Equipment wheel only has the existing local-player capability');
  }
  return actor;
}

function createPorts(runtime, actor) {
  function assertActor(target) {
    if (target !== actor) throw new TypeError('Equipment wheel capability received a foreign actor');
  }

  return {
    actor,
    get canvas() {
      return runtime.view.canvas;
    },
    on(target, type, listener, options) {
      return runtime.dom.on(target, type, listener, options);
    },
    get gameState() {
      return runtime.state.game.游戏状态;
    },
    ui: {
      get deathShown() {
        return runtime.state.ui.死亡界面已显示;
      },
    },
    editorState: {
      get 笔刷模式() {
        return runtime.state.editor.编辑器状态.笔刷模式;
      },
    },
    render: {
      get cameraSize() {
        return runtime.state.render.相机显示边长;
      },
      set cameraSize(value) {
        runtime.state.render.相机显示边长 = value;
      },
    },
    ...createEquipmentWheelElementPorts(() => runtime.platform.document),
    get Event() {
      return runtime.platform.Event;
    },
    effects: {
      get interact() {
        const interaction = runtime.rules.interaction.尝试互动;
        return (selectedActor) => {
          assertActor(selectedActor);
          return Reflect.apply(interaction, undefined, [selectedActor]);
        };
      },
      get initializeCanvas() {
        return runtime.rules.canvas.初始化canvas;
      },
      get updateViewport() {
        return runtime.rules.camera.更新视口;
      },
      get draw() {
        return runtime.rules.renderer.绘制;
      },
    },
    assertActor,
  };
}

function getPorts(runtime, actor) {
  const localActor = requireLocalActor(runtime, actor);
  if (!portsByRuntime.has(runtime)) portsByRuntime.set(runtime, createPorts(runtime, localActor));
  return portsByRuntime.get(runtime);
}

export function bindEquipmentMiddleClickWithRuntime(runtime, actor) {
  return bindEquipmentMiddleClick(getPorts(runtime, actor));
}

export function bindEquipmentWheelWithRuntime(runtime, actor) {
  return bindEquipmentWheel(getPorts(runtime, actor));
}

export function bindEquipmentMiddleClickForRuntime(runtime) {
  return bindEquipmentMiddleClickWithRuntime(runtime, getLocalActor(runtime));
}

export function bindEquipmentWheelForRuntime(runtime) {
  return bindEquipmentWheelWithRuntime(runtime, getLocalActor(runtime));
}
