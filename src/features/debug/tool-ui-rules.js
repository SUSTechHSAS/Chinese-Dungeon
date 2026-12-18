export const debugModes = Object.freeze(
  [
    { key: '调试无限生命', id: 'debug-godmode-btn', label: '无限生命', color: '#FFD700' },
    { key: '调试无限能量', id: 'debug-infenergy-btn', label: '无限能量', color: '#2196F3' },
  ].map(Object.freeze),
);

export const debugGuiCommands = Object.freeze(
  [
    {
      id: 'debug-give-item-btn',
      select: 'debug-item-select',
      editor: 'debug-item-prop-editor',
      command: '给予物品',
    },
    {
      id: 'debug-spawn-item-btn',
      select: 'debug-item-select',
      editor: 'debug-item-prop-editor',
      command: '放置物品',
    },
    {
      id: 'debug-spawn-monster-btn',
      select: 'debug-monster-select',
      editor: 'debug-monster-prop-editor',
      command: '放置怪物',
    },
  ].map(Object.freeze),
);

export function debugModeLabel(ports, mode) {
  return ports.debug[mode.key] ? `${mode.label}: 开` : `${mode.label}: 关`;
}

export function debugModeEnabled(ports, mode) {
  return ports.debug[mode.key];
}
export function toggleDebugMode(ports, mode) {
  ports.debug[mode.key] = !ports.debug[mode.key];
}
export function replenishDebugResource(ports, mode) {
  if (ports.debug[mode.key]) {
    if (mode.key === '调试无限生命') ports.actor.attributes.当前生命值 = 100;
    else ports.actor.attributes.当前能量值 = ports.settings.初始能量值;
  }
}

export function releaseDebugMovement(ports) {
  if (ports.releaseMovement) return ports.releaseMovement();
  ports.actor.attributes.允许移动--;
  ports.actor.attributes.允许移动 = Math.max(0, ports.actor.attributes.允许移动);
}

/** Construct before deduplication; repeated classes keep their last display label. */
export function createDebugCatalogOptions(definitions, monster) {
  const options = [];
  definitions.forEach((definition) => {
    try {
      const instance = new definition.类({});
      const text = monster ? instance.类型 : instance.名称;
      if (instance && text) options.push({ text, value: definition.类.name });
    } catch {}
  });
  return [...new Map(options.map((item) => [item.value, item])).values()].sort((a, b) =>
    a.text.localeCompare(b.text, 'zh-Hans-CN'),
  );
}

function defineField(key, type = 'number', source = 'data', config = source) {
  return Object.freeze({ key, type, source, config });
}

const attackField = defineField('基础攻击力');

/** Reading an instance field and writing a GUI configuration are separate classifications. */
export const debugToolFields = Object.freeze({
  enhancement: defineField('强化', 'checkbox', 'property'),
  quality: defineField('品质', 'number', 'property'),
  durability: defineField('耐久'),
  unbreakable: defineField('不可破坏', 'checkbox'),
  weaponAttack: attackField,
  cooldown: defineField('冷却回合'),
  defense: defineField('防御力'),
  potency: defineField('效果强度'),
  duration: defineField('基础持续时间'),
  unlocked: defineField('已解锁', 'checkbox'),
  monsterHealth: defineField('基础生命值', 'number', 'property', 'data'),
  monsterAttack: Object.freeze({ ...attackField, source: 'property' }),
});

function emitDebugField(instance, field, definition) {
  field(
    definition.key,
    () => (definition.source === 'data' ? instance.自定义数据.get(definition.key) : instance[definition.key]),
    definition.type,
  );
}

/** The callback receives a lazy value so presentation selects appendChild before value getters. */
export function visitDebugFields(instance, ports, field) {
  emitDebugField(instance, field, debugToolFields.enhancement);
  if (instance instanceof ports.types.物品 && !(instance instanceof ports.types.怪物))
    emitDebugField(instance, field, debugToolFields.quality);
  if (instance instanceof ports.types.武器类 || instance instanceof ports.types.防御装备类) {
    emitDebugField(instance, field, debugToolFields.durability);
    emitDebugField(instance, field, debugToolFields.unbreakable);
  }
  if (instance instanceof ports.types.武器类) {
    emitDebugField(instance, field, debugToolFields.weaponAttack);
    emitDebugField(instance, field, debugToolFields.cooldown);
  }
  if (instance instanceof ports.types.防御装备类) emitDebugField(instance, field, debugToolFields.defense);
  if (instance instanceof ports.types.药水类) {
    emitDebugField(instance, field, debugToolFields.potency);
    emitDebugField(instance, field, debugToolFields.duration);
  }
  if (instance instanceof ports.types.卷轴类) emitDebugField(instance, field, debugToolFields.unlocked);
  if (instance instanceof ports.types.怪物) {
    emitDebugField(instance, field, debugToolFields.monsterHealth);
    emitDebugField(instance, field, debugToolFields.monsterAttack);
  }
}

const dataKeys = Object.freeze(
  Object.values(debugToolFields)
    .filter((definition) => definition.config === 'data')
    .map((definition) => definition.key)
    .filter((key, index, keys) => keys.indexOf(key) === index),
);

/** GUI numeric conversion differs from child editors: even text inputs are parsed numerically. */
export function collectDebugConfiguration(visit) {
  const config = {},
    data = {};
  visit((key, readType, readChecked, readValue) => {
    const value =
      readType() === 'checkbox'
        ? readChecked()
        : isNaN(parseFloat(readValue()))
          ? readValue()
          : parseFloat(readValue());
    if (dataKeys.includes(key)) data[key] = value;
    else config[key] = value;
  });
  if (Object.keys(data).length > 0) config.数据 = data;
  return config;
}

export function createDebugGuiCommand(command, className, configuration) {
  return `${command}:{"类名":"${className}", "属性": ${JSON.stringify(configuration)}}`;
}
