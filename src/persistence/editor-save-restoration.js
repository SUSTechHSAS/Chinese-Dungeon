export function restoreEditorSave(ports, 存档数据) {
  if (存档数据.编辑器状态数据 && Object.keys(存档数据.编辑器状态数据).length > 0) {
    ports.actor.position.x = 存档数据.编辑器状态数据.玩家位置.x;
    ports.actor.position.y = 存档数据.编辑器状态数据.玩家位置.y;
    ports.render.当前相机X = 存档数据.编辑器状态数据.相机位置.x;
    ports.render.当前相机Y = 存档数据.编辑器状态数据.相机位置.y;
    ports.render.相机目标X = ports.render.当前相机X;
    ports.render.相机目标Y = ports.render.当前相机Y;
    ports.editor.编辑器状态.模式 = 存档数据.编辑器状态数据.模式;
    ports.editor.编辑器工具栏模式 = 存档数据.编辑器状态数据.工具栏模式;

    if (存档数据.编辑器状态数据.笔刷设置) {
      ports.editor.编辑器状态.笔刷模式 = 存档数据.编辑器状态数据.笔刷设置.模式;
      ports.editor.编辑器状态.笔刷形状 = 存档数据.编辑器状态数据.笔刷设置.形状;
      ports.editor.编辑器状态.笔刷半径 = 存档数据.编辑器状态数据.笔刷设置.半径;
    }

    if (存档数据.编辑器状态数据.当前选中) {
      const 选中数据 = 存档数据.编辑器状态数据.当前选中;
      if (选中数据.isVirtual) {
        ports.editor.编辑器状态.当前选中 = 选中数据;
      } else {
        const { items, monsters } = Reflect.apply(ports.effects.getCatalog(ports.actor), undefined, []);
        const 集合 = 选中数据.图鉴类型 === '物品' ? items : monsters;
        const 定义 = 集合.find((def) => def.类.name === 选中数据.类名);
        if (定义) ports.editor.编辑器状态.当前选中 = new 定义.类({});
      }
    }

    ports.editor.扳手规则集 = 存档数据.编辑器状态数据.扳手规则集 || { 1: [], 2: [], 3: [] };
    ports.editor.编辑器最近使用列表 = (存档数据.编辑器状态数据.最近使用列表 || [])
      .map((itemData) => {
        if (itemData.isVirtual) {
          return itemData;
        } else {
          const definition = ports.constructors[itemData.类名];
          return definition ? new definition({ 玩家放置: true }) : null;
        }
      })
      .filter(Boolean);
  }
}
