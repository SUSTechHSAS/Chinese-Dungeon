export function applyDifficultyPreset(preset, getSettings) {
  const defaults = {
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
    禁用传送菜单: false,
    极限模式: false,
    怪物强度系数: 1.0,
    开启升级奖励: true,
  };

  switch (preset) {
    case '休闲':
      Object.assign(getSettings(), defaults, {
        开启怪物等级: false,
        开启药水增益怪物: false,
        开启巡逻怪物: false,
        开启红蓝砖块谜题: false,
        开启Boss战: false,
        天气系统: '关闭',
        陷阱密度: '稀少',
        物品掉落率: 1.5,
        地牢初始大小: 80,
        初始房间数量: 12,
        剔除死胡同: 0.5,
        怪物强度系数: 0.75,
      });
      break;
    case '标准':
      Object.assign(getSettings(), defaults, {
        怪物强度系数: 1.0,
      });
      break;
    case '挑战':
      Object.assign(getSettings(), defaults, {
        天气系统: '两层一次',
        陷阱密度: '致命',
        物品掉落率: 0.8,
        地牢初始大小: 120,
        初始房间数量: 20,
        剔除死胡同: 0.1,
        禁用传送菜单: true,
        怪物强度系数: 1.1,
      });
      break;
    case '极限':
      Object.assign(getSettings(), defaults, {
        天气系统: '大概率随机',
        陷阱密度: '致命',
        物品掉落率: 0.7,
        地牢初始大小: 130,
        初始房间数量: 25,
        剔除死胡同: 0.05,
        禁用传送菜单: true,
        极限模式: true,
        怪物强度系数: 1.2,
      });
      break;
  }
}
