function randomWrenchValue(current, first, second, ports) {
  const min = parseFloat(first);
  const max = parseFloat(second);
  if (!isNaN(min) && !isNaN(max))
    return (
      Math.floor(
        Reflect.apply(ports.effects.getRandom(ports.actor), undefined, []) *
          (Math.max(min, max) - Math.min(min, max) + 1),
      ) + Math.min(min, max)
    );
  return current;
}

/** One vocabulary for rule evaluation and the operation selector; arithmetic keeps legacy fallbacks. */
export const wrenchOperations = Object.freeze(
  [
    {
      value: '+',
      label: '+',
      evaluate: (current, value) => (typeof current === 'number' ? current + (value || 0) : current),
    },
    {
      value: '-',
      label: '-',
      evaluate: (current, value) => (typeof current === 'number' ? current - (value || 0) : current),
    },
    {
      value: '*',
      label: '×',
      evaluate: (current, value) => (typeof current === 'number' ? current * (value || 1) : current),
    },
    {
      value: '/',
      label: '÷',
      evaluate: (current, value) =>
        typeof current === 'number' && (value || 0) !== 0 ? current / (value || 1) : current,
    },
    { value: '=', label: '=', evaluate: (_current, value) => value },
    { value: 'rand', label: '随机', evaluate: randomWrenchValue },
  ].map(Object.freeze),
);

function resolveWrenchProperty(entity, rule) {
  const path = rule.属性.split('.');
  let target = entity;
  let custom = false;
  for (let index = 0; index < path.length - 1; index++) {
    const part = path[index];
    if (part === '自定义数据') {
      target = target.自定义数据;
      custom = true;
    } else {
      if (typeof target[part] === 'undefined') return;
      target = target[part];
    }
  }
  const key = path[path.length - 1];
  if (!target) return;
  return { target, key, custom };
}

function parseWrenchValue(value) {
  if (String(value).toLowerCase() === 'true') return true;
  if (String(value).toLowerCase() === 'false') return false;
  if (!isNaN(parseFloat(value))) return parseFloat(value);
  return value;
}

export function applyWrenchRule(entity, rule, ports) {
  const binding = resolveWrenchProperty(entity, rule);
  if (!binding) return;
  const { target, key, custom } = binding;
  const current = custom ? target.get(key) : target[key];
  let first = rule.数值1;
  const second = rule.数值2;
  first = parseWrenchValue(first);
  const operator = rule.操作;
  const operation = wrenchOperations.find((entry) => entry.value === operator);
  const next = operation
    ? Reflect.apply(operation.evaluate, undefined, [current, first, second, ports])
    : current;
  if (custom) target.set(key, next);
  else target[key] = next;
  if (entity instanceof ports.types.怪物 && (key === '基础生命值' || key === '生命值'))
    entity.当前生命值 = next;
}

export function applyWrenchRules(entity, rules, ports) {
  if (!rules || rules.length === 0) {
    Reflect.apply(ports.effects.getNotify(ports.actor), undefined, ['当前快捷槽没有定义任何规则。', '警告']);
    return;
  }
  rules.forEach((rule) => {
    Reflect.apply(ports.effects.getApplyRule(ports.actor), undefined, [entity, rule]);
  });
  Reflect.apply(ports.effects.getNotify(ports.actor), undefined, [
    `已对 ${entity.名称 || entity.类型} 应用 ${rules.length} 条规则。`,
    '成功',
  ]);
  Reflect.apply(ports.effects.getRender(ports.actor), undefined, []);
}

/** Select the live destination before asking the UI for its value, matching assignment evaluation. */
export function changeWrenchRule(index, key, readValue, ports) {
  ports.ruleSets[ports.slot][index][key] = Reflect.apply(readValue, undefined, []);
}

export function addWrenchRule(ports) {
  if (!ports.ruleSets[ports.slot]) ports.ruleSets[ports.slot] = [];
  ports.ruleSets[ports.slot].push({ 属性: '品质', 操作: '=', 数值1: '1' });
}

export function removeWrenchRule(index, ports) {
  ports.ruleSets[ports.slot].splice(index, 1);
}
