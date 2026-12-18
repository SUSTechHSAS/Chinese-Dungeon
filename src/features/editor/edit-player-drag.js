export const editorPlayerDragDefaults = Object.freeze({
  deadZonePixels: 6,
  speedDistanceDivisor: 5,
  cellSpeedScale: 50,
  maxFrameSeconds: 0.05,
});

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function renderEditorView(ports) {
  Reflect.apply(ports.effects.getMinimap(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getRender(ports.actor), undefined, []);
}

export function followEditorActor(ports) {
  Reflect.apply(ports.effects.getUpdateCamera(ports.actor), undefined, []);
  renderEditorView(ports);
}

export function cancelEditorPlayerFrame(ports) {
  if (ports.editor.玩家拖拽RAF) {
    Reflect.apply(ports.effects.getCancelFrame(ports.actor), undefined, [ports.editor.玩家拖拽RAF]);
    ports.editor.玩家拖拽RAF = 0;
  }
}

function updatePlayerDragPosition(ports, dt) {
  const start = ports.editor.玩家拖拽起始屏幕坐标;
  const current = ports.editor.玩家拖拽当前屏幕坐标 || start;
  const dx = current.x - start.x;
  const dy = current.y - start.y;
  const length = Math.hypot(dx, dy);
  let dirX = 0,
    dirY = 0;
  if (length > 0) {
    dirX = dx / length;
    dirY = dy / length;
  }
  ports.editor.玩家拖拽方向.x = dirX;
  ports.editor.玩家拖拽方向.y = dirY;
  const speed = ports.editor.玩家拖拽速度CPS;
  const velocityX = dirX * speed;
  const velocityY = dirY * speed;
  ports.editor.玩家拖拽世界坐标F.x = clamp(
    ports.editor.玩家拖拽世界坐标F.x + velocityX * dt,
    0,
    ports.world.地牢大小 - 1,
  );
  ports.editor.玩家拖拽世界坐标F.y = clamp(
    ports.editor.玩家拖拽世界坐标F.y + velocityY * dt,
    0,
    ports.world.地牢大小 - 1,
  );
  const x = Math.round(ports.editor.玩家拖拽世界坐标F.x);
  const y = Math.round(ports.editor.玩家拖拽世界坐标F.y);
  if (x !== ports.actor.position.x || y !== ports.actor.position.y) {
    // Presentation belongs to the supplied actor, not to a newly added global player field.
    Reflect.apply(ports.effects.getSetPlayerAnimation(ports.actor), undefined, [
      {
        正在动画: true,
        旧逻辑X: ports.actor.position.x,
        旧逻辑Y: ports.actor.position.y,
        目标逻辑X: x,
        目标逻辑Y: y,
        视觉X: ports.actor.position.x,
        视觉Y: ports.actor.position.y,
        动画开始时间: Reflect.apply(ports.effects.getNow(ports.actor), undefined, []),
      },
    ]);
    ports.actor.position.x = x;
    ports.actor.position.y = y;
    followEditorActor(ports);
  }
}

/** Each drag owns its clock; frame callbacks keep reading the actor, world and editor live. */
export function maintainEditorPlayerDrag(ports) {
  if (ports.editor.玩家拖拽RAF) return;
  ports.editor.玩家拖拽世界坐标F = { x: ports.actor.position.x, y: ports.actor.position.y };
  let last = Reflect.apply(ports.effects.getFrameNow(ports.actor), undefined, []);
  function step(time) {
    if (!ports.editor.正在拖拽玩家) {
      ports.editor.玩家拖拽RAF = 0;
      return;
    }
    const dt = Math.min(editorPlayerDragDefaults.maxFrameSeconds, (time - last) / 1000);
    last = time;
    updatePlayerDragPosition(ports, dt);
    ports.editor.玩家拖拽RAF = Reflect.apply(ports.effects.getRequestFrame(ports.actor), undefined, [step]);
  }
  ports.editor.玩家拖拽RAF = Reflect.apply(ports.effects.getRequestFrame(ports.actor), undefined, [step]);
}

export function startEditorPlayerDrag(ports, clientX, clientY) {
  ports.editor.正在拖拽玩家 = true;
  ports.editor.玩家拖拽起始屏幕坐标 = { x: clientX, y: clientY };
  ports.editor.玩家拖拽当前屏幕坐标 = { x: clientX, y: clientY };
  ports.editor.玩家拖拽速度已锁定 = false;
  ports.editor.玩家拖拽速度CPS = 0;
  ports.editor.玩家拖拽方向 = { x: 0, y: 0 };
  maintainEditorPlayerDrag(ports);
}

export function moveEditorPlayerDrag(ports, clientX, clientY) {
  ports.editor.玩家拖拽当前屏幕坐标 = { x: clientX, y: clientY };
  const start = ports.editor.玩家拖拽起始屏幕坐标;
  const distance = Math.hypot(clientX - start.x, clientY - start.y);
  const speed =
    distance < editorPlayerDragDefaults.deadZonePixels
      ? 0
      : Math.min(
          (editorPlayerDragDefaults.cellSpeedScale * ports.cellSize) / ports.movementSpeed,
          distance / editorPlayerDragDefaults.speedDistanceDivisor,
        );
  ports.editor.玩家拖拽速度CPS = speed;
}

export function finishEditorPlayerDrag(ports) {
  ports.editor.正在拖拽玩家 = false;
  ports.editor.玩家拖拽起始屏幕坐标 = null;
  ports.editor.玩家拖拽当前屏幕坐标 = null;
  ports.editor.玩家拖拽速度CPS = 0;
  ports.editor.玩家拖拽速度已锁定 = false;
  ports.editor.玩家拖拽方向 = { x: 0, y: 0 };
  ports.editor.玩家拖拽世界坐标F = null;
  cancelEditorPlayerFrame(ports);
  followEditorActor(ports);
}
