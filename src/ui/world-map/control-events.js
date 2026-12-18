export function createWorldMapControlElementPorts(getDocument) {
  return {
    getElement: (id) => getDocument().getElementById(id),
  };
}

function bindCapturedClick(ports, elementId, ruleName) {
  ports.on(ports.getElement(elementId), 'click', ports.getRule(ruleName));
}

function bindDynamicClick(ports, elementId, ruleName, args) {
  ports.on(ports.getElement(elementId), 'click', () => {
    ports.invoke(ports.getRule(ruleName), args);
  });
}

export function bindWorldMapControl(ports, control) {
  switch (control) {
    case 'open':
      bindCapturedClick(ports, '小地图容器', '打开大地图');
      break;
    case 'close':
      bindCapturedClick(ports, '关闭大地图按钮', '关闭大地图');
      break;
    case 'zoomIn':
      bindDynamicClick(ports, '大地图缩放放大按钮', '调整大地图缩放', [1.2]);
      break;
    case 'zoomOut':
      bindDynamicClick(ports, '大地图缩放缩小按钮', '调整大地图缩放', [1 / 1.2]);
      break;
    case 'center':
      bindDynamicClick(ports, '大地图居中按钮', '居中大地图', [true]);
      break;
    case 'previousFloor':
      bindDynamicClick(ports, '大地图上一层按钮', '切换大地图楼层', [-1]);
      break;
    case 'nextFloor':
      bindDynamicClick(ports, '大地图下一层按钮', '切换大地图楼层', [1]);
      break;
    case 'marker':
      bindCapturedClick(ports, '大地图标记模式按钮', '切换大地图标记模式');
      break;
    case 'teleport':
      bindCapturedClick(ports, '大地图传送按钮', '切换大地图传送模式');
      break;
    default:
      throw new TypeError(`Unknown world-map control: ${control}`);
  }
}
