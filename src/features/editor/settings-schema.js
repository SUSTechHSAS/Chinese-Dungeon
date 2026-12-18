function field(key, group, suffix, fallback, loadFallback, nullish = false) {
  return Object.freeze({
    key,
    group,
    id: `设置_${suffix || key}`,
    control: typeof fallback === 'boolean' ? 'checked' : 'value',
    fallback,
    loadFallback,
    nullish,
  });
}

/** Shared field meanings; load and commit intentionally have different ordering. */
export const globalSettingFields = Object.freeze({
  health: field('初始生命值', null, null, 100),
  energy: field('初始能量值', null, null, 100),
  capacity: field('初始背包容量', null, null, 12),
  movement: field('移动步数', '玩家属性', '初始移动步数', 1),
  attack: field('攻击加成', '玩家属性', '初始攻击加成', 0),
  defense: field('防御加成', '玩家属性', '初始防御加成', 0),
  noRest: field('禁用休息', null, null, false, false),
  noTeleport: field('禁用传送菜单', null, null, false, false),
  noMap: field('禁用大地图', null, null, false, false),
  turns: field('回合数限制', '胜利条件', null, 0),
  damage: field('伤害限制', '胜利条件', null, 0),
  minimumHealth: field('生命下限', '胜利条件', null, 0),
  clearMonsters: field('清除所有怪物', '胜利条件', null, false, false),
  deaths: field('死亡次数限制', '胜利条件', null, 0, 0),
  weatherLevel: field('诡魅天气怪物层级', null, null, 1, 1, true),
  rewardLevel: field('奖励物品层级', null, null, 1, 1),
});
export const globalSettingsLoadOrder = Object.freeze([
  'health',
  'energy',
  'capacity',
  'movement',
  'attack',
  'defense',
  'noRest',
  'noTeleport',
  'noMap',
  'turns',
  'damage',
  'minimumHealth',
  'clearMonsters',
  'deaths',
]);
export const globalSettingsSaveOrder = Object.freeze([
  'health',
  'energy',
  'capacity',
  'movement',
  'attack',
  'defense',
  'noTeleport',
  'noMap',
  'turns',
  'damage',
  'minimumHealth',
  'clearMonsters',
  'deaths',
  'noRest',
  'noTeleport',
]);
export const globalSettingsLevelOrder = Object.freeze(['weatherLevel', 'rewardLevel']);
export const editorTemplateActions = Object.freeze(
  [
    ['编辑器模板按钮', 'default', 15],
    ['编辑器洞穴模板按钮', 'cave', 15],
    ['编辑器迷宫模板按钮', 'maze', 999],
  ].map(Object.freeze),
);

function target(ports, definition) {
  return definition.group ? ports.settings[definition.group] : ports.settings;
}

export function readGlobalSetting(ports, definition) {
  const value = target(ports, definition)[definition.key];
  if (definition.loadFallback === undefined) return value;
  if (definition.control === 'checked' || definition.key === '死亡次数限制')
    return value || definition.loadFallback;
  return value ?? definition.loadFallback;
}

/** Select the settings owner before reading a control, including getters that replace settings. */
export function writeGlobalSetting(ports, definition, readValue) {
  const owner = target(ports, definition);
  owner[definition.key] =
    definition.control === 'checked'
      ? readValue()
      : definition.nullish
        ? (parseInt(readValue()) ?? definition.fallback)
        : parseInt(readValue()) || definition.fallback;
}

export function applyGlobalCameraSize(ports, readValue) {
  const size = parseInt(readValue());
  if (size) {
    ports.cameraSize = size;
    Reflect.apply(ports.effects.getInitializeCanvas(ports.actor), undefined, []);
    Reflect.apply(ports.effects.getUpdateCamera(ports.actor), undefined, []);
    Reflect.apply(ports.effects.getRender(ports.actor), undefined, []);
  }
}

export function hasGlobalWeather(ports, weather) {
  return ports.settings.全局天气.includes(weather);
}

export function saveGlobalWeather(ports, visitChecked) {
  ports.settings.全局天气 = [];
  visitChecked((readValue) => ports.settings.全局天气.push(readValue()));
  ports.world.当前天气效果 = [...ports.settings.全局天气];
}
