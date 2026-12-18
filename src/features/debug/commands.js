function createDebugEntity(类构造器, properties, ports) {
  if (!类构造器 || typeof 类构造器 !== 'function') return null;
  const 新实例 = new 类构造器({});
  if (!新实例.自定义数据) 新实例.自定义数据 = new Map();
  for (const [key, value] of Object.entries(properties)) {
    if (key === '数据' && typeof value === 'object' && value !== null) {
      for (const [dataKey, dataValue] of Object.entries(value)) {
        新实例.自定义数据.set(dataKey, dataValue);
        if (dataKey === '基础生命值' && 新实例 instanceof ports.types.怪物) 新实例.当前生命值 = dataValue;
      }
    } else {
      新实例[key] = value;
      if (key === '基础生命值' && 新实例 instanceof ports.types.怪物) 新实例.当前生命值 = value;
    }
  }
  return 新实例;
}

function dispatchDebugCommand(命令类型, parameter, className, 新实例, ports) {
  switch (命令类型.trim().toLowerCase()) {
    case '给予物品':
      if (Reflect.apply(ports.effects.getCollectItem(ports.actor), undefined, [新实例, true]))
        Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [
          `已给予 ${新实例.获取名称()}`,
          '成功',
        ]);
      break;
    case '放置物品':
      if (
        Reflect.apply(ports.effects.getPlaceItem(ports.actor), undefined, [
          新实例,
          ports.actor.position.x,
          ports.actor.position.y,
        ])
      )
        Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [
          `成功放置 ${新实例.获取名称()}`,
          '成功',
        ]);
      else
        Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [
          `无法在当前位置放置 ${className}`,
          '错误',
        ]);
      break;
    case '放置怪物':
      新实例.状态 = ports.data.怪物状态.活跃;
      if (
        Reflect.apply(ports.effects.getPlaceMonster(ports.actor), undefined, [
          新实例,
          ports.actor.position.x,
          ports.actor.position.y,
        ])
      )
        Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [`成功放置 ${新实例.类型}`, '成功']);
      else
        Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [
          `无法在当前位置放置 ${className}`,
          '错误',
        ]);
      break;
    case '切换楼层': {
      const floor = parseInt(parameter);
      if (!isNaN(floor)) {
        Reflect.apply(ports.effects.getSwitchFloor(ports.actor), undefined, [floor]);
        Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [`已切换到楼层 ${floor}`, '成功']);
      } else Reflect.apply(ports.effects.getNotify(ports.actor), undefined, ['无效的楼层号', '错误']);
      break;
    }
    default:
      Reflect.apply(ports.effects.getNotify(ports.actor), undefined, ['未知的调试命令', '错误']);
  }
}

/** Parsing/construction precedes dispatch even for unknown commands and floor changes. */
export function executeDebugCommand(命令文本, ports) {
  // These string operations intentionally remain outside the legacy command error boundary.
  const [命令类型, ...parts] = 命令文本.split(':');
  const parameter = parts.join(':').trim();
  try {
    const config = JSON.parse(parameter);
    const className = config.类名;
    const properties = config.属性 || {};
    const 类构造器 = ports.constructors[className];
    const 新实例 = createDebugEntity(类构造器, properties, ports);
    dispatchDebugCommand(命令类型, parameter, className, 新实例, ports);
  } catch (error) {
    ports.console.error('调试命令解析或执行错误:', error);
    Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [`命令错误: ${error.message}`, '错误']);
  }
}
