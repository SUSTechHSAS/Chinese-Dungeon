const effectsPool = [
  ['治疗', 5, true, '药水'],
  ['能量', 5, true, '药水'],
  ['狂暴', 2, true, '药水'],
  ['神龟', 2, true, '药水'],
  ['隐身', 1, true, '药水'],
  ['透视', 1, true, '药水'],
  ['中毒', 3, false, '毒液'],
  ['缓慢', 1, false, '缓慢'],
  ['腐蚀', 1, false, '腐蚀怪物'],
  ['眩晕', 1, false, '眩晕'],
  ['火焰', 3, false, '火焰'],
];

export function useMysteryPotion(potion, scope) {
  const {
    actor,
    ports: { data, effects },
  } = scope;
  if (potion.堆叠数量 <= 0) return false;
  if (potion.自定义数据?.get('是否冻结')) {
    effects.getNotify(actor).call(void 0, '药水被冻住了，无法使用！', '警告');
    return false;
  }
  const pool = effectsPool.map(([type, strength, positive, icon]) => ({
    type,
    strength,
    positive,
    icon: data.icons[icon],
  }));
  const selected = pool[Math.floor(effects.getRandom(actor).call(void 0) * pool.length)];
  const duration = potion.持续时间;
  const strength = selected.strength + (potion.强化 ? 1 : 0);
  const Status = scope.getStatusType();
  new Status(
    selected.type,
    data.effectColors[data.effectNames[selected.type]],
    selected.icon,
    duration,
    duration,
    null,
    null,
    strength,
  );
  if (selected.positive)
    effects.getNotify(actor).call(void 0, `你获得了[${selected.type}]效果，持续 ${duration} 回合！`, '成功');
  else
    effects.getNotify(actor).call(void 0, `你遭到了[${selected.type}]效果，持续 ${duration} 回合！`, '错误');
  potion.堆叠数量 -= 1;
  effects.getDraw(actor).call(void 0);
  return true;
}
