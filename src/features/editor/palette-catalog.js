function toolDefinitions(ports) {
  return [
    { 名称: '手形/编辑', 类型: '工具', 图标: ports.icons.手形 },
    { 名称: '删除工具', 类型: '工具', 图标: ports.icons.删除 },
    { 名称: '房间工具', 类型: '工具', 图标: ports.icons.房间工具 },
    { 名称: '复制工具', 类型: '工具', 图标: ports.icons.复制工具 },
    { 名称: '房间编辑工具', 类型: '工具', 图标: ports.icons.房间编辑 },
    { 名称: '扳手', 类型: '工具', 图标: ports.icons.扳手 },
    { 名称: '去皮器', 类型: '工具', 图标: ports.icons.去皮器 },
  ];
}

/** Environment tools intentionally have no 绘制类型; they are not room-floor aliases. */
function terrainDefinitions(ports) {
  return [
    { 名称: '房间地板', 类型: '背景', 绘制类型: ports.data.单元格类型.房间, 图标: ports.icons.地板 },
    { 名称: '走廊', 类型: '背景', 绘制类型: ports.data.单元格类型.走廊, 图标: ports.icons.走廊 },
    { 名称: '墙壁', 类型: '背景', 绘制类型: ports.data.单元格类型.墙壁, 图标: ports.icons.墙壁 },
    { 名称: '门', 类型: '背景', 绘制类型: ports.data.单元格类型.门, 图标: ports.icons.门 },
    { 名称: '上锁的门', 类型: '背景', 绘制类型: ports.data.单元格类型.上锁的门, 图标: ports.icons.锁 },
    { 名称: '水', 类型: '背景', 绘制环境: ports.data.环境类型.水, 图标: ports.icons.泉水 },
    { 名称: '血水', 类型: '背景', 绘制环境: ports.data.环境类型.血水, 图标: ports.icons.泉水 },
    { 名称: '岩浆', 类型: '背景', 绘制环境: ports.data.环境类型.岩浆, 图标: ports.icons.岩浆 },
    { 名称: '草地', 类型: '背景', 绘制环境: ports.data.环境类型.草地, 图标: ports.icons.种子 },
    { 名称: '冰', 类型: '背景', 绘制环境: ports.data.环境类型.冰, 图标: ports.icons.冰冻怪物 },
    { 名称: '血冰', 类型: '背景', 绘制环境: ports.data.环境类型.血冰, 图标: ports.icons.冰冻怪物 },
  ];
}

function mechanismDefinitions(ports) {
  return [
    { 名称: '卷轴滚动墙', 类型: '物品', 图标: ports.icons.卷轴滚动墙, 类: ports.types.卷轴滚动墙 },
    { 名称: '垃圾桶', 类型: '物品', 类: ports.types.垃圾桶, 图标: ports.icons.垃圾桶 },
    { 名称: '刷怪笼', 类型: '物品', 类: ports.types.刷怪笼, 图标: ports.icons.刷怪笼 },
    { 名称: '传送带', 类型: '物品', 类: ports.types.传送带, 图标: ports.icons.传送带 },
    { 名称: '红蓝开关', 类型: '物品', 类: ports.types.红蓝开关, 图标: ports.icons.红蓝开关 },
    { 名称: '红砖块', 类型: '物品', 类: ports.types.红砖块, 图标: ports.icons.红砖块 },
    { 名称: '蓝砖块', 类型: '物品', 类: ports.types.蓝砖块, 图标: ports.icons.蓝砖块 },
    { 名称: '绿紫开关', 类型: '物品', 类: ports.types.绿紫开关, 图标: ports.icons.绿紫开关 },
    { 名称: '绿砖块', 类型: '物品', 类: ports.types.绿砖块, 图标: ports.icons.绿砖块 },
    { 名称: '紫砖块', 类型: '物品', 类: ports.types.紫砖块, 图标: ports.icons.紫砖块 },
    { 名称: '压感开关', 类型: '物品', 类: ports.types.压感开关, 图标: ports.icons.压感开关 },
    { 名称: '开关脉冲器', 类型: '物品', 图标: ports.icons.开关脉冲器, 类: ports.types.开关脉冲器 },
    { 名称: '侦测器', 类型: '物品', 类: ports.types.侦测器, 图标: ports.icons.侦测器 },
    { 名称: '发生器', 类型: '物品', 类: ports.types.发生器, 图标: ports.icons.发生器 },
  ];
}

