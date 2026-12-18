export function presentImportedEditor(ports) {
  ports.document.body.classList.add('地图编辑器模式');
  ports.document.body.classList.remove('游戏进行中', '编辑器游玩模式');
}

/** Browser download belongs to presentation; export owns the map/save policy. */
export function downloadEditorMap(ports) {
  const serialized = Reflect.apply(ports.effects.getExportMap(ports.actor), undefined, []);
  if (!serialized) {
    Reflect.apply(ports.effects.getNotify(ports.actor), undefined, ['导出地图失败！', '错误']);
    return;
  }
  const blob = new ports.Blob([serialized], { type: 'application/json' });
  const url = ports.URL.createObjectURL(blob);
  const link = ports.document.createElement('a');
  link.href = url;
  const timestamp = new Date(ports.now()).toISOString().replace(/[:.]/g, '-');
  link.download = `自定义地图_${timestamp}.json`;
  ports.document.body.appendChild(link);
  link.click();
  ports.document.body.removeChild(link);
  ports.URL.revokeObjectURL(url);
  Reflect.apply(ports.effects.getNotify(ports.actor), undefined, ['地图已导出!', '成功']);
}
