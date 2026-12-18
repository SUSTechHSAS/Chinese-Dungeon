/** Child editors distinguish array descriptions, named configurations and real instances. */
export function createSubpropertySession(ports, parent, key, index, className) {
  const isArrayEntry = index !== undefined;
  const source = isArrayEntry ? parent[key][index] : parent instanceof Map ? parent.get(key) : parent[key];
  if (!source) {
    Reflect.apply(ports.effects.getNotify(ports.actor), undefined, ['没有可编辑的对象！', '错误']);
    return;
  }
  const isDescription = isArrayEntry && source.类名;
  const typeName = isDescription ? source.类名 : className || source.constructor.name;
  const Type = ports.constructors[typeName];
  if (!Type) {
    Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [`找不到物品类: ${typeName}`, '错误']);
    return;
  }
  const instance = isDescription
    ? new Type(source.配置 || {})
    : className
      ? new Type(source || {})
      : Reflect.apply(ports.effects.getClone(ports.actor), undefined, [source]);
  return { parent, key, index, className, isDescription, instance };
}

const excludedFields = [
  '唯一标识',
  '图标',
  '类型',
  '名称',
  '效果描述',
  '是否隐藏',
  '是否正常物品',
  '能否拾起',
  '阻碍怪物',
];
const isScalar = (value) => ['string', 'number', 'boolean'].includes(typeof value);

/** Visit synchronously: rendering one field may change the next value or custom-data map. */
export function visitSubpropertyFields(ports, session, field, customHeading) {
  const instance = session.instance;
  if (instance instanceof ports.types.怪物) {
    field('强化', () => instance.强化, false);
    field('基础生命值', () => instance.基础生命值, false);
    field('基础攻击力', () => instance.基础攻击力, false);
  } else {
    Object.keys(instance).forEach((key) => {
      const value = instance[key];
      if (isScalar(value) && !excludedFields.includes(key)) field(key, () => value, false);
    });
    if (instance.自定义数据 instanceof Map) {
      customHeading();
      instance.自定义数据.forEach((value, key) => {
        if (isScalar(value)) field(key, () => value, true);
      });
    }
  }
}

/** Unlike the main panel, text stays textual except for the two boolean spellings. */
export function readSubpropertyValue(readType, readValue, readChecked) {
  let value =
    readType() === 'checkbox'
      ? readChecked()
      : isNaN(parseFloat(readValue())) || readType() === 'text'
        ? readValue()
        : parseFloat(readValue());
  if (String(value).toLowerCase() === 'true') value = true;
  if (String(value).toLowerCase() === 'false') value = false;
  return value;
}

export function commitSubpropertySession(session, configuration, customData) {
  const { parent, key, index, className, isDescription, instance } = session;
  const finalConfiguration = { ...configuration, ...customData, 数据: customData };
  if (isDescription) {
    parent[key][index].配置 = finalConfiguration;
  } else if (className) {
    if (parent instanceof Map) parent.set(key, finalConfiguration);
    else parent[key] = finalConfiguration;
  } else {
    const replacement = new instance.constructor({});
    Object.assign(replacement, configuration);
    if (replacement.自定义数据) {
      for (const [entryKey, value] of Object.entries(customData)) {
        replacement.自定义数据.set(entryKey, value);
      }
    }
    // Original instance editing uses an object property even when parent is a Map.
    if (index === undefined) parent[key] = replacement;
    else parent[key][index] = replacement;
  }
}
