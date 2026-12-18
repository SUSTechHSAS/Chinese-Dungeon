/** World-only detector event dispatch. */

function switchForDetector(detector, ports, eventType, eventPosition) {
  const { x, y } = detector;
  const detectedEvent = detector.自定义数据.get('侦测事件');
  const detectionRange = detector.自定义数据.get('侦测范围');
  if (detectedEvent !== eventType) return;

  const distance = Math.abs(x - eventPosition.x) + Math.abs(y - eventPosition.y);
  if (distance > detectionRange) return;

  const switchFamily = detector.自定义数据.get('切换开关');
  if (switchFamily === '红蓝') {
    const currentState = ports.world.getSwitchState('redBlue');
    ports.world.setSwitchState('redBlue', currentState === '红' ? '蓝' : '红');
    ports.notifications.addLog(
      `侦测器 (${x},${y}) 触发，切换为 ${ports.world.getSwitchState('redBlue')} 状态！`,
      '信息',
    );
  } else if (switchFamily === '绿紫') {
    const currentState = ports.world.getSwitchState('greenPurple');
    ports.world.setSwitchState('greenPurple', currentState === '绿' ? '紫' : '绿');
    ports.notifications.addLog(
      `侦测器 (${x},${y}) 触发，切换为 ${ports.world.getSwitchState('greenPurple')} 状态！`,
      '信息',
    );
  }
}

/** Scan timers in insertion order and toggle every matching detector. */
export function triggerGameEvent(eventType, eventPosition, ports) {
  ports.world.timers.forEach((timer) => {
    if (timer instanceof ports.types.detector) switchForDetector(timer, ports, eventType, eventPosition);
  });
}
