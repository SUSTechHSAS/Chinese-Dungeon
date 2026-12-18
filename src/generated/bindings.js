// Legacy names retain identity; paths express current responsibility.
export const bindings = [
  {
    name: 'canvas',
    path: ['view', 'canvas'],
    kind: 'const',
  },
  {
    name: 'ctx',
    path: ['view', 'ctx'],
    kind: 'const',
  },
  {
    name: '创意工坊已启用',
    path: ['state', 'game', '创意工坊已启用'],
    kind: 'let',
  },
  {
    name: '初始化创意工坊',
    path: ['rules', 'foundation', '初始化创意工坊'],
    kind: 'function',
  },
  {
    name: '单元格大小',
    path: ['state', 'game', '单元格大小'],
    kind: 'let',
  },
  {
    name: '已初始化',
    path: ['state', 'game', '已初始化'],
    kind: 'let',
  },
  {
    name: '画布宽度',
    path: ['state', 'render', '画布宽度'],
    kind: 'let',
  },
  {
    name: '画布高度',
    path: ['state', 'render', '画布高度'],
    kind: 'let',
  },
  {
    name: '房间尺寸范围',
    path: ['data', '房间尺寸范围'],
    kind: 'const',
  },
  {
    name: '最大房间数',
    path: ['state', 'world', '最大房间数'],
    kind: 'let',
  },
  {
    name: '相机显示边长',
    path: ['state', 'render', '相机显示边长'],
    kind: 'let',
  },
  {
    name: '最大堆叠数',
    path: ['data', '最大堆叠数'],
    kind: 'const',
  },
  {
    name: '地牢大小',
    path: ['state', 'world', '地牢大小'],
    kind: 'let',
  },
  {
    name: '存档版本',
    path: ['data', '存档版本'],
    kind: 'const',
  },
  {
    name: '游戏版本',
    path: ['data', '游戏版本'],
    kind: 'const',
  },
  {
    name: 'MAX_EMOJI_FETCH_RETRIES',
    path: ['data', 'MAX_EMOJI_FETCH_RETRIES'],
    kind: 'const',
  },
  {
    name: '所有天气列表',
    path: ['data', '所有天气列表'],
    kind: 'const',
  },
  {
    name: '大风吹动概率',
    path: ['data', '大风吹动概率'],
    kind: 'const',
  },
  {
    name: '互动冷却',
    path: ['state', 'game', '互动冷却'],
    kind: 'let',
  },
  {
    name: '怪物移动动画时长',
    path: ['data', '怪物移动动画时长'],
    kind: 'const',
  },
  {
    name: '数据完整性密钥',
    path: ['data', '数据完整性密钥'],
    kind: 'const',
  },
  {
    name: '调试序列',
    path: ['data', '调试序列'],
    kind: 'const',
  },
  {
    name: '当前层数',
    path: ['state', 'world', '当前层数'],
    kind: 'let',
  },
  {
    name: '所有地牢层',
    path: ['state', 'world', '所有地牢层'],
    kind: 'let',
  },
  {
    name: '命令行模式开启',
    path: ['state', 'game', '命令行模式开启'],
    kind: 'let',
  },
  {
    name: '材质角标映射',
    path: ['data', '材质角标映射'],
    kind: 'const',
  },
  {
    name: '命令行图标映射',
    path: ['data', '命令行图标映射'],
    kind: 'const',
  },
  {
    name: '中文对照图标映射',
    path: ['data', '中文对照图标映射'],
    kind: 'const',
  },
  {
    name: '图标映射',
    path: ['state', 'render', '图标映射'],
    kind: 'let',
  },
  {
    name: '编辑器教程阶段',
    path: ['state', 'editor', '编辑器教程阶段'],
    kind: 'let',
  },
  {
    name: '编辑器教程步骤',
    path: ['data', '编辑器教程步骤'],
    kind: 'const',
  },
  {
    name: '教程关卡列表',
    path: ['data', '教程关卡列表'],
    kind: 'const',
  },
  {
    name: '单元格类型',
    path: ['data', '单元格类型'],
    kind: 'const',
  },
  {
    name: '怪物状态',
    path: ['data', '怪物状态'],
    kind: 'const',
  },
  {
    name: '颜色表',
    path: ['data', '颜色表'],
    kind: 'const',
  },
  {
    name: '效果颜色编号映射',
    path: ['data', '效果颜色编号映射'],
    kind: 'const',
  },
  {
    name: '效果名称编号映射',
    path: ['data', '效果名称编号映射'],
    kind: 'const',
  },
  {
    name: '颜色名表',
    path: ['data', '颜色名表'],
    kind: 'const',
  },
  {
    name: '楼梯图标',
    path: ['state', 'render', '楼梯图标'],
    kind: 'let',
  },
  {
    name: '环境类型',
    path: ['data', '环境类型'],
    kind: 'const',
  },
  {
    name: '绘图常量',
    path: ['data', '绘图常量'],
    kind: 'const',
  },
  {
    name: '功能键映射',
    path: ['data', '功能键映射'],
    kind: 'const',
  },
  {
    name: '物品生成配置',
    path: ['data', '物品生成配置'],
    kind: 'const',
  },
  {
    name: '创建物品池',
    path: ['data', '创建物品池'],
    kind: 'const',
  },
  {
    name: '创建怪物池',
    path: ['data', '创建怪物池'],
    kind: 'const',
  },
  {
    name: '融合Buff类型',
    path: ['data', '融合Buff类型'],
    kind: 'const',
  },
  {
    name: '玩家天赋池',
    path: ['data', '玩家天赋池'],
    kind: 'const',
  },
  {
    name: '神龛效果列表',
    path: ['data', '神龛效果列表'],
    kind: 'const',
  },
  {
    name: '怪物技能池',
    path: ['data', '怪物技能池'],
    kind: 'const',
  },
  {
    name: '地牢',
    path: ['state', 'world', '地牢'],
    kind: 'let',
  },
  {
    name: '房间列表',
    path: ['state', 'world', '房间列表'],
    kind: 'let',
  },
  {
    name: '临时测试',
    path: ['state', 'game', '临时测试'],
    kind: 'let',
  },
  {
    name: '玩家距离图',
    path: ['state', 'player', '玩家距离图'],
    kind: 'let',
  },
  {
    name: 'isSifting',
    path: ['state', 'game', 'isSifting'],
    kind: 'let',
  },
  {
    name: '当前天气效果',
    path: ['state', 'world', '当前天气效果'],
    kind: 'let',
  },
  {
    name: '编辑器剪贴板',
    path: ['state', 'editor', '编辑器剪贴板'],
    kind: 'let',
  },
  {
    name: '是否是自定义关卡',
    path: ['state', 'game', '是否是自定义关卡'],
    kind: 'let',
  },
  {
    name: '上次放置的传送带',
    path: ['state', 'world', '上次放置的传送带'],
    kind: 'let',
  },
  {
    name: '上次放置的箭头',
    path: ['state', 'game', '上次放置的箭头'],
    kind: 'let',
  },
  {
    name: '上次放置的开关脉冲器',
    path: ['state', 'world', '上次放置的开关脉冲器'],
    kind: 'let',
  },
  {
    name: '上次放置的隐形毒气陷阱',
    path: ['state', 'game', '上次放置的隐形毒气陷阱'],
    kind: 'let',
  },
  {
    name: '绿紫开关状态',
    path: ['state', 'world', '绿紫开关状态'],
    kind: 'let',
  },
  {
    name: '跳过怪物回合剩余次数',
    path: ['state', 'world', '跳过怪物回合剩余次数'],
    kind: 'let',
  },
  {
    name: '当前关卡存档数据字符串',
    path: ['state', 'game', '当前关卡存档数据字符串'],
    kind: 'let',
  },
  {
    name: '玩家装备',
    path: ['state', 'player', '玩家装备'],
    kind: 'let',
  },
  {
    name: '玩家',
    path: ['state', 'player', '玩家'],
    kind: 'let',
  },
  {
    name: '材质',
    path: ['data', '材质'],
    kind: 'const',
  },
  {
    name: '玩家死亡次数',
    path: ['state', 'player', '玩家死亡次数'],
    kind: 'let',
  },
  {
    name: '红蓝开关状态',
    path: ['state', 'world', '红蓝开关状态'],
    kind: 'let',
  },
  {
    name: '小地图Ctx',
    path: ['state', 'render', '小地图Ctx'],
    kind: 'let',
  },
  {
    name: '小地图缩放',
    path: ['data', '小地图缩放'],
    kind: 'const',
  },
  {
    name: '小地图Offset',
    path: ['data', '小地图Offset'],
    kind: 'const',
  },
  {
    name: '视口偏移X',
    path: ['state', 'render', '视口偏移X'],
    kind: 'let',
  },
  {
    name: '视口偏移Y',
    path: ['state', 'render', '视口偏移Y'],
    kind: 'let',
  },
  {
    name: '跟踪玩家怪物数',
    path: ['state', 'player', '跟踪玩家怪物数'],
    kind: 'let',
  },
  {
    name: '房间地图',
    path: ['state', 'world', '房间地图'],
    kind: 'let',
  },
  {
    name: '上锁房间列表',
    path: ['state', 'world', '上锁房间列表'],
    kind: 'let',
  },
  {
    name: '已访问房间',
    path: ['state', 'world', '已访问房间'],
    kind: 'let',
  },
  {
    name: '显示HUD计时器',
    path: ['state', 'world', '显示HUD计时器'],
    kind: 'let',
  },
  {
    name: '玩家正在传送',
    path: ['state', 'player', '玩家正在传送'],
    kind: 'let',
  },
  {
    name: '所有传送门',
    path: ['state', 'world', '所有传送门'],
    kind: 'let',
  },
  {
    name: 'hud模式',
    path: ['state', 'ui', 'hud模式'],
    kind: 'let',
  },
  {
    name: '背包可见',
    path: ['state', 'player', '背包可见'],
    kind: 'let',
  },
  {
    name: '玩家背包',
    path: ['state', 'player', '玩家背包'],
    kind: 'let',
  },
  {
    name: '最大背包容量',
    path: ['state', 'player', '最大背包容量'],
    kind: 'let',
  },
  {
    name: '门实例列表',
    path: ['state', 'world', '门实例列表'],
    kind: 'let',
  },
  {
    name: '通知队列',
    path: ['data', '通知队列'],
    kind: 'const',
  },
  {
    name: '移动历史',
    path: ['state', 'input', '移动历史'],
    kind: 'let',
  },
  {
    name: '传送点列表',
    path: ['state', 'world', '传送点列表'],
    kind: 'let',
  },
  {
    name: '最大传送点数量',
    path: ['data', '最大传送点数量'],
    kind: 'const',
  },
  {
    name: '上次移动',
    path: ['state', 'input', '上次移动'],
    kind: 'let',
  },
  {
    name: '移动状态',
    path: ['state', 'input', '移动状态'],
    kind: 'let',
  },
  {
    name: 'hud显示',
    path: ['state', 'ui', 'hud显示'],
    kind: 'let',
  },
  {
    name: '界面可见性',
    path: ['state', 'ui', '界面可见性'],
    kind: 'let',
  },
  {
    name: '游戏设置',
    path: ['state', 'game', '游戏设置'],
    kind: 'let',
  },
  {
    name: '热键绑定描述',
    path: ['data', '热键绑定描述'],
    kind: 'const',
  },
  {
    name: '随机数状态',
    path: ['state', 'game', '随机数状态'],
    kind: 'let',
  },
  {
    name: '玩家正在休息',
    path: ['state', 'player', '玩家正在休息'],
    kind: 'let',
  },
  {
    name: '休息定时器',
    path: ['state', 'game', '休息定时器'],
    kind: 'let',
  },
  {
    name: '等待触摸定时器',
    path: ['state', 'input', '等待触摸定时器'],
    kind: 'let',
  },
  {
    name: '所有怪物',
    path: ['state', 'world', '所有怪物'],
    kind: 'let',
  },
  {
    name: '玩家动画状态',
    path: ['state', 'player', '玩家动画状态'],
    kind: 'let',
  },
  {
    name: '当前出战宠物列表',
    path: ['state', 'player', '当前出战宠物列表'],
    kind: 'let',
  },
  {
    name: '当前加载的关卡数据缓存',
    path: ['state', 'game', '当前加载的关卡数据缓存'],
    kind: 'let',
  },
  {
    name: '当前关卡ID',
    path: ['state', 'game', '当前关卡ID'],
    kind: 'let',
  },
  {
    name: 'prng',
    path: ['state', 'game', 'prng'],
    kind: 'let',
  },
  {
    name: '当前游戏种子',
    path: ['state', 'game', '当前游戏种子'],
    kind: 'let',
  },
  {
    name: '玩家职业',
    path: ['state', 'player', '玩家职业'],
    kind: 'let',
  },
  {
    name: '怪物生成概率',
    path: ['data', '怪物生成概率'],
    kind: 'const',
  },
  {
    name: '最大怪物数',
    path: ['data', '最大怪物数'],
    kind: 'const',
  },
  {
    name: '玩家初始位置',
    path: ['state', 'player', '玩家初始位置'],
    kind: 'let',
  },
  {
    name: '已使用存档点',
    path: ['state', 'game', '已使用存档点'],
    kind: 'let',
  },
  {
    name: '死亡界面已显示',
    path: ['state', 'ui', '死亡界面已显示'],
    kind: 'let',
  },
  {
    name: '单击移动定时器',
    path: ['state', 'input', '单击移动定时器'],
    kind: 'let',
  },
  {
    name: '开始移动定时器',
    path: ['state', 'input', '开始移动定时器'],
    kind: 'let',
  },
  {
    name: '长按移动',
    path: ['state', 'input', '长按移动'],
    kind: 'let',
  },
  {
    name: '当前激活卷轴列表',
    path: ['state', 'game', '当前激活卷轴列表'],
    kind: 'let',
  },
  {
    name: '移动间隔',
    path: ['state', 'input', '移动间隔'],
    kind: 'let',
  },
  {
    name: '首次移动延迟',
    path: ['state', 'input', '首次移动延迟'],
    kind: 'let',
  },
  {
    name: '最后移动时间',
    path: ['state', 'input', '最后移动时间'],
    kind: 'let',
  },
  {
    name: '移动定时器',
    path: ['state', 'input', '移动定时器'],
    kind: 'let',
  },
  {
    name: '教程阶段',
    path: ['state', 'game', '教程阶段'],
    kind: 'let',
  },
  {
    name: '教程提示已显示',
    path: ['state', 'ui', '教程提示已显示'],
    kind: 'let',
  },
  {
    name: '是否为教程层',
    path: ['state', 'game', '是否为教程层'],
    kind: 'let',
  },
  {
    name: '扳手规则集',
    path: ['state', 'editor', '扳手规则集'],
    kind: 'let',
  },
  {
    name: '当前扳手快捷槽',
    path: ['state', 'editor', '当前扳手快捷槽'],
    kind: 'let',
  },
  {
    name: '待绘制死亡标记',
    path: ['state', 'game', '待绘制死亡标记'],
    kind: 'let',
  },
  {
    name: '宠物状态表',
    path: ['state', 'player', '宠物状态表'],
    kind: 'let',
  },
  {
    name: '玩家属性',
    path: ['state', 'player', '玩家属性'],
    kind: 'let',
  },
  {
    name: '初始玩家属性',
    path: ['state', 'player', '初始玩家属性'],
    kind: 'let',
  },
  {
    name: '自定义全局设置',
    path: ['state', 'game', '自定义全局设置'],
    kind: 'let',
  },
  {
    name: '自定义游戏设置',
    path: ['state', 'game', '自定义游戏设置'],
    kind: 'let',
  },
  {
    name: '胜利条件提示元素组',
    path: ['state', 'game', '胜利条件提示元素组'],
    kind: 'let',
  },
  {
    name: '玩家总移动回合数',
    path: ['state', 'player', '玩家总移动回合数'],
    kind: 'let',
  },
  {
    name: '玩家总受到伤害',
    path: ['state', 'player', '玩家总受到伤害'],
    kind: 'let',
  },
  {
    name: '永久Buffs',
    path: ['state', 'player', '永久Buffs'],
    kind: 'let',
  },
  {
    name: '相机目标X',
    path: ['state', 'render', '相机目标X'],
    kind: 'let',
  },
  {
    name: '相机目标Y',
    path: ['state', 'render', '相机目标Y'],
    kind: 'let',
  },
  {
    name: '当前相机X',
    path: ['state', 'render', '当前相机X'],
    kind: 'let',
  },
  {
    name: '当前相机Y',
    path: ['state', 'render', '当前相机Y'],
    kind: 'let',
  },
  {
    name: '相机锁定',
    path: ['state', 'render', '相机锁定'],
    kind: 'let',
  },
  {
    name: '玩家仆从列表',
    path: ['state', 'player', '玩家仆从列表'],
    kind: 'let',
  },
  {
    name: '相机移动速度',
    path: ['data', '相机移动速度'],
    kind: 'const',
  },
  {
    name: '显示模式',
    path: ['state', 'ui', '显示模式'],
    kind: 'let',
  },
  {
    name: '日志历史',
    path: ['state', 'ui', '日志历史'],
    kind: 'let',
  },
  {
    name: '是否显示通知',
    path: ['state', 'ui', '是否显示通知'],
    kind: 'let',
  },
  {
    name: '日志面板可见',
    path: ['state', 'ui', '日志面板可见'],
    kind: 'let',
  },
  {
    name: '所有计时器',
    path: ['state', 'world', '所有计时器'],
    kind: 'let',
  },
  {
    name: '玩家状态',
    path: ['state', 'player', '玩家状态'],
    kind: 'let',
  },
  {
    name: 'NPC互动中',
    path: ['state', 'game', 'NPC互动中'],
    kind: 'let',
  },
  {
    name: '当前NPC',
    path: ['state', 'game', '当前NPC'],
    kind: 'let',
  },
  {
    name: '已击杀怪物数',
    path: ['state', 'world', '已击杀怪物数'],
    kind: 'let',
  },
  {
    name: '怪物状态表',
    path: ['state', 'world', '怪物状态表'],
    kind: 'let',
  },
  {
    name: '彩蛋1触发',
    path: ['state', 'game', '彩蛋1触发'],
    kind: 'let',
  },
  {
    name: '彩蛋2触发',
    path: ['state', 'game', '彩蛋2触发'],
    kind: 'let',
  },
  {
    name: '彩蛋3触发',
    path: ['state', 'game', '彩蛋3触发'],
    kind: 'let',
  },
  {
    name: '待显示格子特效队列',
    path: ['state', 'render', '待显示格子特效队列'],
    kind: 'let',
  },
  {
    name: '活动DOM特效',
    path: ['state', 'render', '活动DOM特效'],
    kind: 'let',
  },
  {
    name: '待显示爆炸范围',
    path: ['state', 'ui', '待显示爆炸范围'],
    kind: 'let',
  },
  {
    name: '物品池',
    path: ['state', 'world', '物品池'],
    kind: 'let',
  },
  {
    name: '怪物池',
    path: ['state', 'world', '怪物池'],
    kind: 'let',
  },
  {
    name: '所有物品定义',
    path: ['state', 'game', '所有物品定义'],
    kind: 'let',
  },
  {
    name: '所有怪物定义',
    path: ['state', 'world', '所有怪物定义'],
    kind: 'let',
  },
  {
    name: '怪物动画状态',
    path: ['state', 'world', '怪物动画状态'],
    kind: 'let',
  },
  {
    name: '玩家正在放置障碍物',
    path: ['state', 'player', '玩家正在放置障碍物'],
    kind: 'let',
  },
  {
    name: '编辑器工具栏模式',
    path: ['state', 'editor', '编辑器工具栏模式'],
    kind: 'let',
  },
  {
    name: 'moveQueue',
    path: ['state', 'game', 'moveQueue'],
    kind: 'let',
  },
  {
    name: 'isAutoMoving',
    path: ['state', 'game', 'isAutoMoving'],
    kind: 'let',
  },
  {
    name: '最高教程阶段',
    path: ['state', 'game', '最高教程阶段'],
    kind: 'let',
  },
  {
    name: '当前回放阶段',
    path: ['state', 'game', '当前回放阶段'],
    kind: 'let',
  },
  {
    name: '中文模式',
    path: ['state', 'game', '中文模式'],
    kind: 'let',
  },
  {
    name: '游戏状态',
    path: ['state', 'game', '游戏状态'],
    kind: 'let',
  },
  {
    name: '编辑器状态',
    path: ['state', 'editor', '编辑器状态'],
    kind: 'let',
  },
  {
    name: '音效管理器',
    path: ['data', '音效管理器'],
    kind: 'const',
  },
  {
    name: '音效文件',
    path: ['data', '音效文件'],
    kind: 'const',
  },
  {
    name: 'undoStack',
    path: ['state', 'editor', 'undoStack'],
    kind: 'let',
  },
  {
    name: 'redoStack',
    path: ['state', 'editor', 'redoStack'],
    kind: 'let',
  },
  {
    name: 'MAX_UNDO_STEPS',
    path: ['data', 'MAX_UNDO_STEPS'],
    kind: 'const',
  },
  {
    name: '编辑器最近使用列表',
    path: ['state', 'editor', '编辑器最近使用列表'],
    kind: 'let',
  },
  {
    name: '自动回合间隔',
    path: ['state', 'game', '自动回合间隔'],
    kind: 'let',
  },
  {
    name: '上次自动回合时间',
    path: ['state', 'game', '上次自动回合时间'],
    kind: 'let',
  },
  {
    name: '玩家正在钩索',
    path: ['state', 'player', '玩家正在钩索'],
    kind: 'let',
  },
  {
    name: '钩索移动定时器',
    path: ['state', 'input', '钩索移动定时器'],
    kind: 'let',
  },
  {
    name: '生存挑战激活',
    path: ['state', 'game', '生存挑战激活'],
    kind: 'let',
  },
  {
    name: '生存挑战备份单元格',
    path: ['state', 'game', '生存挑战备份单元格'],
    kind: 'let',
  },
  {
    name: '物品点击监听器',
    path: ['state', 'game', '物品点击监听器'],
    kind: 'let',
  },
  {
    name: '开发者模式',
    path: ['state', 'game', '开发者模式'],
    kind: 'let',
  },
  {
    name: 'versionClickCount',
    path: ['state', 'game', 'versionClickCount'],
    kind: 'let',
  },
  {
    name: '地牢生成方式',
    path: ['state', 'world', '地牢生成方式'],
    kind: 'let',
  },
  {
    name: '其他玩家列表',
    path: ['state', 'network', '其他玩家列表'],
    kind: 'let',
  },
  {
    name: '本地玩家ID',
    path: ['state', 'network', '本地玩家ID'],
    kind: 'let',
  },
  {
    name: '已揭示洞穴格子',
    path: ['state', 'world', '已揭示洞穴格子'],
    kind: 'let',
  },
  {
    name: '当前装备页',
    path: ['state', 'player', '当前装备页'],
    kind: 'let',
  },
  {
    name: '最大装备页',
    path: ['state', 'player', '最大装备页'],
    kind: 'let',
  },
  {
    name: '最大装备槽数量',
    path: ['state', 'player', '最大装备槽数量'],
    kind: 'let',
  },
  {
    name: '触摸起始X',
    path: ['state', 'input', '触摸起始X'],
    kind: 'let',
  },
  {
    name: '触摸移动X',
    path: ['state', 'input', '触摸移动X'],
    kind: 'let',
  },
  {
    name: '装备栏滑动中',
    path: ['state', 'player', '装备栏滑动中'],
    kind: 'let',
  },
  {
    name: '装备栏每页装备数',
    path: ['state', 'player', '装备栏每页装备数'],
    kind: 'let',
  },
  {
    name: 'isPinching',
    path: ['state', 'input', 'isPinching'],
    kind: 'let',
  },
  {
    name: 'initialPinchDistance',
    path: ['state', 'input', 'initialPinchDistance'],
    kind: 'let',
  },
  {
    name: 'pinchThreshold',
    path: ['data', 'pinchThreshold'],
    kind: 'const',
  },
  {
    name: 'touchStartX',
    path: ['state', 'input', 'touchStartX'],
    kind: 'let',
  },
  {
    name: 'touchStartY',
    path: ['state', 'input', 'touchStartY'],
    kind: 'let',
  },
  {
    name: 'touchCurrentX',
    path: ['state', 'input', 'touchCurrentX'],
    kind: 'let',
  },
  {
    name: 'touchCurrentY',
    path: ['state', 'input', 'touchCurrentY'],
    kind: 'let',
  },
  {
    name: 'touchStartTime',
    path: ['state', 'input', 'touchStartTime'],
    kind: 'let',
  },
  {
    name: 'isSwiping',
    path: ['state', 'game', 'isSwiping'],
    kind: 'let',
  },
  {
    name: 'swipeMoveInterval',
    path: ['state', 'input', 'swipeMoveInterval'],
    kind: 'let',
  },
  {
    name: 'swipeThreshold',
    path: ['data', 'swipeThreshold'],
    kind: 'const',
  },
  {
    name: 'tapTimeThreshold',
    path: ['data', 'tapTimeThreshold'],
    kind: 'const',
  },
  {
    name: '地图标记',
    path: ['state', 'render', '地图标记'],
    kind: 'let',
  },
  {
    name: '大地图状态',
    path: ['state', 'render', '大地图状态'],
    kind: 'let',
  },
  {
    name: '大地图画布',
    path: ['view', '大地图画布'],
    kind: 'const',
  },
  {
    name: '大地图画布容器',
    path: ['view', '大地图画布容器'],
    kind: 'const',
  },
  {
    name: '大地图遮罩',
    path: ['view', '大地图遮罩'],
    kind: 'const',
  },
  {
    name: '大地图信息',
    path: ['view', '大地图信息'],
    kind: 'const',
  },
  {
    name: '大地图点击信息',
    path: ['rules', 'worldMap', '大地图点击信息'],
    kind: 'function',
  },
  {
    name: '打开大地图',
    path: ['rules', 'worldMap', '打开大地图'],
    kind: 'function',
  },
  {
    name: '切换大地图标记模式',
    path: ['rules', 'worldMap', '切换大地图标记模式'],
    kind: 'function',
  },
  {
    name: '切换大地图传送模式',
    path: ['rules', 'worldMap', '切换大地图传送模式'],
    kind: 'function',
  },
  {
    name: '切换大地图楼层',
    path: ['rules', 'worldMap', '切换大地图楼层'],
    kind: 'function',
  },
  {
    name: '更新大地图楼层显示',
    path: ['rules', 'worldMap', '更新大地图楼层显示'],
    kind: 'function',
  },
  {
    name: '绘制大地图',
    path: ['rules', 'worldMap', '绘制大地图'],
    kind: 'function',
  },
  {
    name: '大地图拖拽开始',
    path: ['rules', 'worldMap', '大地图拖拽开始'],
    kind: 'function',
  },
  {
    name: '关闭大地图',
    path: ['rules', 'worldMap', '关闭大地图'],
    kind: 'function',
  },
  {
    name: '绘制大地图循环',
    path: ['rules', 'worldMap', '绘制大地图循环'],
    kind: 'function',
  },
  {
    name: '居中大地图',
    path: ['rules', 'worldMap', '居中大地图'],
    kind: 'function',
  },
  {
    name: '调整大地图缩放',
    path: ['rules', 'worldMap', '调整大地图缩放'],
    kind: 'function',
  },
  {
    name: '大地图拖拽移动',
    path: ['rules', 'worldMap', '大地图拖拽移动'],
    kind: 'function',
  },
  {
    name: '大地图拖拽结束',
    path: ['rules', 'worldMap', '大地图拖拽结束'],
    kind: 'function',
  },
  {
    name: '大地图滚轮缩放',
    path: ['rules', 'worldMap', '大地图滚轮缩放'],
    kind: 'function',
  },
  {
    name: '大地图上次触摸距离',
    path: ['state', 'input', '大地图上次触摸距离'],
    kind: 'let',
  },
  {
    name: '大地图触摸开始',
    path: ['rules', 'worldMap', '大地图触摸开始'],
    kind: 'function',
  },
  {
    name: '大地图触摸移动',
    path: ['rules', 'worldMap', '大地图触摸移动'],
    kind: 'function',
  },
  {
    name: '大地图触摸结束',
    path: ['rules', 'worldMap', '大地图触摸结束'],
    kind: 'function',
  },
  {
    name: '添加大地图事件监听',
    path: ['rules', 'worldMap', '添加大地图事件监听'],
    kind: 'function',
  },
  {
    name: '移除大地图事件监听',
    path: ['rules', 'worldMap', '移除大地图事件监听'],
    kind: 'function',
  },
  {
    name: '大地图悬停信息',
    path: ['rules', 'worldMap', '大地图悬停信息'],
    kind: 'function',
  },
  {
    name: '玩家等待',
    path: ['rules', 'rest', '玩家等待'],
    kind: 'function',
  },
  {
    name: '开始休息',
    path: ['rules', 'rest', '开始休息'],
    kind: 'function',
  },
  {
    name: '停止休息',
    path: ['rules', 'rest', '停止休息'],
    kind: 'function',
  },
  {
    name: '整理背包',
    path: ['rules', 'inventory', '整理背包'],
    kind: 'function',
  },
  {
    name: 'emojiImageCache',
    path: ['state', 'game', 'emojiImageCache'],
    kind: 'const',
  },
  {
    name: 'emojiCdnCheckInProgress',
    path: ['state', 'game', 'emojiCdnCheckInProgress'],
    kind: 'let',
  },
  {
    name: 'checkCdnAvailability',
    path: ['rules', 'icons', 'checkCdnAvailability'],
    kind: 'function',
  },
  {
    name: 'getIconChar',
    path: ['rules', 'icons', 'getIconChar'],
    kind: 'function',
  },
  {
    name: 'getIconHTML',
    path: ['rules', 'icons', 'getIconHTML'],
    kind: 'function',
  },
  {
    name: 'fetchAndCacheEmoji',
    path: ['rules', 'icons', 'fetchAndCacheEmoji'],
    kind: 'function',
  },
  {
    name: 'drawIcon',
    path: ['rules', 'icons', 'drawIcon'],
    kind: 'function',
  },
  {
    name: 'handleCanvasTouchStart',
    path: ['rules', 'input', 'handleCanvasTouchStart'],
    kind: 'function',
  },
  {
    name: 'handleCanvasTouchMove',
    path: ['rules', 'input', 'handleCanvasTouchMove'],
    kind: 'function',
  },
  {
    name: 'handleCanvasTouchEnd',
    path: ['rules', 'input', 'handleCanvasTouchEnd'],
    kind: 'function',
  },
  {
    name: 'processSwipeMove',
    path: ['rules', 'input', 'processSwipeMove'],
    kind: 'function',
  },
  {
    name: 'handleCanvasWheelZoom',
    path: ['rules', 'input', 'handleCanvasWheelZoom'],
    kind: 'function',
  },
  {
    name: '注册全局类',
    path: ['rules', 'catalog', '注册全局类'],
    kind: 'function',
  },
  {
    name: '获取所有可用的定义',
    path: ['rules', 'catalog', '获取所有可用的定义'],
    kind: 'function',
  },
  {
    name: '版本信息元素',
    path: ['view', '版本信息元素'],
    kind: 'const',
  },
  {
    name: '处理地图点击',
    path: ['rules', 'input', '处理地图点击'],
    kind: 'function',
  },
  {
    name: '处理地图单击',
    path: ['rules', 'input', '处理地图单击'],
    kind: 'function',
  },
  {
    name: '状态效果',
    path: ['types', '状态效果'],
    kind: 'class',
  },
  {
    name: '旧编辑器状态',
    path: ['state', 'editor', '旧编辑器状态'],
    kind: 'let',
  },
  {
    name: '处理点击',
    path: ['rules', 'input', '处理点击'],
    kind: 'function',
  },
  {
    name: '门',
    path: ['types', '门'],
    kind: 'class',
  },
  {
    name: '生成玩家距离图',
    path: ['rules', 'input', '生成玩家距离图'],
    kind: 'function',
  },
  {
    name: '怪物',
    path: ['types', '怪物'],
    kind: 'class',
  },
  {
    name: '幽灵怪物',
    path: ['types', '幽灵怪物'],
    kind: 'class',
  },
  {
    name: '超速怪物',
    path: ['types', '超速怪物'],
    kind: 'class',
  },
  {
    name: '蜈蚣部位',
    path: ['types', '蜈蚣部位'],
    kind: 'class',
  },
  {
    name: '蜈蚣怪物',
    path: ['types', '蜈蚣怪物'],
    kind: 'class',
  },
  {
    name: '吸血鬼',
    path: ['types', '吸血鬼'],
    kind: 'class',
  },
  {
    name: '水怪',
    path: ['types', '水怪'],
    kind: 'class',
  },
  {
    name: '分裂怪物',
    path: ['types', '分裂怪物'],
    kind: 'class',
  },
  {
    name: '追踪风弹弹头',
    path: ['types', '追踪风弹弹头'],
    kind: 'class',
  },
  {
    name: '巨人部位',
    path: ['types', '巨人部位'],
    kind: 'class',
  },
  {
    name: '巨人怪物',
    path: ['types', '巨人怪物'],
    kind: 'class',
  },
  {
    name: '复活怪物',
    path: ['types', '复活怪物'],
    kind: 'class',
  },
  {
    name: '娃娃怪物',
    path: ['types', '娃娃怪物'],
    kind: 'class',
  },
  {
    name: '皇家守卫',
    path: ['types', '皇家守卫'],
    kind: 'class',
  },
  {
    name: '移动弹幕',
    path: ['types', '移动弹幕'],
    kind: 'class',
  },
  {
    name: '墓碑',
    path: ['types', '墓碑'],
    kind: 'class',
  },
  {
    name: '王座守护者',
    path: ['types', '王座守护者'],
    kind: 'class',
  },
  {
    name: '魔法师',
    path: ['types', '魔法师'],
    kind: 'class',
  },
  {
    name: '大魔法师',
    path: ['types', '大魔法师'],
    kind: 'class',
  },
  {
    name: '反弹怪物',
    path: ['types', '反弹怪物'],
    kind: 'class',
  },
  {
    name: '蜘蛛怪物',
    path: ['types', '蜘蛛怪物'],
    kind: 'class',
  },
  {
    name: '腐蚀怪物',
    path: ['types', '腐蚀怪物'],
    kind: 'class',
  },
  {
    name: '盗贼怪物',
    path: ['types', '盗贼怪物'],
    kind: 'class',
  },
  {
    name: '吸能怪物',
    path: ['types', '吸能怪物'],
    kind: 'class',
  },
  {
    name: '剧毒云雾怪物',
    path: ['types', '剧毒云雾怪物'],
    kind: 'class',
  },
  {
    name: '骷髅仆从',
    path: ['types', '骷髅仆从'],
    kind: 'class',
  },
  {
    name: '召唤师怪物',
    path: ['types', '召唤师怪物'],
    kind: 'class',
  },
  {
    name: '幽灵仆从',
    path: ['types', '幽灵仆从'],
    kind: 'class',
  },
  {
    name: '萨满怪物',
    path: ['types', '萨满怪物'],
    kind: 'class',
  },
  {
    name: '大史莱姆怪物',
    path: ['types', '大史莱姆怪物'],
    kind: 'class',
  },
  {
    name: '小史莱姆怪物',
    path: ['types', '小史莱姆怪物'],
    kind: 'class',
  },
  {
    name: '瞬移怪物',
    path: ['types', '瞬移怪物'],
    kind: 'class',
  },
  {
    name: '伪装怪物',
    path: ['types', '伪装怪物'],
    kind: 'class',
  },
  {
    name: '炸弹怪物',
    path: ['types', '炸弹怪物'],
    kind: 'class',
  },
  {
    name: '旋风怪物',
    path: ['types', '旋风怪物'],
    kind: 'class',
  },
  {
    name: '旋风',
    path: ['types', '旋风'],
    kind: 'class',
  },
  {
    name: '盔甲怪物',
    path: ['types', '盔甲怪物'],
    kind: 'class',
  },
  {
    name: '敏捷怪物',
    path: ['types', '敏捷怪物'],
    kind: 'class',
  },
  {
    name: '远攻怪物',
    path: ['types', '远攻怪物'],
    kind: 'class',
  },
  {
    name: '仙人掌怪物',
    path: ['types', '仙人掌怪物'],
    kind: 'class',
  },
  {
    name: '冰冻怪物',
    path: ['types', '冰冻怪物'],
    kind: 'class',
  },
  {
    name: '米诺陶',
    path: ['types', '米诺陶'],
    kind: 'class',
  },
  {
    name: '恐惧怪物',
    path: ['types', '恐惧怪物'],
    kind: 'class',
  },
  {
    name: '物品',
    path: ['types', '物品'],
    kind: 'class',
  },
  {
    name: '武器类',
    path: ['types', '武器类'],
    kind: 'class',
  },
  {
    name: '钥匙',
    path: ['types', '钥匙'],
    kind: 'class',
  },
  {
    name: '金币',
    path: ['types', '金币'],
    kind: 'class',
  },
  {
    name: '卷轴类',
    path: ['types', '卷轴类'],
    kind: 'class',
  },
  {
    name: '防御装备类',
    path: ['types', '防御装备类'],
    kind: 'class',
  },
  {
    name: '扫帚',
    path: ['types', '扫帚'],
    kind: 'class',
  },
  {
    name: '吸血剑',
    path: ['types', '吸血剑'],
    kind: 'class',
  },
  {
    name: '棋子',
    path: ['types', '棋子'],
    kind: 'class',
  },
  {
    name: '国际象棋车',
    path: ['types', '国际象棋车'],
    kind: 'class',
  },
  {
    name: '国际象棋马',
    path: ['types', '国际象棋马'],
    kind: 'class',
  },
  {
    name: '国际象棋象',
    path: ['types', '国际象棋象'],
    kind: 'class',
  },
  {
    name: '中国象棋炮',
    path: ['types', '中国象棋炮'],
    kind: 'class',
  },
  {
    name: '药水类',
    path: ['types', '药水类'],
    kind: 'class',
  },
  {
    name: '治疗药水',
    path: ['types', '治疗药水'],
    kind: 'class',
  },
  {
    name: '能量药水',
    path: ['types', '能量药水'],
    kind: 'class',
  },
  {
    name: '狂暴药水',
    path: ['types', '狂暴药水'],
    kind: 'class',
  },
  {
    name: '神龟药水',
    path: ['types', '神龟药水'],
    kind: 'class',
  },
  {
    name: '隐身药水',
    path: ['types', '隐身药水'],
    kind: 'class',
  },
  {
    name: '透视药水',
    path: ['types', '透视药水'],
    kind: 'class',
  },
  {
    name: '神秘药水',
    path: ['types', '神秘药水'],
    kind: 'class',
  },
  {
    name: '硫酸药水',
    path: ['types', '硫酸药水'],
    kind: 'class',
  },
  {
    name: '中毒药水',
    path: ['types', '中毒药水'],
    kind: 'class',
  },
  {
    name: '失明药水',
    path: ['types', '失明药水'],
    kind: 'class',
  },
  {
    name: '冰冻药水',
    path: ['types', '冰冻药水'],
    kind: 'class',
  },
  {
    name: '抗火药水',
    path: ['types', '抗火药水'],
    kind: 'class',
  },
  {
    name: '死灵法杖',
    path: ['types', '死灵法杖'],
    kind: 'class',
  },
  {
    name: '火箭筒',
    path: ['types', '火箭筒'],
    kind: 'class',
  },
  {
    name: '冰霜法杖',
    path: ['types', '冰霜法杖'],
    kind: 'class',
  },
  {
    name: '荆棘种子',
    path: ['types', '荆棘种子'],
    kind: 'class',
  },
  {
    name: '荆棘丛',
    path: ['types', '荆棘丛'],
    kind: 'class',
  },
  {
    name: '能量熔炉',
    path: ['types', '能量熔炉'],
    kind: 'class',
  },
  {
    name: '引雷针护符',
    path: ['types', '引雷针护符'],
    kind: 'class',
  },
  {
    name: '重力锤',
    path: ['types', '重力锤'],
    kind: 'class',
  },
  {
    name: '旋风物品',
    path: ['types', '旋风物品'],
    kind: 'class',
  },
  {
    name: '磨刀石',
    path: ['types', '磨刀石'],
    kind: 'class',
  },
  {
    name: '刷怪笼',
    path: ['types', '刷怪笼'],
    kind: 'class',
  },
  {
    name: '卷轴滚动墙',
    path: ['types', '卷轴滚动墙'],
    kind: 'class',
  },
  {
    name: '传送带',
    path: ['types', '传送带'],
    kind: 'class',
  },
  {
    name: '巡逻怪物',
    path: ['types', '巡逻怪物'],
    kind: 'class',
  },
  {
    name: '同步怪物',
    path: ['types', '同步怪物'],
    kind: 'class',
  },
  {
    name: '急救绷带',
    path: ['types', '急救绷带'],
    kind: 'class',
  },
  {
    name: '照明弹光源',
    path: ['types', '照明弹光源'],
    kind: 'class',
  },
  {
    name: '照明弹',
    path: ['types', '照明弹'],
    kind: 'class',
  },
  {
    name: '开关脉冲器',
    path: ['types', '开关脉冲器'],
    kind: 'class',
  },
  {
    name: '压感开关',
    path: ['types', '压感开关'],
    kind: 'class',
  },
  {
    name: '红蓝开关',
    path: ['types', '红蓝开关'],
    kind: 'class',
  },
  {
    name: '绿紫开关',
    path: ['types', '绿紫开关'],
    kind: 'class',
  },
  {
    name: '红砖块',
    path: ['types', '红砖块'],
    kind: 'class',
  },
  {
    name: '蓝砖块',
    path: ['types', '蓝砖块'],
    kind: 'class',
  },
  {
    name: '绿砖块',
    path: ['types', '绿砖块'],
    kind: 'class',
  },
  {
    name: '紫砖块',
    path: ['types', '紫砖块'],
    kind: 'class',
  },
  {
    name: '挑战石碑',
    path: ['types', '挑战石碑'],
    kind: 'class',
  },
  {
    name: '剧毒匕首',
    path: ['types', '剧毒匕首'],
    kind: 'class',
  },
  {
    name: '荆棘鞭',
    path: ['types', '荆棘鞭'],
    kind: 'class',
  },
  {
    name: '回旋镖',
    path: ['types', '回旋镖'],
    kind: 'class',
  },
  {
    name: '闪电链法杖',
    path: ['types', '闪电链法杖'],
    kind: 'class',
  },
  {
    name: '大地猛击锤',
    path: ['types', '大地猛击锤'],
    kind: 'class',
  },
  {
    name: '穿云箭',
    path: ['types', '穿云箭'],
    kind: 'class',
  },
  {
    name: '守卫者盔甲',
    path: ['types', '守卫者盔甲'],
    kind: 'class',
  },
  {
    name: '钢制长剑',
    path: ['types', '钢制长剑'],
    kind: 'class',
  },
  {
    name: '橡木法杖',
    path: ['types', '橡木法杖'],
    kind: 'class',
  },
  {
    name: '沉浸式传送门',
    path: ['types', '沉浸式传送门'],
    kind: 'class',
  },
  {
    name: '冲撞牛角',
    path: ['types', '冲撞牛角'],
    kind: 'class',
  },
  {
    name: '护卫种子',
    path: ['types', '护卫种子'],
    kind: 'class',
  },
  {
    name: '护卫植物',
    path: ['types', '护卫植物'],
    kind: 'class',
  },
  {
    name: '远射种子',
    path: ['types', '远射种子'],
    kind: 'class',
  },
  {
    name: '远射植物',
    path: ['types', '远射植物'],
    kind: 'class',
  },
  {
    name: '追踪风弹',
    path: ['types', '追踪风弹'],
    kind: 'class',
  },
  {
    name: '泉水',
    path: ['types', '泉水'],
    kind: 'class',
  },
  {
    name: '书架',
    path: ['types', '书架'],
    kind: 'class',
  },
  {
    name: '神偷手',
    path: ['types', '神偷手'],
    kind: 'class',
  },
  {
    name: '迅捷卷轴',
    path: ['types', '迅捷卷轴'],
    kind: 'class',
  },
  {
    name: '神秘卷轴',
    path: ['types', '神秘卷轴'],
    kind: 'class',
  },
  {
    name: '贪婪卷轴',
    path: ['types', '贪婪卷轴'],
    kind: 'class',
  },
  {
    name: '清净卷轴',
    path: ['types', '清净卷轴'],
    kind: 'class',
  },
  {
    name: '金币手枪',
    path: ['types', '金币手枪'],
    kind: 'class',
  },
  {
    name: '附魔卷轴',
    path: ['types', '附魔卷轴'],
    kind: 'class',
  },
  {
    name: '易位卷轴',
    path: ['types', '易位卷轴'],
    kind: 'class',
  },
  {
    name: '灌木丛',
    path: ['types', '灌木丛'],
    kind: 'class',
  },
  {
    name: '雷电法杖',
    path: ['types', '雷电法杖'],
    kind: 'class',
  },
  {
    name: '太阳卷轴',
    path: ['types', '太阳卷轴'],
    kind: 'class',
  },
  {
    name: '跃迁卷轴',
    path: ['types', '跃迁卷轴'],
    kind: 'class',
  },
  {
    name: '真言卷轴',
    path: ['types', '真言卷轴'],
    kind: 'class',
  },
  {
    name: '恐惧魔杖',
    path: ['types', '恐惧魔杖'],
    kind: 'class',
  },
  {
    name: '调试输入数据',
    path: ['state', 'editor', '调试输入数据'],
    kind: 'let',
  },
  {
    name: '调试无限生命',
    path: ['state', 'editor', '调试无限生命'],
    kind: 'let',
  },
  {
    name: '调试无限能量',
    path: ['state', 'editor', '调试无限能量'],
    kind: 'let',
  },
  {
    name: '调试工具',
    path: ['types', '调试工具'],
    kind: 'class',
  },
  {
    name: '磁铁',
    path: ['types', '磁铁'],
    kind: 'class',
  },
  {
    name: '陷阱基类',
    path: ['types', '陷阱基类'],
    kind: 'class',
  },
  {
    name: '隐形落石陷阱',
    path: ['types', '隐形落石陷阱'],
    kind: 'class',
  },
  {
    name: '隐形地刺陷阱',
    path: ['types', '隐形地刺陷阱'],
    kind: 'class',
  },
  {
    name: '隐形毒气陷阱',
    path: ['types', '隐形毒气陷阱'],
    kind: 'class',
  },
  {
    name: '隐形失明陷阱',
    path: ['types', '隐形失明陷阱'],
    kind: 'class',
  },
  {
    name: '召唤怪物陷阱',
    path: ['types', '召唤怪物陷阱'],
    kind: 'class',
  },
  {
    name: '烈焰触发陷阱',
    path: ['types', '烈焰触发陷阱'],
    kind: 'class',
  },
  {
    name: '隐形虫洞陷阱',
    path: ['types', '隐形虫洞陷阱'],
    kind: 'class',
  },
  {
    name: '远射陷阱',
    path: ['types', '远射陷阱'],
    kind: 'class',
  },
  {
    name: '狙击金币枪',
    path: ['types', '狙击金币枪'],
    kind: 'class',
  },
  {
    name: '便携障碍物',
    path: ['types', '便携障碍物'],
    kind: 'class',
  },
  {
    name: '已放置的障碍物',
    path: ['types', '已放置的障碍物'],
    kind: 'class',
  },
  {
    name: '洗身砚',
    path: ['types', '洗身砚'],
    kind: 'class',
  },
  {
    name: '岩浆',
    path: ['types', '岩浆'],
    kind: 'class',
  },
  {
    name: '黑曜石',
    path: ['types', '黑曜石'],
    kind: 'class',
  },
  {
    name: '岩浆桶',
    path: ['types', '岩浆桶'],
    kind: 'class',
  },
  {
    name: '水桶',
    path: ['types', '水桶'],
    kind: 'class',
  },
  {
    name: '空桶',
    path: ['types', '空桶'],
    kind: 'class',
  },
  {
    name: '冰桶',
    path: ['types', '冰桶'],
    kind: 'class',
  },
  {
    name: '血水桶',
    path: ['types', '血水桶'],
    kind: 'class',
  },
  {
    name: '水鞋',
    path: ['types', '水鞋'],
    kind: 'class',
  },
  {
    name: '时空罗盘',
    path: ['types', '时空罗盘'],
    kind: 'class',
  },
  {
    name: '毒气',
    path: ['types', '毒气'],
    kind: 'class',
  },
  {
    name: '毒气瓶',
    path: ['types', '毒气瓶'],
    kind: 'class',
  },
  {
    name: '万能钥匙',
    path: ['types', '万能钥匙'],
    kind: 'class',
  },
  {
    name: '陨石法杖',
    path: ['types', '陨石法杖'],
    kind: 'class',
  },
  {
    name: '配方卷轴',
    path: ['types', '配方卷轴'],
    kind: 'class',
  },
  {
    name: '湮灭卷轴',
    path: ['types', '湮灭卷轴'],
    kind: 'class',
  },
  {
    name: '秘银锁甲',
    path: ['types', '秘银锁甲'],
    kind: 'class',
  },
  {
    name: '防化服',
    path: ['types', '防化服'],
    kind: 'class',
  },
  {
    name: '钢制板甲',
    path: ['types', '钢制板甲'],
    kind: 'class',
  },
  {
    name: '锅盖',
    path: ['types', '锅盖'],
    kind: 'class',
  },
  {
    name: '冰盾',
    path: ['types', '冰盾'],
    kind: 'class',
  },
  {
    name: '纵火狂',
    path: ['types', '纵火狂'],
    kind: 'class',
  },
  {
    name: '存档点',
    path: ['types', '存档点'],
    kind: 'class',
  },
  {
    name: '重铸台',
    path: ['types', '重铸台'],
    kind: 'class',
  },
  {
    name: '火把',
    path: ['types', '火把'],
    kind: 'class',
  },
  {
    name: '喷火枪',
    path: ['types', '喷火枪'],
    kind: 'class',
  },
  {
    name: '斜方刀',
    path: ['types', '斜方刀'],
    kind: 'class',
  },
  {
    name: '神龛',
    path: ['types', '神龛'],
    kind: 'class',
  },
  {
    name: '神秘商人',
    path: ['types', '神秘商人'],
    kind: 'class',
  },
  {
    name: '探险家',
    path: ['types', '探险家'],
    kind: 'class',
  },
  {
    name: '赌徒',
    path: ['types', '赌徒'],
    kind: 'class',
  },
  {
    name: '佣兵契约',
    path: ['types', '佣兵契约'],
    kind: 'class',
  },
  {
    name: '佣兵单位',
    path: ['types', '佣兵单位'],
    kind: 'class',
  },
  {
    name: '自定义NPC',
    path: ['types', '自定义NPC'],
    kind: 'class',
  },
  {
    name: '许愿井',
    path: ['types', '许愿井'],
    kind: 'class',
  },
  {
    name: '蛛网',
    path: ['types', '蛛网'],
    kind: 'class',
  },
  {
    name: '渔网陷阱',
    path: ['types', '渔网陷阱'],
    kind: 'class',
  },
  {
    name: '渔网',
    path: ['types', '渔网'],
    kind: 'class',
  },
  {
    name: '充能魔杖',
    path: ['types', '充能魔杖'],
    kind: 'class',
  },
  {
    name: '魔力远射植物',
    path: ['types', '魔力远射植物'],
    kind: 'class',
  },
  {
    name: '时间卷轴',
    path: ['types', '时间卷轴'],
    kind: 'class',
  },
  {
    name: '潜行靴子',
    path: ['types', '潜行靴子'],
    kind: 'class',
  },
  {
    name: '钩索',
    path: ['types', '钩索'],
    kind: 'class',
  },
  {
    name: '嗜血战斧',
    path: ['types', '嗜血战斧'],
    kind: 'class',
  },
  {
    name: '祭坛类',
    path: ['types', '祭坛类'],
    kind: 'class',
  },
  {
    name: '物品祭坛',
    path: ['types', '物品祭坛'],
    kind: 'class',
  },
  {
    name: '耐久祭坛',
    path: ['types', '耐久祭坛'],
    kind: 'class',
  },
  {
    name: '背包扩容祭坛',
    path: ['types', '背包扩容祭坛'],
    kind: 'class',
  },
  {
    name: '灵能盾牌',
    path: ['types', '灵能盾牌'],
    kind: 'class',
  },
  {
    name: '毒液物品',
    path: ['types', '毒液物品'],
    kind: 'class',
  },
  {
    name: '饰品',
    path: ['types', '饰品'],
    kind: 'class',
  },
  {
    name: '陷阱先锋饰品',
    path: ['types', '陷阱先锋饰品'],
    kind: 'class',
  },
  {
    name: '飞毛腿饰品',
    path: ['types', '飞毛腿饰品'],
    kind: 'class',
  },
  {
    name: '瞬间移动饰品',
    path: ['types', '瞬间移动饰品'],
    kind: 'class',
  },
  {
    name: '博士之卷饰品',
    path: ['types', '博士之卷饰品'],
    kind: 'class',
  },
  {
    name: '恢复之心饰品',
    path: ['types', '恢复之心饰品'],
    kind: 'class',
  },
  {
    name: '以牙还牙饰品',
    path: ['types', '以牙还牙饰品'],
    kind: 'class',
  },
  {
    name: '嗅探之鼻饰品',
    path: ['types', '嗅探之鼻饰品'],
    kind: 'class',
  },
  {
    name: '宠物',
    path: ['types', '宠物'],
    kind: 'class',
  },
  {
    name: '马',
    path: ['types', '马'],
    kind: 'class',
  },
  {
    name: '熊猫',
    path: ['types', '熊猫'],
    kind: 'class',
  },
  {
    name: '火蜥蜴',
    path: ['types', '火蜥蜴'],
    kind: 'class',
  },
  {
    name: '定位器地图',
    path: ['types', '定位器地图'],
    kind: 'class',
  },
  {
    name: '烟雾弹',
    path: ['types', '烟雾弹'],
    kind: 'class',
  },
  {
    name: '烟雾',
    path: ['types', '烟雾'],
    kind: 'class',
  },
  {
    name: '水母',
    path: ['types', '水母'],
    kind: 'class',
  },
  {
    name: '魔法水晶',
    path: ['types', '魔法水晶'],
    kind: 'class',
  },
  {
    name: '旗帜',
    path: ['types', '旗帜'],
    kind: 'class',
  },
  {
    name: '符文圈',
    path: ['types', '符文圈'],
    kind: 'class',
  },
  {
    name: '游戏开始时间',
    path: ['state', 'game', '游戏开始时间'],
    kind: 'let',
  },
  {
    name: '奖杯物品',
    path: ['types', '奖杯物品'],
    kind: 'class',
  },
  {
    name: '游戏事件日志',
    path: ['state', 'ui', '游戏事件日志'],
    kind: 'let',
  },
  {
    name: '获取结局评级',
    path: ['rules', 'input', '获取结局评级'],
    kind: 'function',
  },
  {
    name: '生成结算粒子',
    path: ['rules', 'input', '生成结算粒子'],
    kind: 'function',
  },
  {
    name: '显示结算界面',
    path: ['rules', 'input', '显示结算界面'],
    kind: 'function',
  },
  {
    name: '魔法师法杖',
    path: ['types', '魔法师法杖'],
    kind: 'class',
  },
  {
    name: '大师附魔卷轴',
    path: ['types', '大师附魔卷轴'],
    kind: 'class',
  },
  {
    name: '小书魔',
    path: ['types', '小书魔'],
    kind: 'class',
  },
  {
    name: '罐子',
    path: ['types', '罐子'],
    kind: 'class',
  },
  {
    name: '空罐子',
    path: ['types', '空罐子'],
    kind: 'class',
  },
  {
    name: '吸能种子',
    path: ['types', '吸能种子'],
    kind: 'class',
  },
  {
    name: '能量草',
    path: ['types', '能量草'],
    kind: 'class',
  },
  {
    name: '栅栏',
    path: ['types', '栅栏'],
    kind: 'class',
  },
  {
    name: '木栅栏',
    path: ['types', '木栅栏'],
    kind: 'class',
  },
  {
    name: '石栅栏',
    path: ['types', '石栅栏'],
    kind: 'class',
  },
  {
    name: '铁栅栏',
    path: ['types', '铁栅栏'],
    kind: 'class',
  },
  {
    name: '火焰物品',
    path: ['types', '火焰物品'],
    kind: 'class',
  },
  {
    name: '寻宝戒指',
    path: ['types', '寻宝戒指'],
    kind: 'class',
  },
  {
    name: '传送门',
    path: ['types', '传送门'],
    kind: 'class',
  },
  {
    name: '折跃门',
    path: ['types', '折跃门'],
    kind: 'class',
  },
  {
    name: '炸弹',
    path: ['types', '炸弹'],
    kind: 'class',
  },
  {
    name: '引爆烟雾网络',
    path: ['rules', 'input', '引爆烟雾网络'],
    kind: 'function',
  },
  {
    name: '药水弹',
    path: ['types', '药水弹'],
    kind: 'class',
  },
  {
    name: '药水桶',
    path: ['types', '药水桶'],
    kind: 'class',
  },
  {
    name: '药水液',
    path: ['types', '药水液'],
    kind: 'class',
  },
  {
    name: '文本展示框',
    path: ['types', '文本展示框'],
    kind: 'class',
  },
  {
    name: '垃圾桶',
    path: ['types', '垃圾桶'],
    kind: 'class',
  },
  {
    name: '推箱子箱子',
    path: ['types', '推箱子箱子'],
    kind: 'class',
  },
  {
    name: '推箱子目标',
    path: ['types', '推箱子目标'],
    kind: 'class',
  },
  {
    name: '告示牌',
    path: ['types', '告示牌'],
    kind: 'class',
  },
  {
    name: '侦测器',
    path: ['types', '侦测器'],
    kind: 'class',
  },
  {
    name: '发生器',
    path: ['types', '发生器'],
    kind: 'class',
  },
  {
    name: '箭头',
    path: ['types', '箭头'],
    kind: 'class',
  },
  {
    name: '临时墙壁计时器',
    path: ['types', '临时墙壁计时器'],
    kind: 'class',
  },
  {
    name: '界面元素基类',
    path: ['types', '界面元素基类'],
    kind: 'class',
  },
  {
    name: '文本元素',
    path: ['types', '文本元素'],
    kind: 'class',
  },
  {
    name: '进度条元素',
    path: ['types', '进度条元素'],
    kind: 'class',
  },
  {
    name: '怪物追踪提示',
    path: ['data', '怪物追踪提示'],
    kind: 'const',
  },
  {
    name: '击杀提示',
    path: ['data', '击杀提示'],
    kind: 'const',
  },
  {
    name: 'setFill',
    path: ['rules', 'canvas', 'setFill'],
    kind: 'function',
  },
  {
    name: 'setStroke',
    path: ['rules', 'canvas', 'setStroke'],
    kind: 'function',
  },
  {
    name: 'setLineWidth',
    path: ['rules', 'canvas', 'setLineWidth'],
    kind: 'function',
  },
  {
    name: 'setFont',
    path: ['rules', 'canvas', 'setFont'],
    kind: 'function',
  },
  {
    name: 'setAlign',
    path: ['rules', 'canvas', 'setAlign'],
    kind: 'function',
  },
  {
    name: 'setShadow',
    path: ['rules', 'canvas', 'setShadow'],
    kind: 'function',
  },
  {
    name: '字体预设',
    path: ['data', '字体预设'],
    kind: 'const',
  },
  {
    name: '获取字体预设',
    path: ['rules', 'canvas', '获取字体预设'],
    kind: 'function',
  },
  {
    name: '同步Ctx缓存到真实值',
    path: ['rules', 'canvas', '同步Ctx缓存到真实值'],
    kind: 'function',
  },
  {
    name: '单元格',
    path: ['types', '单元格'],
    kind: 'class',
  },
  {
    name: 'drawPath',
    path: ['rules', 'pathOverlay', 'drawPath'],
    kind: 'function',
  },
  {
    name: 'resizeTimer',
    path: ['state', 'game', 'resizeTimer'],
    kind: 'let',
  },
  {
    name: 'handleResize',
    path: ['rules', 'input', 'handleResize'],
    kind: 'function',
  },
  {
    name: '开始移动',
    path: ['rules', 'input', '开始移动'],
    kind: 'function',
  },
  {
    name: '控制键处理移动',
    path: ['rules', 'input', '控制键处理移动'],
    kind: 'function',
  },
  {
    name: '停止移动',
    path: ['rules', 'input', '停止移动'],
    kind: 'function',
  },
  {
    name: '显示HUD',
    path: ['rules', 'input', '显示HUD'],
    kind: 'function',
  },
  {
    name: '隐藏HUD',
    path: ['rules', 'input', '隐藏HUD'],
    kind: 'function',
  },
  {
    name: '切换HUD模式',
    path: ['rules', 'input', '切换HUD模式'],
    kind: 'function',
  },
  {
    name: '触发HUD显示',
    path: ['rules', 'input', '触发HUD显示'],
    kind: 'function',
  },
  {
    name: '添加控制事件',
    path: ['data', '添加控制事件'],
    kind: 'const',
  },
  {
    name: '深度比较',
    path: ['rules', 'input', '深度比较'],
    kind: 'function',
  },
  {
    name: '更新界面状态',
    path: ['rules', 'canvas', '更新界面状态'],
    kind: 'function',
  },
  {
    name: '初始化canvas',
    path: ['rules', 'canvas', '初始化canvas'],
    kind: 'function',
  },
  {
    name: '回溯路径',
    path: ['rules', 'generation', '回溯路径'],
    kind: 'function',
  },
  {
    name: '生成红蓝开关谜题',
    path: ['rules', 'generation', '生成红蓝开关谜题'],
    kind: 'function',
  },
  {
    name: '生成地牢',
    path: ['rules', 'generation', '生成地牢'],
    kind: 'function',
  },
  {
    name: '生成迷宫地牢',
    path: ['rules', 'generation', '生成迷宫地牢'],
    kind: 'function',
  },
  {
    name: '移除死胡同',
    path: ['rules', 'generation', '移除死胡同'],
    kind: 'function',
  },
  {
    name: '确保所有房间均已连接',
    path: ['rules', 'generation', '确保所有房间均已连接'],
    kind: 'function',
  },
  {
    name: '放置房间群',
    path: ['rules', 'generation', '放置房间群'],
    kind: 'function',
  },
  {
    name: '填充迷宫',
    path: ['rules', 'generation', '填充迷宫'],
    kind: 'function',
  },
  {
    name: '生长树算法',
    path: ['rules', 'generation', '生长树算法'],
    kind: 'function',
  },
  {
    name: '连接所有区域',
    path: ['rules', 'generation', '连接所有区域'],
    kind: 'function',
  },
  {
    name: '_放置门',
    path: ['rules', 'generation', '_放置门'],
    kind: 'function',
  },
  {
    name: '最终化地牢',
    path: ['rules', 'generation', '最终化地牢'],
    kind: 'function',
  },
  {
    name: '生成陷阱',
    path: ['rules', 'generation', '生成陷阱'],
    kind: 'function',
  },
  {
    name: '计算距离图',
    path: ['rules', 'generation', '计算距离图'],
    kind: 'function',
  },
  {
    name: '寻找可放置位置',
    path: ['rules', 'generation', '寻找可放置位置'],
    kind: 'function',
  },
  {
    name: '生成罐子房间内容',
    path: ['rules', 'generation', '生成罐子房间内容'],
    kind: 'function',
  },
  {
    name: '生成植物房间内容',
    path: ['rules', 'generation', '生成植物房间内容'],
    kind: 'function',
  },
  {
    name: '生成药水房内容',
    path: ['rules', 'generation', '生成药水房内容'],
    kind: 'function',
  },
  {
    name: '生成书库房间内容',
    path: ['rules', 'generation', '生成书库房间内容'],
    kind: 'function',
  },
  {
    name: '瓦片类型',
    path: ['data', '瓦片类型'],
    kind: 'const',
  },
  {
    name: '方向',
    path: ['data', '方向'],
    kind: 'const',
  },
  {
    name: '状态节点',
    path: ['types', '状态节点'],
    kind: 'class',
  },
  {
    name: '状态',
    path: ['types', '状态'],
    kind: 'class',
  },
  {
    name: '求解器',
    path: ['types', '求解器'],
    kind: 'class',
  },
  {
    name: '关卡生成',
    path: ['types', '关卡生成'],
    kind: 'class',
  },
  {
    name: '关卡质量评估器',
    path: ['types', '关卡质量评估器'],
    kind: 'class',
  },
  {
    name: '推箱子关卡生成器',
    path: ['types', '推箱子关卡生成器'],
    kind: 'class',
  },
  {
    name: '生成推箱子谜题',
    path: ['rules', 'sokoban', '生成推箱子谜题'],
    kind: 'function',
  },
  {
    name: '检查推箱子解谜完成',
    path: ['rules', 'sokoban', '检查推箱子解谜完成'],
    kind: 'function',
  },
  {
    name: '解谜成功_推箱子',
    path: ['rules', 'sokoban', '解谜成功_推箱子'],
    kind: 'function',
  },
  {
    name: '解谜成功',
    path: ['rules', 'rooms', '解谜成功'],
    kind: 'function',
  },
  {
    name: '推箱子任务列表',
    path: ['state', 'game', '推箱子任务列表'],
    kind: 'let',
  },
  {
    name: '生成特殊房间',
    path: ['rules', 'rooms', '生成特殊房间'],
    kind: 'function',
  },
  {
    name: '显示等待界面',
    path: ['rules', 'loading', '显示等待界面'],
    kind: 'function',
  },
  {
    name: '隐藏等待界面',
    path: ['rules', 'loading', '隐藏等待界面'],
    kind: 'function',
  },
  {
    name: '生成寻宝戒指',
    path: ['rules', 'rooms', '生成寻宝戒指'],
    kind: 'function',
  },
  {
    name: '连接特殊房间',
    path: ['rules', 'rooms', '连接特殊房间'],
    kind: 'function',
  },
  {
    name: '生成墙壁',
    path: ['rules', 'rooms', '生成墙壁'],
    kind: 'function',
  },
  {
    name: '添加额外走廊',
    path: ['rules', 'rooms', '添加额外走廊'],
    kind: 'function',
  },
  {
    name: '恢复挑战区域',
    path: ['rules', 'rooms', '恢复挑战区域'],
    kind: 'function',
  },
  {
    name: '生成奖励',
    path: ['rules', 'rooms', '生成奖励'],
    kind: 'function',
  },
  {
    name: '应用难度预设',
    path: ['rules', 'rooms', '应用难度预设'],
    kind: 'function',
  },
  {
    name: '上次死亡地点',
    path: ['state', 'game', '上次死亡地点'],
    kind: 'let',
  },
  {
    name: '处理创意关卡死亡事件',
    path: ['rules', 'lifecycle', '处理创意关卡死亡事件'],
    kind: 'function',
  },
  {
    name: '玩家死亡',
    path: ['rules', 'lifecycle', '玩家死亡'],
    kind: 'function',
  },
  {
    name: '显示死亡界面',
    path: ['rules', 'lifecycle', '显示死亡界面'],
    kind: 'function',
  },
  {
    name: '生成物品',
    path: ['rules', 'spawning', '生成物品'],
    kind: 'function',
  },
  {
    name: '怪物引入计划',
    path: ['state', 'world', '怪物引入计划'],
    kind: 'let',
  },
  {
    name: '生成怪物引入计划',
    path: ['rules', 'spawning', '生成怪物引入计划'],
    kind: 'function',
  },
  {
    name: '生成怪物',
    path: ['rules', 'spawning', '生成怪物'],
    kind: 'function',
  },
  {
    name: '加权随机选择',
    path: ['rules', 'spawning', '加权随机选择'],
    kind: 'function',
  },
  {
    name: '生成死亡粒子',
    path: ['rules', 'lifecycle', '生成死亡粒子'],
    kind: 'function',
  },
  {
    name: '处理重生',
    path: ['rules', 'lifecycle', '处理重生'],
    kind: 'function',
  },
  {
    name: '切换楼层',
    path: ['rules', 'floors', '切换楼层'],
    kind: 'function',
  },
  {
    name: '显示编辑器教程',
    path: ['rules', 'editorTutorial', '显示编辑器教程'],
    kind: 'function',
  },
  {
    name: '关闭编辑器教程',
    path: ['rules', 'editorTutorial', '关闭编辑器教程'],
    kind: 'function',
  },
  {
    name: '更新编辑器教程内容',
    path: ['rules', 'editorTutorial', '更新编辑器教程内容'],
    kind: 'function',
  },
  {
    name: '保存传送点',
    path: ['rules', 'teleport', '保存传送点'],
    kind: 'function',
  },
  {
    name: '打开传送菜单',
    path: ['rules', 'teleport', '打开传送菜单'],
    kind: 'function',
  },
  {
    name: '刷新传送菜单',
    path: ['rules', 'teleport', '刷新传送菜单'],
    kind: 'function',
  },
  {
    name: '关闭传送菜单',
    path: ['rules', 'teleport', '关闭传送菜单'],
    kind: 'function',
  },
  {
    name: '执行传送',
    path: ['rules', 'teleport', '执行传送'],
    kind: 'function',
  },
  {
    name: '删除传送点',
    path: ['rules', 'teleport', '删除传送点'],
    kind: 'function',
  },
  {
    name: '放置楼梯',
    path: ['rules', 'rooms', '放置楼梯'],
    kind: 'function',
  },
  {
    name: '生成金币',
    path: ['rules', 'rooms', '生成金币'],
    kind: 'function',
  },
  {
    name: '区域是否空闲',
    path: ['rules', 'rooms', '区域是否空闲'],
    kind: 'function',
  },
  {
    name: '放置房间',
    path: ['rules', 'rooms', '放置房间'],
    kind: 'function',
  },
  {
    name: '更新房间墙壁',
    path: ['rules', 'rooms', '更新房间墙壁'],
    kind: 'function',
  },
  {
    name: '处理上锁的门',
    path: ['rules', 'rooms', '处理上锁的门'],
    kind: 'function',
  },
  {
    name: '生成钥匙',
    path: ['rules', 'rooms', '生成钥匙'],
    kind: 'function',
  },
  {
    name: '寻找房间入口',
    path: ['rules', 'rooms', '寻找房间入口'],
    kind: 'function',
  },
  {
    name: '连接房间',
    path: ['rules', 'rooms', '连接房间'],
    kind: 'function',
  },
  {
    name: '生成走廊',
    path: ['rules', 'rooms', '生成走廊'],
    kind: 'function',
  },
  {
    name: '是否在任意房间内',
    path: ['rules', 'rooms', '是否在任意房间内'],
    kind: 'function',
  },
  {
    name: '放置门',
    path: ['rules', 'rooms', '放置门'],
    kind: 'function',
  },
  {
    name: 'randomlySetOneWayDirection',
    path: ['rules', 'rooms', 'randomlySetOneWayDirection'],
    kind: 'function',
  },
  {
    name: 'getMoveDirection',
    path: ['rules', 'geometry', 'getMoveDirection'],
    kind: 'function',
  },
  {
    name: '触发游戏事件',
    path: ['rules', 'events', '触发游戏事件'],
    kind: 'function',
  },
  {
    name: '放置物品到房间',
    path: ['rules', 'placement', '放置物品到房间'],
    kind: 'function',
  },
  {
    name: '放置物品到单元格',
    path: ['rules', 'placement', '放置物品到单元格'],
    kind: 'function',
  },
  {
    name: '位置是否可用',
    path: ['rules', 'placement', '位置是否可用'],
    kind: 'function',
  },
  {
    name: '互动按钮长按定时器',
    path: ['state', 'input', '互动按钮长按定时器'],
    kind: 'let',
  },
  {
    name: '互动按钮触摸移动',
    path: ['state', 'input', '互动按钮触摸移动'],
    kind: 'let',
  },
  {
    name: '互动按钮长按已触发',
    path: ['state', 'input', '互动按钮长按已触发'],
    kind: 'let',
  },
  {
    name: '互动按钮',
    path: ['view', '互动按钮'],
    kind: 'const',
  },
  {
    name: '尝试互动',
    path: ['rules', 'interaction', '尝试互动'],
    kind: 'function',
  },
  {
    name: '克隆物品',
    path: ['rules', 'cloning', '克隆物品'],
    kind: 'function',
  },
  {
    name: '获取周围怪物',
    path: ['rules', 'pathfinding', '获取周围怪物'],
    kind: 'function',
  },
  {
    name: '获取直线路径',
    path: ['rules', 'pathfinding', '获取直线路径'],
    kind: 'function',
  },
  {
    name: '获取可达格子',
    path: ['rules', 'pathfinding', '获取可达格子'],
    kind: 'function',
  },
  {
    name: '广度优先搜索路径',
    path: ['rules', 'pathfinding', '广度优先搜索路径'],
    kind: 'function',
  },
  {
    name: 'A星寻路',
    path: ['rules', 'pathfinding', 'A星寻路'],
    kind: 'function',
  },
  {
    name: '从终点回溯路径',
    path: ['rules', 'pathfinding', '从终点回溯路径'],
    kind: 'function',
  },
  {
    name: '检查视线',
    path: ['rules', 'pathfinding', '检查视线'],
    kind: 'function',
  },
  {
    name: '快速直线检查',
    path: ['rules', 'pathfinding', '快速直线检查'],
    kind: 'function',
  },
  {
    name: '获取移动方向',
    path: ['rules', 'pathfinding', '获取移动方向'],
    kind: 'function',
  },
  {
    name: '计划显示格子特效',
    path: ['rules', 'effects', '计划显示格子特效'],
    kind: 'function',
  },
  {
    name: '显示格子特效',
    path: ['rules', 'effects', '显示格子特效'],
    kind: 'function',
  },
  {
    name: '尝试进入特殊房间',
    path: ['rules', 'weather', '尝试进入特殊房间'],
    kind: 'function',
  },
  {
    name: '尝试执行吹动',
    path: ['rules', 'weather', '尝试执行吹动'],
    kind: 'function',
  },
  {
    name: '处理大风效果',
    path: ['rules', 'weather', '处理大风效果'],
    kind: 'function',
  },
  {
    name: '开始挑战',
    path: ['rules', 'challenges', '开始挑战'],
    kind: 'function',
  },
  {
    name: '刷新挑战房间下一波',
    path: ['rules', 'challenges', '刷新挑战房间下一波'],
    kind: 'function',
  },
  {
    name: '生成挑战房间怪物',
    path: ['rules', 'challenges', '生成挑战房间怪物'],
    kind: 'function',
  },
  {
    name: '完成挑战',
    path: ['rules', 'challenges', '完成挑战'],
    kind: 'function',
  },
  {
    name: '处理挑战失败',
    path: ['rules', 'challenges', '处理挑战失败'],
    kind: 'function',
  },
  {
    name: '获取方向中文',
    path: ['rules', 'turns', '获取方向中文'],
    kind: 'function',
  },
  {
    name: '显示升级界面',
    path: ['rules', 'turns', '显示升级界面'],
    kind: 'function',
  },
  {
    name: '处理宠物着陆效果',
    path: ['rules', 'turns', '处理宠物着陆效果'],
    kind: 'function',
  },
  {
    name: '处理回合逻辑',
    path: ['rules', 'turns', '处理回合逻辑'],
    kind: 'function',
  },
  {
    name: '处理玩家着陆效果',
    path: ['rules', 'turns', '处理玩家着陆效果'],
    kind: 'function',
  },
  {
    name: '更新洞穴视野',
    path: ['rules', 'turns', '更新洞穴视野'],
    kind: 'function',
  },
  {
    name: '处理单向房间',
    path: ['rules', 'turns', '处理单向房间'],
    kind: 'function',
  },
  {
    name: '获取实际移动步数',
    path: ['rules', 'movement', '获取实际移动步数'],
    kind: 'function',
  },
  {
    name: '移动玩家',
    path: ['rules', 'movement', '移动玩家'],
    kind: 'function',
  },
  {
    name: '扣除能量',
    path: ['rules', 'energy', '扣除能量'],
    kind: 'function',
  },
  {
    name: '检查移动可行性',
    path: ['rules', 'movement', '检查移动可行性'],
    kind: 'function',
  },
  {
    name: '处理丢弃物品',
    path: ['rules', 'inventory', '处理丢弃物品'],
    kind: 'function',
  },
  {
    name: '处理天气效果',
    path: ['rules', 'weather', '处理天气效果'],
    kind: 'function',
  },
  {
    name: '是否靠近火源',
    path: ['rules', 'weather', '是否靠近火源'],
    kind: 'function',
  },
  {
    name: '解冻药水',
    path: ['rules', 'weather', '解冻药水'],
    kind: 'function',
  },
  {
    name: '处理严寒效果',
    path: ['rules', 'weather', '处理严寒效果'],
    kind: 'function',
  },
  {
    name: '处理雷暴效果',
    path: ['rules', 'weather', '处理雷暴效果'],
    kind: 'function',
  },
  {
    name: '融合区物品',
    path: ['state', 'game', '融合区物品'],
    kind: 'let',
  },
  {
    name: '融合结果',
    path: ['state', 'game', '融合结果'],
    kind: 'let',
  },
  {
    name: '融合配方列表',
    path: ['data', '融合配方列表'],
    kind: 'const',
  },
  {
    name: 'fusionGoldQuantities',
    path: ['state', 'game', 'fusionGoldQuantities'],
    kind: 'let',
  },
  {
    name: '添加到融合区',
    path: ['rules', 'fusion', '添加到融合区'],
    kind: 'function',
  },
  {
    name: '当前匹配的融合配方',
    path: ['state', 'game', '当前匹配的融合配方'],
    kind: 'let',
  },
  {
    name: '从融合区移除',
    path: ['rules', 'fusion', '从融合区移除'],
    kind: 'function',
  },
  {
    name: '执行融合',
    path: ['rules', 'fusion', '执行融合'],
    kind: 'function',
  },
  {
    name: '检查融合配方',
    path: ['rules', 'fusion', '检查融合配方'],
    kind: 'function',
  },
  {
    name: '更新融合窗口',
    path: ['rules', 'fusion', '更新融合窗口'],
    kind: 'function',
  },
  {
    name: '清空融合区',
    path: ['rules', 'fusion', '清空融合区'],
    kind: 'function',
  },
  {
    name: '已发现的程序生成配方',
    path: ['state', 'game', '已发现的程序生成配方'],
    kind: 'let',
  },
  {
    name: '程序生成配方列表',
    path: ['state', 'game', '程序生成配方列表'],
    kind: 'let',
  },
  {
    name: '生成单个随机融合配方',
    path: ['rules', 'recipes', '生成单个随机融合配方'],
    kind: 'function',
  },
  {
    name: '生成并放置随机配方卷轴',
    path: ['rules', 'recipes', '生成并放置随机配方卷轴'],
    kind: 'function',
  },
  {
    name: '合并Buff列表',
    path: ['rules', 'buffs', '合并Buff列表'],
    kind: 'function',
  },
  {
    name: '合并附魔列表',
    path: ['rules', 'buffs', '合并附魔列表'],
    kind: 'function',
  },
  {
    name: '哈希字符串',
    path: ['rules', 'buffs', '哈希字符串'],
    kind: 'function',
  },
  {
    name: '种子伪随机数',
    path: ['rules', 'buffs', '种子伪随机数'],
    kind: 'function',
  },
  {
    name: '是否为有效融合武器',
    path: ['rules', 'buffs', '是否为有效融合武器'],
    kind: 'function',
  },
  {
    name: '是否为有效融合材料',
    path: ['rules', 'buffs', '是否为有效融合材料'],
    kind: 'function',
  },
  {
    name: '计算融合Buff',
    path: ['rules', 'buffs', '计算融合Buff'],
    kind: 'function',
  },
  {
    name: '格式化Buff提示',
    path: ['rules', 'buffs', '格式化Buff提示'],
    kind: 'function',
  },
  {
    name: '伤害玩家',
    path: ['rules', 'combat', '伤害玩家'],
    kind: 'function',
  },
  {
    name: '更新武器冷却',
    path: ['rules', 'combat', '更新武器冷却'],
    kind: 'function',
  },
  {
    name: '寻找传送带最远可达点',
    path: ['rules', 'conveyors', '寻找传送带最远可达点'],
    kind: 'function',
  },
  {
    name: '处理传送带效果',
    path: ['rules', 'conveyors', '处理传送带效果'],
    kind: 'function',
  },
  {
    name: '处理怪物回合',
    path: ['rules', 'monsterTurns', '处理怪物回合'],
    kind: 'function',
  },
  {
    name: '切换日志显示',
    path: ['rules', 'inventory', '切换日志显示'],
    kind: 'function',
  },
  {
    name: '打开游戏内设置',
    path: ['rules', 'inventory', '打开游戏内设置'],
    kind: 'function',
  },
  {
    name: '切换背包显示',
    path: ['rules', 'inventory', '切换背包显示'],
    kind: 'function',
  },
  {
    name: '初始化背包事件监听',
    path: ['rules', 'inventory', '初始化背包事件监听'],
    kind: 'function',
  },
  {
    name: 'showGameInfo',
    path: ['rules', 'gameInfo', 'showGameInfo'],
    kind: 'function',
  },
  {
    name: 'hideGameInfo',
    path: ['rules', 'gameInfo', 'hideGameInfo'],
    kind: 'function',
  },
  {
    name: 'gameTitle',
    path: ['view', 'gameTitle'],
    kind: 'const',
  },
  {
    name: 'gameInfoOverlay',
    path: ['view', 'gameInfoOverlay'],
    kind: 'const',
  },
  {
    name: 'closeGameInfoBtn',
    path: ['view', 'closeGameInfoBtn'],
    kind: 'const',
  },
  {
    name: '获取玩家视野范围',
    path: ['rules', 'lighting', '获取玩家视野范围'],
    kind: 'function',
  },
  {
    name: '光源地图',
    path: ['state', 'game', '光源地图'],
    kind: 'let',
  },
  {
    name: '是否在光源范围内',
    path: ['rules', 'lighting', '是否在光源范围内'],
    kind: 'function',
  },
  {
    name: '更新光源地图',
    path: ['rules', 'lighting', '更新光源地图'],
    kind: 'function',
  },
  {
    name: '图标映射_原始',
    path: ['data', '图标映射_原始'],
    kind: 'const',
  },
  {
    name: '切换文本模式',
    path: ['rules', 'display', '切换文本模式'],
    kind: 'function',
  },
  {
    name: '切换动画',
    path: ['state', 'render', '切换动画'],
    kind: 'let',
  },
  {
    name: '切换动画模式',
    path: ['rules', 'display', '切换动画模式'],
    kind: 'function',
  },
  {
    name: '执行连发攻击',
    path: ['rules', 'equipment', '执行连发攻击'],
    kind: 'function',
  },
  {
    name: '使用装备槽物品',
    path: ['rules', 'equipment', '使用装备槽物品'],
    kind: 'function',
  },
  {
    name: '卸下装备槽物品',
    path: ['rules', 'equipment', '卸下装备槽物品'],
    kind: 'function',
  },
  {
    name: '处理销毁物品',
    path: ['rules', 'inventory', '处理销毁物品'],
    kind: 'function',
  },
  {
    name: '收集特效池',
    path: ['data', '收集特效池'],
    kind: 'const',
  },
  {
    name: '获取收集特效元素',
    path: ['rules', 'inventory', '获取收集特效元素'],
    kind: 'function',
  },
  {
    name: '回收收集特效元素',
    path: ['rules', 'inventory', '回收收集特效元素'],
    kind: 'function',
  },
  {
    name: '显示收集特效',
    path: ['rules', 'inventory', '显示收集特效'],
    kind: 'function',
  },
  {
    name: '尝试收集物品',
    path: ['rules', 'inventory', '尝试收集物品'],
    kind: 'function',
  },
  {
    name: '使用背包物品',
    path: ['rules', 'inventory', '使用背包物品'],
    kind: 'function',
  },
  {
    name: '应用命令行风格',
    path: ['rules', 'display', '应用命令行风格'],
    kind: 'function',
  },
  {
    name: '更新界面元素以适应风格',
    path: ['rules', 'display', '更新界面元素以适应风格'],
    kind: 'function',
  },
  {
    name: '获取墙壁字符',
    path: ['rules', 'display', '获取墙壁字符'],
    kind: 'function',
  },
  {
    name: '更新背包显示',
    path: ['rules', 'inventory', '更新背包显示'],
    kind: 'function',
  },
  {
    name: '初始化装备系统',
    path: ['rules', 'equipment', '初始化装备系统'],
    kind: 'function',
  },
  {
    name: '切换装备页',
    path: ['rules', 'equipment', '切换装备页'],
    kind: 'function',
  },
  {
    name: '更新装备显示',
    path: ['rules', 'equipment', '更新装备显示'],
    kind: 'function',
  },
  {
    name: '检查防化服防护',
    path: ['rules', 'combat', '检查防化服防护'],
    kind: 'function',
  },
  {
    name: '怪物放置物品',
    path: ['rules', 'placement', '放置附近怪物'],
    kind: 'function',
  },
  {
    name: '玩家放置物品',
    path: ['rules', 'placement', '玩家放置物品'],
    kind: 'function',
  },
  {
    name: '放置怪物到单元格',
    path: ['rules', 'placement', '放置怪物到单元格'],
    kind: 'function',
  },
  {
    name: '刷新房间内容',
    path: ['rules', 'chess', '刷新房间内容'],
    kind: 'function',
  },
  {
    name: '检查解谜是否成功',
    path: ['rules', 'chess', '检查解谜是否成功'],
    kind: 'function',
  },
  {
    name: '生成解谜棋盘',
    path: ['rules', 'chess', '生成解谜棋盘'],
    kind: 'function',
  },
  {
    name: '可以放置',
    path: ['rules', 'chess', '可以放置'],
    kind: 'function',
  },
  {
    name: '计算新增威胁格子数',
    path: ['rules', 'chess', '计算新增威胁格子数'],
    kind: 'function',
  },
  {
    name: '显示通知',
    path: ['rules', 'notifications', '显示通知'],
    kind: 'function',
  },
  {
    name: '生成天气效果',
    path: ['rules', 'weather', '生成天气效果'],
    kind: 'function',
  },
  {
    name: '放置巨人',
    path: ['rules', 'placement', '放置巨人'],
    kind: 'function',
  },
  {
    name: '处理诡魅房间刷新',
    path: ['rules', 'weather', '处理诡魅房间刷新'],
    kind: 'function',
  },
  {
    name: '获取视野内房间ID',
    path: ['rules', 'weather', '获取视野内房间ID'],
    kind: 'function',
  },
  {
    name: '隐藏通知',
    path: ['rules', 'notifications', '隐藏通知'],
    kind: 'function',
  },
  {
    name: '添加日志',
    path: ['rules', 'notifications', '添加日志'],
    kind: 'function',
  },
  {
    name: '收纳通知',
    path: ['rules', 'notifications', '收纳通知'],
    kind: 'function',
  },
  {
    name: '关闭重铸界面',
    path: ['rules', 'reforging', '关闭重铸界面'],
    kind: 'function',
  },
  {
    name: '显示修复界面',
    path: ['rules', 'reforging', '显示修复界面'],
    kind: 'function',
  },
  {
    name: '关闭修复界面',
    path: ['rules', 'reforging', '关闭修复界面'],
    kind: 'function',
  },
  {
    name: '执行修复',
    path: ['rules', 'reforging', '执行修复'],
    kind: 'function',
  },
  {
    name: '执行重铸',
    path: ['rules', 'reforging', '执行重铸'],
    kind: 'function',
  },
  {
    name: '扣除金币',
    path: ['rules', 'reforging', '扣除金币'],
    kind: 'function',
  },
  {
    name: '触发扣血特效',
    path: ['rules', 'indicators', '触发扣血特效'],
    kind: 'function',
  },
  {
    name: '指示器缓存',
    path: ['state', 'game', '指示器缓存'],
    kind: 'let',
  },
  {
    name: '画布缓存',
    path: ['view', '画布缓存'],
    kind: 'const',
  },
  {
    name: '画布缓存Rect',
    path: ['data', '画布缓存Rect'],
    kind: 'const',
  },
  {
    name: '计算精确边缘位置',
    path: ['rules', 'indicators', '计算精确边缘位置'],
    kind: 'function',
  },
  {
    name: '更新物体指示器',
    path: ['rules', 'indicators', '更新物体指示器'],
    kind: 'function',
  },
  {
    name: 'hexToRgba',
    path: ['rules', 'colors', 'hexToRgba'],
    kind: 'function',
  },
  {
    name: 'hexToRgb',
    path: ['rules', 'colors', 'hexToRgb'],
    kind: 'function',
  },
  {
    name: 'blendColors',
    path: ['rules', 'colors', 'blendColors'],
    kind: 'function',
  },
  {
    name: '打开收购窗口',
    path: ['rules', 'trading', '打开收购窗口'],
    kind: 'function',
  },
  {
    name: '关闭收购窗口',
    path: ['rules', 'trading', '关闭收购窗口'],
    kind: 'function',
  },
  {
    name: '尝试出售',
    path: ['rules', 'trading', '尝试出售'],
    kind: 'function',
  },
  {
    name: '打开交易窗口',
    path: ['rules', 'trading', '打开交易窗口'],
    kind: 'function',
  },
  {
    name: '尝试购买',
    path: ['rules', 'trading', '尝试购买'],
    kind: 'function',
  },
  {
    name: '关闭交易窗口',
    path: ['rules', 'trading', '关闭交易窗口'],
    kind: 'function',
  },
  {
    name: '进入教程层',
    path: ['rules', 'tutorial', '进入教程层'],
    kind: 'function',
  },
  {
    name: '跳过教程',
    path: ['rules', 'tutorial', '跳过教程'],
    kind: 'function',
  },
  {
    name: '重置玩家状态',
    path: ['rules', 'tutorial', '重置玩家状态'],
    kind: 'function',
  },
  {
    name: '生成教程地牢',
    path: ['rules', 'tutorial', '生成教程地牢'],
    kind: 'function',
  },
  {
    name: '显示教程提示',
    path: ['rules', 'tutorial', '显示教程提示'],
    kind: 'function',
  },
  {
    name: '打开教程回放窗口',
    path: ['rules', 'tutorial', '打开教程回放窗口'],
    kind: 'function',
  },
  {
    name: '获取上一个有效阶段',
    path: ['rules', 'tutorial', '获取上一个有效阶段'],
    kind: 'function',
  },
  {
    name: '获取下一个有效阶段',
    path: ['rules', 'tutorial', '获取下一个有效阶段'],
    kind: 'function',
  },
  {
    name: '显示回放教程页',
    path: ['rules', 'tutorial', '显示回放教程页'],
    kind: 'function',
  },
  {
    name: '关闭教程回放窗口',
    path: ['rules', 'tutorial', '关闭教程回放窗口'],
    kind: 'function',
  },
  {
    name: '获取教程文本',
    path: ['rules', 'tutorial', '获取教程文本'],
    kind: 'function',
  },
  {
    name: '关闭教程提示',
    path: ['rules', 'tutorial', '关闭教程提示'],
    kind: 'function',
  },
  {
    name: '安全参数',
    path: ['data', '安全参数'],
    kind: 'const',
  },
  {
    name: '生成死亡凭证',
    path: ['rules', 'security', '生成死亡凭证'],
    kind: 'function',
  },
  {
    name: '验证死亡凭证',
    path: ['rules', 'security', '验证死亡凭证'],
    kind: 'function',
  },
  {
    name: 'CopyTextToClipboard',
    path: ['rules', 'clipboard', 'CopyTextToClipboard'],
    kind: 'function',
  },
  {
    name: '获取附魔描述',
    path: ['rules', 'descriptions', '获取附魔描述'],
    kind: 'function',
  },
  {
    name: '切换设置菜单',
    path: ['rules', 'settings', '切换设置菜单'],
    kind: 'function',
  },
  {
    name: '获取单元格字符',
    path: ['rules', 'settings', '获取单元格字符'],
    kind: 'function',
  },
  {
    name: '复制命令行画面',
    path: ['rules', 'settings', '复制命令行画面'],
    kind: 'function',
  },
  {
    name: '关闭设置菜单',
    path: ['rules', 'settings', '关闭设置菜单'],
    kind: 'function',
  },
  {
    name: '导出当前状态为创意关卡',
    path: ['rules', 'customLevels', '导出当前状态为创意关卡'],
    kind: 'function',
  },
  {
    name: '生成水怪',
    path: ['rules', 'environment', '生成水怪'],
    kind: 'function',
  },
  {
    name: '全局生成环境',
    path: ['rules', 'environment', '全局生成环境'],
    kind: 'function',
  },
  {
    name: '生成环境簇',
    path: ['rules', 'environment', '生成环境簇'],
    kind: 'function',
  },
  {
    name: '引燃烟雾网络',
    path: ['rules', 'environment', '引燃烟雾网络'],
    kind: 'function',
  },
  {
    name: '触发药水水域效果',
    path: ['rules', 'environment', '触发药水水域效果'],
    kind: 'function',
  },
  {
    name: '更新视口',
    path: ['rules', 'camera', '更新视口'],
    kind: 'function',
  },
  {
    name: '查找配对传送门',
    path: ['rules', 'portals', '查找配对传送门'],
    kind: 'function',
  },
  {
    name: '寻找传送出口',
    path: ['rules', 'portals', '寻找传送出口'],
    kind: 'function',
  },
  {
    name: '方向到向量',
    path: ['rules', 'portals', '方向到向量'],
    kind: 'function',
  },
  {
    name: '向量到角度',
    path: ['rules', 'portals', '向量到角度'],
    kind: 'function',
  },
  {
    name: '旋转方向',
    path: ['rules', 'portals', '旋转方向'],
    kind: 'function',
  },
  {
    name: '应用旋转',
    path: ['rules', 'portals', '应用旋转'],
    kind: 'function',
  },
  {
    name: '寻找传送门出口向量',
    path: ['rules', 'portals', '寻找传送门出口向量'],
    kind: 'function',
  },
  {
    name: '旋转墙壁属性',
    path: ['rules', 'portals', '旋转墙壁属性'],
    kind: 'function',
  },
  {
    name: '快速检查相邻移动',
    path: ['rules', 'portals', '快速检查相邻移动'],
    kind: 'function',
  },
  {
    name: '处理沉浸式传送门',
    path: ['rules', 'portals', '处理沉浸式传送门'],
    kind: 'function',
  },
  {
    name: '动画帧运行过',
    path: ['state', 'render', '动画帧运行过'],
    kind: 'let',
  },
  {
    name: '动画帧',
    path: ['rules', 'renderLoop', '动画帧'],
    kind: 'function',
  },
  {
    name: '获取爆炸颜色',
    path: ['rules', 'renderer', '获取爆炸颜色'],
    kind: 'function',
  },
  {
    name: '获取单元格类名',
    path: ['rules', 'renderer', '获取单元格类名'],
    kind: 'function',
  },
  {
    name: '绘制',
    path: ['rules', 'renderer', '绘制'],
    kind: 'function',
  },
  {
    name: '绘制小地图',
    path: ['rules', 'minimap', '绘制小地图'],
    kind: 'function',
  },
  {
    name: '停止自动移动',
    path: ['rules', 'automove', '停止自动移动'],
    kind: 'function',
  },
  {
    name: 'startAutoMove',
    path: ['rules', 'automove', 'startAutoMove'],
    kind: 'function',
  },
  {
    name: '打开配方书',
    path: ['rules', 'recipeBook', '打开配方书'],
    kind: 'function',
  },
  {
    name: '关闭配方书',
    path: ['rules', 'recipeBook', '关闭配方书'],
    kind: 'function',
  },
  {
    name: '应用永久Buffs',
    path: ['rules', 'playerBuffs', '应用永久Buffs'],
    kind: 'function',
  },
  {
    name: '检查直线移动可行性',
    path: ['rules', 'movement', '检查直线移动可行性'],
    kind: 'function',
  },
  {
    name: '主菜单容器',
    path: ['view', '主菜单容器'],
    kind: 'const',
  },
  {
    name: '新建游戏按钮',
    path: ['view', '新建游戏按钮'],
    kind: 'const',
  },
  {
    name: '读取存档按钮',
    path: ['view', '读取存档按钮'],
    kind: 'const',
  },
  {
    name: '图鉴按钮',
    path: ['view', '图鉴按钮'],
    kind: 'const',
  },
  {
    name: '读凭证按钮',
    path: ['view', '读凭证按钮'],
    kind: 'const',
  },
  {
    name: '地图编辑器按钮',
    path: ['view', '地图编辑器按钮'],
    kind: 'const',
  },
  {
    name: '收集所有定义',
    path: ['rules', 'menu', '收集所有定义'],
    kind: 'function',
  },
  {
    name: '显示主菜单',
    path: ['rules', 'menu', '显示主菜单'],
    kind: 'function',
  },
  {
    name: '隐藏主菜单',
    path: ['rules', 'menu', '隐藏主菜单'],
    kind: 'function',
  },
  {
    name: '显示游戏模式选择',
    path: ['rules', 'menu', '显示游戏模式选择'],
    kind: 'function',
  },
  {
    name: '隐藏游戏模式选择',
    path: ['rules', 'menu', '隐藏游戏模式选择'],
    kind: 'function',
  },
  {
    name: '启动游戏',
    path: ['rules', 'lifecycle', '启动游戏'],
    kind: 'function',
  },
  {
    name: '显示浮动文字',
    path: ['rules', 'effects', '显示浮动文字'],
    kind: 'function',
  },
  {
    name: '揭示并激活陷阱群',
    path: ['rules', 'traps', '揭示并激活陷阱群'],
    kind: 'function',
  },
  {
    name: '生成毒气陷阱群',
    path: ['rules', 'traps', '生成毒气陷阱群'],
    kind: 'function',
  },
  {
    name: '生成时间随机数',
    path: ['rules', 'random', '生成时间随机数'],
    kind: 'function',
  },
  {
    name: '重置所有游戏状态',
    path: ['rules', 'lifecycle', '重置所有游戏状态'],
    kind: 'function',
  },
  {
    name: '打开全局设置窗口',
    path: ['rules', 'editorSettings', '打开全局设置窗口'],
    kind: 'function',
  },
  {
    name: '关闭全局设置窗口',
    path: ['rules', 'editorSettings', '关闭全局设置窗口'],
    kind: 'function',
  },
  {
    name: '显示楼层选择窗口',
    path: ['rules', 'editorSettings', '显示楼层选择窗口'],
    kind: 'function',
  },
  {
    name: '关闭楼层选择窗口',
    path: ['rules', 'editorSettings', '关闭楼层选择窗口'],
    kind: 'function',
  },
  {
    name: '处理HUD切换按钮点击',
    path: ['rules', 'editorSettings', '处理HUD切换按钮点击'],
    kind: 'function',
  },
  {
    name: '保存全局设置',
    path: ['rules', 'editorSettings', '保存全局设置'],
    kind: 'function',
  },
  {
    name: '生成签名',
    path: ['rules', 'security', '生成签名'],
    kind: 'function',
  },
  {
    name: '检查胜利条件',
    path: ['rules', 'victory', '检查胜利条件'],
    kind: 'function',
  },
  {
    name: '游戏模式选择菜单',
    path: ['view', '游戏模式选择菜单'],
    kind: 'const',
  },
  {
    name: '返回主菜单按钮',
    path: ['view', '返回主菜单按钮'],
    kind: 'const',
  },
  {
    name: '无尽地牢按钮',
    path: ['view', '无尽地牢按钮'],
    kind: 'const',
  },
  {
    name: '创意关卡按钮',
    path: ['view', '创意关卡按钮'],
    kind: 'const',
  },
  {
    name: '创意关卡文件输入',
    path: ['view', '创意关卡文件输入'],
    kind: 'const',
  },
  {
    name: '导入创意关卡',
    path: ['rules', 'customLevels', '导入创意关卡'],
    kind: 'function',
  },
  {
    name: '重置创意关卡',
    path: ['rules', 'customLevels', '重置创意关卡'],
    kind: 'function',
  },
  {
    name: '发布关卡',
    path: ['rules', 'customLevels', '发布关卡'],
    kind: 'function',
  },
  {
    name: '显示教程选择菜单',
    path: ['rules', 'tutorialMenu', '显示教程选择菜单'],
    kind: 'function',
  },
  {
    name: '隐藏教程选择菜单',
    path: ['rules', 'tutorialMenu', '隐藏教程选择菜单'],
    kind: 'function',
  },
  {
    name: '加载并开始教程',
    path: ['rules', 'tutorialMenu', '加载并开始教程'],
    kind: 'function',
  },
  {
    name: '无尽洞穴按钮',
    path: ['view', '无尽洞穴按钮'],
    kind: 'const',
  },
  {
    name: '无尽迷宫按钮',
    path: ['view', '无尽迷宫按钮'],
    kind: 'const',
  },
  {
    name: '净化HTML',
    path: ['rules', 'workshop', '净化HTML'],
    kind: 'function',
  },
  {
    name: '显示创意关卡浏览器',
    path: ['rules', 'workshop', '显示创意关卡浏览器'],
    kind: 'function',
  },
  {
    name: '隐藏创意关卡浏览器',
    path: ['rules', 'workshop', '隐藏创意关卡浏览器'],
    kind: 'function',
  },
  {
    name: 'safeEncode',
    path: ['rules', 'share', 'safeEncode'],
    kind: 'function',
  },
  {
    name: 'safeDecode',
    path: ['rules', 'share', 'safeDecode'],
    kind: 'function',
  },
  {
    name: '上传关卡处理函数',
    path: ['rules', 'workshop', '上传关卡处理函数'],
    kind: 'function',
  },
  {
    name: 'uploadLevel',
    path: ['rules', 'workshop', 'uploadLevel'],
    kind: 'function',
  },
  {
    name: 'searchLevels',
    path: ['rules', 'workshop', 'searchLevels'],
    kind: 'function',
  },
  {
    name: 'getLevelList',
    path: ['rules', 'workshop', 'getLevelList'],
    kind: 'function',
  },
  {
    name: '刷新关卡列表',
    path: ['rules', 'workshop', '刷新关卡列表'],
    kind: 'function',
  },
  {
    name: '游玩创意关卡',
    path: ['rules', 'workshop', '游玩创意关卡'],
    kind: 'function',
  },
  {
    name: '显示关卡详情',
    path: ['rules', 'workshop', '显示关卡详情'],
    kind: 'function',
  },
  {
    name: '绘制详情小地图',
    path: ['rules', 'workshop', '绘制详情小地图'],
    kind: 'function',
  },
  {
    name: '隐藏关卡详情',
    path: ['rules', 'workshop', '隐藏关卡详情'],
    kind: 'function',
  },
  {
    name: '点赞或点踩',
    path: ['rules', 'workshop', '点赞或点踩'],
    kind: 'function',
  },
  {
    name: '删除关卡',
    path: ['rules', 'workshop', '删除关卡'],
    kind: 'function',
  },
  {
    name: '显示胜利界面',
    path: ['rules', 'victory', '显示胜利界面'],
    kind: 'function',
  },
  {
    name: '切换编辑器工具栏模式',
    path: ['rules', 'editor', '切换编辑器工具栏模式'],
    kind: 'function',
  },
  {
    name: '应用编辑器工具栏模式',
    path: ['rules', 'editor', '应用编辑器工具栏模式'],
    kind: 'function',
  },
  {
    name: '编辑器鼠标按下处理',
    path: ['rules', 'editor', '编辑器鼠标按下处理'],
    kind: 'function',
  },
  {
    name: '编辑器鼠标移动处理',
    path: ['rules', 'editor', '编辑器鼠标移动处理'],
    kind: 'function',
  },
  {
    name: '编辑器鼠标抬起处理',
    path: ['rules', 'editor', '编辑器鼠标抬起处理'],
    kind: 'function',
  },
  {
    name: '编辑器触摸开始处理',
    path: ['rules', 'editor', '编辑器触摸开始处理'],
    kind: 'function',
  },
  {
    name: '编辑器触摸移动处理',
    path: ['rules', 'editor', '编辑器触摸移动处理'],
    kind: 'function',
  },
  {
    name: '编辑器触摸结束处理',
    path: ['rules', 'editor', '编辑器触摸结束处理'],
    kind: 'function',
  },
  {
    name: '进入地图编辑器',
    path: ['rules', 'editor', '进入地图编辑器'],
    kind: 'function',
  },
  {
    name: '初始化编辑器工具栏',
    path: ['rules', 'editor', '初始化编辑器工具栏'],
    kind: 'function',
  },
  {
    name: '编辑器游玩按钮双击计时器',
    path: ['state', 'editor', '编辑器游玩按钮双击计时器'],
    kind: 'let',
  },
  {
    name: '编辑器状态备份',
    path: ['state', 'editor', '编辑器状态备份'],
    kind: 'let',
  },
  {
    name: '编辑器玩家',
    path: ['state', 'editor', '编辑器玩家'],
    kind: 'let',
  },
  {
    name: '深度克隆',
    path: ['rules', 'editorHistory', '深度克隆'],
    kind: 'function',
  },
  {
    name: '创建编辑器快照',
    path: ['rules', 'editorHistory', '创建编辑器快照'],
    kind: 'function',
  },
  {
    name: '恢复编辑器快照',
    path: ['rules', 'editorHistory', '恢复编辑器快照'],
    kind: 'function',
  },
  {
    name: '保存编辑器状态',
    path: ['rules', 'editorHistory', '保存编辑器状态'],
    kind: 'function',
  },
  {
    name: 'undoEditorAction',
    path: ['rules', 'editorHistory', 'undoEditorAction'],
    kind: 'function',
  },
  {
    name: 'redoEditorAction',
    path: ['rules', 'editorHistory', 'redoEditorAction'],
    kind: 'function',
  },
  {
    name: 'updateUndoRedoButtons',
    path: ['rules', 'editorHistory', 'updateUndoRedoButtons'],
    kind: 'function',
  },
  {
    name: 'generateDungeonTemplate',
    path: ['rules', 'editor', 'generateDungeonTemplate'],
    kind: 'function',
  },
  {
    name: '返回编辑器模式',
    path: ['rules', 'editor', '返回编辑器模式'],
    kind: 'function',
  },
  {
    name: '创建并放置房间',
    path: ['rules', 'editor', '创建并放置房间'],
    kind: 'function',
  },
  {
    name: '显示屏显大文字',
    path: ['rules', 'effects', '显示屏显大文字'],
    kind: 'function',
  },
  {
    name: '填充编辑器背包',
    path: ['rules', 'editor', '填充编辑器背包'],
    kind: 'function',
  },
  {
    name: '推开生物',
    path: ['rules', 'placement', '推开生物'],
    kind: 'function',
  },
  {
    name: '更新所有门朝向',
    path: ['rules', 'editor', '更新所有门朝向'],
    kind: 'function',
  },
  {
    name: '旋转传送带',
    path: ['rules', 'editor', '旋转传送带'],
    kind: 'function',
  },
  {
    name: '上次切换',
    path: ['state', 'game', '上次切换'],
    kind: 'let',
  },
  {
    name: '编辑器切换冷却',
    path: ['data', '编辑器切换冷却'],
    kind: 'const',
  },
  {
    name: '油漆桶填充',
    path: ['rules', 'editor', '油漆桶填充'],
    kind: 'function',
  },
  {
    name: '笔刷绘制',
    path: ['rules', 'editor', '笔刷绘制'],
    kind: 'function',
  },
  {
    name: '编辑器放置逻辑',
    path: ['rules', 'editor', '编辑器放置逻辑'],
    kind: 'function',
  },
  {
    name: '寻找最近的房间',
    path: ['rules', 'editor', '寻找最近的房间'],
    kind: 'function',
  },
  {
    name: '更新编辑器快速访问栏',
    path: ['rules', 'editor', '更新编辑器快速访问栏'],
    kind: 'function',
  },
  {
    name: '设置编辑器选中项',
    path: ['rules', 'editor', '设置编辑器选中项'],
    kind: 'function',
  },
  {
    name: '更新扳手规则窗口',
    path: ['rules', 'wrench', '更新扳手规则窗口'],
    kind: 'function',
  },
  {
    name: '应用单个扳手规则',
    path: ['rules', 'wrench', '应用单个扳手规则'],
    kind: 'function',
  },
  {
    name: '初始化扳手工具',
    path: ['rules', 'wrench', '初始化扳手工具'],
    kind: 'function',
  },
  {
    name: '打开扳手规则窗口',
    path: ['rules', 'wrench', '打开扳手规则窗口'],
    kind: 'function',
  },
  {
    name: '关闭扳手规则窗口',
    path: ['rules', 'wrench', '关闭扳手规则窗口'],
    kind: 'function',
  },
  {
    name: '应用扳手规则',
    path: ['rules', 'wrench', '应用扳手规则'],
    kind: 'function',
  },
  {
    name: '编辑器右键处理',
    path: ['rules', 'editor', '编辑器右键处理'],
    kind: 'function',
  },
  {
    name: '从当前位置开始游玩',
    path: ['rules', 'editor', '从当前位置开始游玩'],
    kind: 'function',
  },
  {
    name: '克隆物品编辑器',
    path: ['rules', 'cloning', '克隆场景物品'],
    kind: 'function',
  },
  {
    name: '克隆怪物编辑器',
    path: ['rules', 'cloning', '克隆场景怪物'],
    kind: 'function',
  },
  {
    name: '克隆单元格',
    path: ['rules', 'cloning', '克隆单元格'],
    kind: 'function',
  },
  {
    name: '编辑器复制选区',
    path: ['rules', 'editor', '编辑器复制选区'],
    kind: 'function',
  },
  {
    name: '编辑器粘贴选区',
    path: ['rules', 'editor', '编辑器粘贴选区'],
    kind: 'function',
  },
  {
    name: 'editorSaveTimeout',
    path: ['state', 'game', 'editorSaveTimeout'],
    kind: 'let',
  },
  {
    name: 'EDITOR_SAVE_DEBOUNCE_DELAY',
    path: ['data', 'EDITOR_SAVE_DEBOUNCE_DELAY'],
    kind: 'const',
  },
  {
    name: '异步保存编辑器状态',
    path: ['rules', 'editorInput', '异步保存编辑器状态'],
    kind: 'function',
  },
  {
    name: '编辑器画布事件处理',
    path: ['rules', 'editorInput', '编辑器画布事件处理'],
    kind: 'function',
  },
  {
    name: '编辑器单击处理',
    path: ['rules', 'editorInput', '编辑器单击处理'],
    kind: 'function',
  },
  {
    name: '更新胜利条件显示',
    path: ['rules', 'victory', '更新胜利条件显示'],
    kind: 'function',
  },
  {
    name: '处理房间状态',
    path: ['rules', 'editorProperties', '处理房间状态'],
    kind: 'function',
  },
  {
    name: '打开子属性编辑器',
    path: ['rules', 'editorProperties', '打开子属性编辑器'],
    kind: 'function',
  },
  {
    name: '显示对话界面',
    path: ['rules', 'dialogue', '显示对话界面'],
    kind: 'function',
  },
  {
    name: '打开属性编辑器',
    path: ['rules', 'editorProperties', '打开属性编辑器'],
    kind: 'function',
  },
  {
    name: '清空房间内容',
    path: ['rules', 'placement', '清空房间内容'],
    kind: 'function',
  },
  {
    name: '重置单元格',
    path: ['rules', 'placement', '重置单元格'],
    kind: 'function',
  },
  {
    name: '关闭属性编辑器',
    path: ['rules', 'editor', '关闭属性编辑器'],
    kind: 'function',
  },
  {
    name: '下载地图文件',
    path: ['rules', 'editor', '下载地图文件'],
    kind: 'function',
  },
  {
    name: '进入编辑器游玩模式',
    path: ['rules', 'editor', '进入编辑器游玩模式'],
    kind: 'function',
  },
  {
    name: '导出地图',
    path: ['rules', 'editor', '导出地图'],
    kind: 'function',
  },
  {
    name: '导入地图',
    path: ['rules', 'editor', '导入地图'],
    kind: 'function',
  },
  {
    name: '保存游戏状态',
    path: ['rules', 'persistence', '保存游戏状态'],
    kind: 'function',
  },
  {
    name: '恢复游戏状态',
    path: ['rules', 'persistence', '恢复游戏状态'],
    kind: 'function',
  },
  {
    name: '序列化单元格',
    path: ['rules', 'persistence', '序列化单元格'],
    kind: 'function',
  },
  {
    name: '恢复单元格',
    path: ['rules', 'persistence', '恢复单元格'],
    kind: 'function',
  },
  {
    name: '序列化物品',
    path: ['rules', 'persistence', '序列化物品'],
    kind: 'function',
  },
  {
    name: '序列化怪物',
    path: ['rules', 'persistence', '序列化怪物'],
    kind: 'function',
  },
  {
    name: '序列化楼层',
    path: ['rules', 'persistence', '序列化楼层'],
    kind: 'function',
  },
  {
    name: '恢复物品',
    path: ['rules', 'persistence', '恢复物品'],
    kind: 'function',
  },
  {
    name: '恢复怪物',
    path: ['rules', 'persistence', '恢复怪物'],
    kind: 'function',
  },
  {
    name: '恢复楼层',
    path: ['rules', 'persistence', '恢复楼层'],
    kind: 'function',
  },
  {
    name: '导出存档',
    path: ['rules', 'saveFiles', '导出存档'],
    kind: 'function',
  },
  {
    name: '导入存档',
    path: ['rules', 'saveFiles', '导入存档'],
    kind: 'function',
  },
  {
    name: '生成图鉴地牢',
    path: ['rules', 'bestiary', '生成图鉴地牢'],
    kind: 'function',
  },
  {
    name: '进入图鉴地牢',
    path: ['rules', 'bestiary', '进入图鉴地牢'],
    kind: 'function',
  },
  {
    name: '打开图鉴分区选择',
    path: ['rules', 'bestiary', '打开图鉴分区选择'],
    kind: 'function',
  },
  {
    name: '关闭图鉴分区选择',
    path: ['rules', 'bestiary', '关闭图鉴分区选择'],
    kind: 'function',
  },
  {
    name: '获取直线格子',
    path: ['rules', 'geometry', '获取直线格子'],
    kind: 'function',
  },
  {
    name: '放置怪物到房间',
    path: ['rules', 'placement', '放置怪物到房间'],
    kind: 'function',
  },
  {
    name: 'isObject',
    path: ['rules', 'cloning', 'isObject'],
    kind: 'function',
  },
  {
    name: 'deepClone',
    path: ['rules', 'cloning', 'deepClone'],
    kind: 'function',
  },
  {
    name: '生成沉没的迷宫',
    path: ['rules', 'specialLevels', '生成沉没的迷宫'],
    kind: 'function',
  },
  {
    name: '生成迷宫怪物',
    path: ['rules', 'specialLevels', '生成迷宫怪物'],
    kind: 'function',
  },
  {
    name: '生成迷宫关卡',
    path: ['rules', 'specialLevels', '生成迷宫关卡'],
    kind: 'function',
  },
  {
    name: '生成迷宫出口',
    path: ['rules', 'specialLevels', '生成迷宫出口'],
    kind: 'function',
  },
  {
    name: '检查房间连通性',
    path: ['rules', 'specialLevels', '检查房间连通性'],
    kind: 'function',
  },
  {
    name: '生成符文圈群组',
    path: ['rules', 'specialLevels', '生成符文圈群组'],
    kind: 'function',
  },
  {
    name: '生成法师图书馆',
    path: ['rules', 'specialLevels', '生成法师图书馆'],
    kind: 'function',
  },
  {
    name: '检查所有水晶状态',
    path: ['rules', 'specialLevels', '检查所有水晶状态'],
    kind: 'function',
  },
  {
    name: '生成最终传送门',
    path: ['rules', 'specialLevels', '生成最终传送门'],
    kind: 'function',
  },
  {
    name: '显示自定义确认对话框',
    path: ['rules', 'confirmation', '显示自定义确认对话框'],
    kind: 'function',
  },
  {
    name: '生成最终首领楼层',
    path: ['rules', 'specialLevels', '生成最终首领楼层'],
    kind: 'function',
  },
  {
    name: '生成通往大首领的传送门',
    path: ['rules', 'specialLevels', '生成通往大首领的传送门'],
    kind: 'function',
  },
  {
    name: '加载设置',
    path: ['rules', 'settings', '加载设置'],
    kind: 'function',
  },
  {
    name: '打开设置窗口',
    path: ['rules', 'settings', '打开设置窗口'],
    kind: 'function',
  },
  {
    name: '保存并应用设置',
    path: ['rules', 'settings', '保存并应用设置'],
    kind: 'function',
  },
  {
    name: '刷新UI中所有物品图标',
    path: ['rules', 'settings', '刷新UI中所有物品图标'],
    kind: 'function',
  },
  {
    name: '应用所有设置',
    path: ['rules', 'settings', '应用所有设置'],
    kind: 'function',
  },
  {
    name: '关闭设置窗口',
    path: ['rules', 'settings', '关闭设置窗口'],
    kind: 'function',
  },
  {
    name: 'Q字形图案',
    path: ['data', 'Q字形图案'],
    kind: 'const',
  },
  {
    name: '检查Q字形彩蛋',
    path: ['rules', 'easterEggs', '检查Q字形彩蛋'],
    kind: 'function',
  },
  {
    name: '触发Q字形彩蛋',
    path: ['rules', 'easterEggs', '触发Q字形彩蛋'],
    kind: 'function',
  },
  {
    name: '处理燃烧木质卷轴',
    path: ['rules', 'environment', '处理燃烧木质卷轴'],
    kind: 'function',
  },
  {
    name: '创建并播放物品移动动画',
    path: ['rules', 'effects', '创建并播放物品移动动画'],
    kind: 'function',
  },
  {
    name: '初始化随机数生成器',
    path: ['rules', 'random', '初始化随机数生成器'],
    kind: 'function',
  },
  {
    name: '应用职业效果',
    path: ['rules', 'professions', '应用职业效果'],
    kind: 'function',
  },
  {
    name: '显示职业选择界面',
    path: ['rules', 'professions', '显示职业选择界面'],
    kind: 'function',
  },
  {
    name: '显示自定义游戏界面',
    path: ['rules', 'customGame', '显示自定义游戏界面'],
    kind: 'function',
  },
  {
    name: '隐藏自定义游戏界面',
    path: ['rules', 'customGame', '隐藏自定义游戏界面'],
    kind: 'function',
  },
  {
    name: '隐藏职业选择界面',
    path: ['rules', 'professions', '隐藏职业选择界面'],
    kind: 'function',
  },
  {
    name: '填充筛选器物品列表',
    path: ['rules', 'seedSearch', '填充筛选器物品列表'],
    kind: 'function',
  },
  {
    name: '打开种子筛选器窗口',
    path: ['rules', 'seedSearch', '打开种子筛选器窗口'],
    kind: 'function',
  },
  {
    name: '关闭种子筛选器窗口',
    path: ['rules', 'seedSearch', '关闭种子筛选器窗口'],
    kind: 'function',
  },
  {
    name: '开始筛选种子',
    path: ['rules', 'seedSearch', '开始筛选种子'],
    kind: 'function',
  },
  {
    name: '虚拟生成并检查',
    path: ['rules', 'seedSearch', '虚拟生成并检查'],
    kind: 'function',
  },
  {
    name: 'sifterButton',
    path: ['view', 'sifterButton'],
    kind: 'const',
  },
  {
    name: 'closeSifterButton',
    path: ['view', 'closeSifterButton'],
    kind: 'const',
  },
  {
    name: 'startSiftingButton',
    path: ['view', 'startSiftingButton'],
    kind: 'const',
  },
  {
    name: 'cancelSiftingButton',
    path: ['view', 'cancelSiftingButton'],
    kind: 'const',
  },
  {
    name: '生成洞穴地牢',
    path: ['rules', 'caves', '生成洞穴地牢'],
    kind: 'function',
  },
  {
    name: '生成路障',
    path: ['rules', 'caves', '生成路障'],
    kind: 'function',
  },
  {
    name: '生成并放置洞穴配方卷轴',
    path: ['rules', 'caves', '生成并放置洞穴配方卷轴'],
    kind: 'function',
  },
  {
    name: '初始化洞穴地图',
    path: ['rules', 'caves', '初始化洞穴地图'],
    kind: 'function',
  },
  {
    name: '执行元细胞自动机迭代',
    path: ['rules', 'caves', '执行元细胞自动机迭代'],
    kind: 'function',
  },
  {
    name: '处理洞穴连通性',
    path: ['rules', 'caves', '处理洞穴连通性'],
    kind: 'function',
  },
  {
    name: '寻找所有连通区域',
    path: ['rules', 'caves', '寻找所有连通区域'],
    kind: 'function',
  },
  {
    name: '连接两个洞穴',
    path: ['rules', 'caves', '连接两个洞穴'],
    kind: 'function',
  },
  {
    name: '生成评分图',
    path: ['rules', 'caves', '生成评分图'],
    kind: 'function',
  },
  {
    name: '放置地牢出入口',
    path: ['rules', 'caves', '放置地牢出入口'],
    kind: 'function',
  },
  {
    name: '创建楼梯实例',
    path: ['rules', 'caves', '创建楼梯实例'],
    kind: 'function',
  },
  {
    name: '使用评分图放置物品',
    path: ['rules', 'caves', '使用评分图放置物品'],
    kind: 'function',
  },
  {
    name: '调试_输出当前谜题答案',
    path: ['rules', 'puzzleDebug', '调试_输出当前谜题答案'],
    kind: 'function',
  },
  {
    name: '获取当前玩家棋盘房间',
    path: ['rules', 'puzzleDebug', '获取当前玩家棋盘房间'],
    kind: 'function',
  },
  {
    name: '收集房间内棋子',
    path: ['rules', 'puzzleDebug', '收集房间内棋子'],
    kind: 'function',
  },
  {
    name: '收集背包棋子类',
    path: ['rules', 'puzzleDebug', '收集背包棋子类'],
    kind: 'function',
  },
  {
    name: '_求解棋盘布局',
    path: ['rules', 'puzzleDebug', '_求解棋盘布局'],
    kind: 'function',
  },
  {
    name: '_生成中心优先单元序列',
    path: ['rules', 'puzzleDebug', '_生成中心优先单元序列'],
    kind: 'function',
  },
  {
    name: '_棋子难度值',
    path: ['rules', 'puzzleDebug', '_棋子难度值'],
    kind: 'function',
  },
  {
    name: '_打印棋盘方案到控制台',
    path: ['rules', 'puzzleDebug', '_打印棋盘方案到控制台'],
    kind: 'function',
  },
  {
    name: 'db',
    path: ['rules', 'debug', 'db'],
    kind: 'function',
  },
  {
    name: '构建联机设置窗口',
    path: ['rules', 'multiplayer', '构建联机设置窗口'],
    kind: 'function',
  },
  {
    name: '打开联机设置窗口',
    path: ['rules', 'multiplayer', '打开联机设置窗口'],
    kind: 'function',
  },
  {
    name: '关闭联机设置窗口',
    path: ['rules', 'multiplayer', '关闭联机设置窗口'],
    kind: 'function',
  },
  {
    name: '执行联机连接',
    path: ['rules', 'multiplayer', '执行联机连接'],
    kind: 'function',
  },
  {
    name: '联机模式',
    path: ['state', 'network', '联机模式'],
    kind: 'let',
  },
  {
    name: '玩家名称',
    path: ['state', 'network', '玩家名称'],
    kind: 'let',
  },
  {
    name: 'socket',
    path: ['state', 'network', 'socket'],
    kind: 'let',
  },
  {
    name: 'storedName',
    path: ['data', 'storedName'],
    kind: 'const',
  },
  {
    name: '初始化Socket连接',
    path: ['rules', 'multiplayer', '初始化Socket连接'],
    kind: 'function',
  },
  {
    name: '设置按钮_主菜单',
    path: ['view', '设置按钮_主菜单'],
    kind: 'const',
  },
  {
    name: 'backgroundCanvas',
    path: ['view', 'backgroundCanvas'],
    kind: 'const',
  },
  {
    name: 'bgCtx',
    path: ['view', 'bgCtx'],
    kind: 'const',
  },
  {
    name: 'particles',
    path: ['state', 'render', 'particles'],
    kind: 'let',
  },
  {
    name: 'particleCount',
    path: ['data', 'particleCount'],
    kind: 'const',
  },
  {
    name: 'resizeBackgroundCanvas',
    path: ['rules', 'background', 'resizeBackgroundCanvas'],
    kind: 'function',
  },
  {
    name: 'initParticles',
    path: ['rules', 'background', 'initParticles'],
    kind: 'function',
  },
  {
    name: 'animateBackground',
    path: ['rules', 'background', 'animateBackground'],
    kind: 'function',
  },
];