function worldItemDefinitions(ports) {
  return [
    { 名称: '钥匙', 类型: '物品', 类: ports.types.钥匙, 默认配置: { 地牢层数: -1, 对应门ID: -1 } },
    { 名称: '配方卷轴', 类型: '物品', 类: ports.types.配方卷轴, 图标: ports.icons.卷轴 },
    { 名称: '胜利旗帜', 类型: '物品', 图标: ports.icons.旗帜, 类: ports.types.旗帜 },
    { 名称: '告示牌', 类型: '物品', 图标: ports.icons.告示牌, 类: ports.types.告示牌 },
    { 名称: '文本展示框', 类型: '物品', 类: ports.types.文本展示框, 图标: 'T' },
    { 名称: '箭头', 类型: '物品', 图标: ports.icons.箭头N, 类: ports.types.箭头 },
    { 名称: '存档点', 类型: '物品', 图标: ports.icons.存档点, 类: ports.types.存档点 },
    { 名称: '传送门', 类型: '物品', 图标: ports.icons.传送门, 类: ports.types.传送门 },
    { 名称: '沉浸式传送门', 类型: '物品', 类: ports.types.沉浸式传送门, 图标: ports.icons.沉浸式传送门 },
    {
      名称: '药水弹',
      类型: '物品',
      类: ports.types.药水弹,
      图标: ports.icons.炸弹,
      默认配置: {
        药水名称: '治疗药水',
        药水效果: '治疗',
        药水颜色: '#ff0000',
        药水图标: '治',
        药水持续: 5,
        药水强度: 2,
      },
    },
  ];
}

export function createEditorPaletteSections(ports) {
  const { items, monsters } = Reflect.apply(ports.effects.getDefinitions(ports.actor), undefined, []);
  const sections = { 工具: [], 背景: [], 物品: [], 怪物: [] };
  const definitions = [
    ...toolDefinitions(ports),
    ...terrainDefinitions(ports),
    ...mechanismDefinitions(ports),
    ...worldItemDefinitions(ports),
  ];
  sections.工具.push(...definitions.filter((definition) => definition.类型 === '工具'));
  sections.背景.push(...definitions.filter((definition) => definition.类型 === '背景'));
  sections.物品.push(...definitions.filter((definition) => definition.类型 === '物品'));
  sections.物品.push(
    ...items.filter((item) => item.类.name !== '隐形虫洞陷阱' && item.类.name !== '配方卷轴'),
  );
  sections.怪物.push(...monsters);
  sections.怪物.push(
    { 类: ports.types.巡逻怪物 },
    { 类: ports.types.同步怪物 },
    { 类: ports.types.水怪, 图标: ports.icons.水怪 },
  );
  return sections;
}

/** Construct before name deduplication: constructors and scroll unlocks are observable work. */
export function materializeEditorPaletteEntry(ports, definition, section, addedNames) {
  let instance, name;
  let isVirtual = false;
  if (definition.类型 === '背景' || definition.类型 === '工具') {
    instance = {
      名称: definition.名称,
      图标: definition.图标,
      品质: 1,
      颜色索引: 5,
      获取名称: () => definition.名称,
      显示图标: definition.图标,
      类型: section,
      绘制类型: definition.绘制类型,
      绘制环境: definition.绘制环境,
      类: definition.类,
    };
    name = definition.名称;
    isVirtual = true;
  } else if (section === '怪物') {
    instance = new definition.类({ 玩家放置: true });
    name = instance.类型;
    instance.名称 = name;
  } else {
    const Item = definition.类 || definition;
    const config = definition.默认配置 || {};
    instance = new Item(config);
    name = instance.名称;
    instance.堆叠数量 = 1;
    if (instance instanceof ports.types.卷轴类) instance.自定义数据.set('已解锁', true);
  }
  if (!name || addedNames.has(name)) return null;
  addedNames.add(name);
  if (isVirtual && definition.类) {
    instance = new definition.类({});
    isVirtual = false;
  }
  return { instance, isVirtual };
}
