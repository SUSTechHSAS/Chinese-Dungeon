/** Fresh values for both initial setup and reset; no runtime or browser dependencies. */
export function createPlayerAttributes() {
  return {
    移动步数: 1,
    当前生命值: 100,
    当前能量值: 100,
    攻击加成: 0,
    防御加成: 0,
    掉落倍率: 1,
    透视: false,
    允许移动: 0,
    能挖掘墙壁: false,
    最大生命值加成: 0,
    怪物反伤: false,
    挑战波数增加: 0,
    随机掉落: false,
    初始能量加成: 0,
    耐久消耗减免: 0,
    能量流失: 0,
    商店价格倍率: 1,
    已获得神龛效果: [],
    暴击率: 0,
    闪避率: 0,
    能量自然恢复: 0,
    生命自然恢复: 0,
    视野加成: 0,
    幸运值: 0,
  };
}

export function createEditorState() {
  return {
    当前选中: null,
    模式: '编辑',
    选中实例: null,
    相机速度: 1,
    正在划区: false,
    划区起点: { x: 0, y: 0 },
    上次放置的背景: null,
    笔刷模式: '单个',
    笔刷形状: '圆形',
    笔刷半径: 3,
    正在拖拽: false,
    拖拽对象: null,
    拖拽起始坐标: null,
    拖拽当前坐标: null,
    上次点击时间: 0,
    上次点击格子: null,
    正在拖拽玩家: false,
    玩家拖拽起始屏幕坐标: null,
    玩家拖拽当前屏幕坐标: null,
    玩家拖拽速度CPS: 0,
    玩家拖拽方向: { x: 0, y: 0 },
    玩家拖拽RAF: 0,
    玩家拖拽世界坐标F: null,
    正在复制选区: false,
    复制起点: { x: 0, y: 0 },
  };
}

/** Shared initial/save-fallback game options; difficulty presets intentionally have a different shape. */
export function createCustomGameSettings() {
  return {
    开启怪物等级: true,
    开启药水增益怪物: true,
    开启巡逻怪物: true,
    开启红蓝砖块谜题: true,
    开启Boss战: true,
    天气系统: '三层一次',
    陷阱密度: '普通',
    物品掉落率: 1.0,
    地牢初始大小: 100,
    初始房间数量: 15,
    洞穴开阔度: 55,
    剔除死胡同: 0.2,
    洞穴随机重生: true,
    禁用传送菜单: false,
    极限模式: false,
    怪物强度系数: 1.0,
    开启升级奖励: true,
  };
}
