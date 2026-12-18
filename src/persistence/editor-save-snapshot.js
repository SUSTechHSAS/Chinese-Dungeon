/** Recent entries retain their instance; current selection is deliberately read live per field. */
export function serializeEditorEntry(ports, readInstance) {
  const isVirtual =
    !(readInstance() instanceof ports.types.物品) && !(readInstance() instanceof ports.types.怪物);
  if (isVirtual)
    return {
      isVirtual: true,
      名称: readInstance().名称,
      类型: readInstance().类型,
      图标: readInstance().图标,
      绘制类型: readInstance().绘制类型,
      类: readInstance().类?.name,
    };
  else if (readInstance() instanceof ports.types.怪物)
    return {
      isVirtual: false,
      图鉴类型: '怪物',
      类名: readInstance().constructor.name,
    };
  else return { isVirtual: false, 图鉴类型: '物品', 类名: readInstance().constructor.name };
}
export function snapshotEditorSave(ports) {
  let 编辑器状态数据 = {};
  if (ports.game.游戏状态 === '地图编辑器') {
    编辑器状态数据 = {
      玩家位置: { x: ports.actor.position.x, y: ports.actor.position.y },
      相机位置: { x: ports.render.当前相机X, y: ports.render.当前相机Y },
      模式: ports.editor.编辑器状态.模式,
      工具栏模式: ports.editor.编辑器工具栏模式,
      当前选中: null,
      笔刷设置: {
        模式: ports.editor.编辑器状态.笔刷模式,
        形状: ports.editor.编辑器状态.笔刷形状,
        半径: ports.editor.编辑器状态.笔刷半径,
      },
      扳手规则集: ports.editor.扳手规则集,
      最近使用列表: ports.editor.编辑器最近使用列表.map((instance) =>
        serializeEditorEntry(ports, () => instance),
      ),
    };
    if (ports.editor.编辑器状态.当前选中)
      编辑器状态数据.当前选中 = serializeEditorEntry(ports, () => ports.editor.编辑器状态.当前选中);
  }
  return 编辑器状态数据;
}
