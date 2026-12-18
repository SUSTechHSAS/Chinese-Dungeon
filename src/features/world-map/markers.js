export function editWorldMapMarker(ports, x, y) {
  const markers = ports.markers.get(ports.state.当前查看楼层) || [];
  const index = markers.findIndex((m) => m.x === x && m.y === y);
  if (index > -1) markers.splice(index, 1);
  else {
    const icon = Reflect.apply(ports.effects.getPrompt(ports.actor), undefined, [
      '输入标记图标 (例如: ❓, 💀, 💰):',
      '⭐',
    ]);
    if (icon) markers.push({ x, y, icon });
  }
  ports.markers.set(ports.state.当前查看楼层, markers);
  Reflect.apply(ports.effects.getToggleMarker(ports.actor), undefined, []);
  Reflect.apply(ports.effects.getDrawMinimap(ports.actor), undefined, []);
}
