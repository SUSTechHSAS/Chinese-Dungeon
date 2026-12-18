export const DEVELOPER_TOOLS_CAPABILITY = 'developer-tools-v1';
export const DEVELOPER_FLAG = '开发者模式';
export const DEBUG_HEALTH = '调试无限生命';
export const DEBUG_ENERGY = '调试无限能量';

const bad = () => {
  throw new TypeError('调试命令格式或属性无效');
};
const directFields = new Set([
  '名称',
  '品质',
  '强化',
  '堆叠数量',
  '已解锁',
  '可用次数',
  '基础生命值',
  '基础攻击力',
  '当前生命值',
  '材质',
  '颜色索引',
  '效果描述',
]);

/** Native constructors and inert item data only; never accept source code or ownership fields. */
export function parseNetworkDebugCommand(text) {
  if (typeof text !== 'string' || text.length > 16384) bad();
  const separator = text.indexOf(':');
  if (separator < 1) bad();
  const command = text.slice(0, separator).trim();
  const value = JSON.parse(text.slice(separator + 1));
  if (command === '切换楼层') {
    if (!Number.isSafeInteger(value) || value < 0 || value > 10000) bad();
    return { command, floor: value };
  }
  if (
    !['给予物品', '放置物品', '放置怪物'].includes(command) ||
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value)
  )
    bad();
  if (
    Object.keys(value).some((key) => !['类名', '属性'].includes(key)) ||
    typeof value.类名 !== 'string' ||
    value.类名.length > 128
  )
    bad();
  const properties = value.属性 ?? {};
  if (!properties || typeof properties !== 'object' || Array.isArray(properties)) bad();
  let count = 0;
  const validate = (data, depth = 0) => {
    if (++count > 512 || depth > 8) bad();
    if (data === null || typeof data === 'boolean') return;
    if (typeof data === 'number') {
      if (!Number.isFinite(data) || Math.abs(data) > 1_000_000) bad();
      return;
    }
    if (typeof data === 'string') {
      if (data.length > 2048) bad();
      return;
    }
    if (typeof data !== 'object') bad();
    for (const [key, entry] of Object.entries(data)) {
      if (['__proto__', 'prototype', 'constructor'].includes(key)) bad();
      validate(entry, depth + 1);
    }
  };
  validate(properties);
  for (const [key, value] of Object.entries(properties)) {
    if (key === '数据') {
      if (!value || typeof value !== 'object' || Array.isArray(value)) bad();
    } else if (!directFields.has(key) || (value !== null && typeof value === 'object')) bad();
  }
  for (const key of ['强化', '已解锁'])
    if (properties[key] !== undefined && typeof properties[key] !== 'boolean') bad();
  for (const key of ['基础生命值', '基础攻击力', '当前生命值', '可用次数', '颜色索引'])
    if (properties[key] !== undefined && (typeof properties[key] !== 'number' || properties[key] < 0)) bad();
  if (
    properties.品质 !== undefined &&
    (!Number.isInteger(properties.品质) || properties.品质 < 1 || properties.品质 > 6)
  )
    bad();
  if (
    properties.堆叠数量 !== undefined &&
    (!Number.isInteger(properties.堆叠数量) || properties.堆叠数量 < 1 || properties.堆叠数量 > 9999)
  )
    bad();
  return { command, className: value.类名, properties };
}

export function isDeveloperAction(action, size) {
  if (action.command === 'enable' || action.command === 'open')
    return (
      action.text === undefined &&
      action.flag === undefined &&
      action.enabled === undefined &&
      action.x === undefined &&
      action.y === undefined
    );
  if (action.command === 'mode')
    return (
      [DEBUG_HEALTH, DEBUG_ENERGY].includes(action.flag) &&
      typeof action.enabled === 'boolean' &&
      action.text === undefined &&
      action.x === undefined &&
      action.y === undefined
    );
  if (action.command === 'teleport')
    return (
      action.text === undefined &&
      action.flag === undefined &&
      action.enabled === undefined &&
      Number.isSafeInteger(action.x) &&
      Number.isSafeInteger(action.y) &&
      action.x >= 0 &&
      action.y >= 0 &&
      action.x < size &&
      action.y < size
    );
  if (action.command === 'execute') {
    if (
      action.flag !== undefined ||
      action.enabled !== undefined ||
      action.x !== undefined ||
      action.y !== undefined
    )
      return false;
    try {
      parseNetworkDebugCommand(action.text);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}
