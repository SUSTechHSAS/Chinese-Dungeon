// Presentation metadata lives with permanent bonuses so ordinary saves and native reconnects
// retain it. It is never added to combat attributes or replayed as a talent action.
export const UPGRADE_HISTORY = '已选楼层天赋';

export function recordUpgradeBonus(permanent, talent) {
  if (typeof talent?.id !== 'string' || !talent.id || talent.id.length > 256) return;
  const history = Array.isArray(permanent[UPGRADE_HISTORY]) ? permanent[UPGRADE_HISTORY] : [];
  const entry = history.find((value) => value.id === talent.id);
  permanent[UPGRADE_HISTORY] = entry
    ? history.map((value) => (value === entry ? { id: value.id, count: value.count + 1 } : value))
    : [...history, { id: talent.id, count: 1 }];
}

const professions = Object.freeze({
  战士: '攻击 +2；初始钢制长剑',
  法师: '每层初始能量 +20；初始橡木法杖',
  忍者: '移动步数 +1；初始剧毒匕首',
  游侠: '透视；初始穿云箭',
  甲兵: '防御 +2；初始钢制板甲',
  死灵: '初始死灵法杖',
});
const labels = Object.freeze({
  攻击加成: '攻击',
  防御加成: '防御',
  最大生命值加成: '生命上限',
  初始能量加成: '每层初始能量',
  移动步数: '移动步数',
  视野加成: '视野',
  暴击率: '暴击率',
  闪避率: '闪避率',
  幸运值: '幸运',
  掉落倍率: '掉落倍率',
  耐久消耗减免: '耐久减免',
  商店价格倍率: '商店价格',
  能量自然恢复: '每回合能量恢复',
  生命自然恢复: '每回合生命恢复',
  能量流失: '每回合能量流失',
  挑战波数增加: '挑战波数',
  怪物反伤: '怪物反伤',
  随机掉落: '移动随机掉落',
  能挖掘墙壁: '挖掘墙壁',
});
const percentages = new Set(['暴击率', '闪避率', '幸运值', '掉落倍率', '耐久消耗减免', '商店价格倍率']);
const number = (value) => String(Number(value.toFixed(2)));

/** Read the local/recipient actor only; source catalogs supply names without executing effects. */
export function playerBonusSummary(actor, shrines = []) {
  const permanent = actor.permanentBuffs ?? {};
  const rows = [
    { text: `职业：${actor.profession || '无职业'}`, detail: professions[actor.profession] ?? '' },
  ];
  if (professions[actor.profession]) rows.push({ text: professions[actor.profession], kind: 'profession' });
  const shrineRows = [...(permanent.已获得效果 ?? [])].map((id) => {
    const effect = shrines.find((value) => value.id === id);
    return {
      text: effect?.名称 ?? id,
      detail: effect?.描述 ?? '',
      kind: effect?.类型 === '诅咒' ? 'curse' : 'blessing',
    };
  });
  rows.push({
    text: '神龛：' + (shrineRows.length ? shrineRows.map((row) => row.text).join('、') : '无'),
    detail: shrineRows.map((row) => `${row.text}：${row.detail}`).join('\n'),
    kind: shrineRows.some((row) => row.kind === 'curse') ? 'curse' : 'blessing',
  });
  const totals = Object.entries(permanent).flatMap(([key, value]) => {
    if (!Object.hasOwn(labels, key)) return [];
    if (value === true) return [labels[key]];
    if (!Number.isFinite(value) || value === 0) return [];
    return [
      `${labels[key]} ${value > 0 ? '+' : ''}${number(value * (percentages.has(key) ? 100 : 1))}${percentages.has(key) ? '%' : ''}`,
    ];
  });
  rows.push({
    text: '永久效果：' + (totals.join('，') || '无'),
    detail: '已汇总神龛、天赋和泉水的永久加成。职业加成单独列出。',
  });
  return rows;
}
