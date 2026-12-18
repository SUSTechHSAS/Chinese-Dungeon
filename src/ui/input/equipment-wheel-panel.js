const INTERACTION_GAME_STATES = new Set(['游戏中', '编辑器游玩', '图鉴']);
const WHEEL_GAME_STATES = new Set(['游戏中', '编辑器游玩', '图鉴', '地图编辑器']);

export function createEquipmentWheelElementPorts(getDocument) {
  return {
    getElementById: (id) => getDocument().getElementById(id),
  };
}

function isBlocked(ports, allowedStates) {
  return ports.actor.attributes.允许移动 > 0 || ports.ui.deathShown || !allowedStates.has(ports.gameState);
}

/** Bind the middle-button interaction gate over explicit actor and UI ports. */
export function bindEquipmentMiddleClick(ports) {
  ports.on(ports.canvas, 'mousedown', (event) => {
    if (event.button !== 1) return;
    if (isBlocked(ports, INTERACTION_GAME_STATES)) return;
    event.preventDefault();
    Reflect.apply(ports.effects.interact, undefined, [ports.actor]);
  });
}

/** Bind camera/editor wheel behavior without reading runtime state directly. */
export function bindEquipmentWheel(ports) {
  ports.on(
    ports.canvas,
    'wheel',
    (event) => {
      if (isBlocked(ports, WHEEL_GAME_STATES)) return;

      if (ports.gameState === '地图编辑器') {
        event.preventDefault();

        if (ports.editorState.笔刷模式 === '笔刷') {
          const sizeSlider = ports.getElementById('笔刷尺寸滑块');
          if (sizeSlider) {
            let newValue = parseInt(sizeSlider.value) - Math.sign(event.deltaY);
            const min = parseInt(sizeSlider.min);
            const max = parseInt(sizeSlider.max);
            newValue = Math.max(min, Math.min(newValue, max));
            sizeSlider.value = newValue;
            sizeSlider.dispatchEvent(new ports.Event('input'));
          }
        } else {
          event.preventDefault();
          const sizeSlider = ports.getElementById('相机视野滑块');
          if (sizeSlider) {
            let newValue = parseInt(sizeSlider.value) + Math.sign(event.deltaY);
            const min = parseInt(sizeSlider.min);
            const max = parseInt(sizeSlider.max);
            newValue = Math.max(min, Math.min(newValue, max));

            sizeSlider.value = newValue;
            sizeSlider.dispatchEvent(new ports.Event('input'));
            ports.render.cameraSize = newValue;
            Reflect.apply(ports.effects.initializeCanvas, undefined, []);
            Reflect.apply(ports.effects.updateViewport, undefined, []);
            Reflect.apply(ports.effects.draw, undefined, []);
          }
        }
        return;
      }
    },
    { passive: false },
  );
}
