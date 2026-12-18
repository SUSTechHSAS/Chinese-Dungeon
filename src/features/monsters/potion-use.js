function invoke(selector, receiver, args) {
  return Reflect.apply(selector(), receiver, args);
}

export function tryMonsterPotion(actor, monster, ports, body = actor) {
  if (!monster.携带药水 || !body) return false;
  const playerDistance = Math.abs(monster.x - body.position.x) + Math.abs(monster.y - body.position.y);
  const viewRange = Math.floor(ports.view.cameraDisplaySize / 2) + 3;
  if (playerDistance > viewRange) return false;

  if (monster.药水使用冷却 === undefined) monster.药水使用冷却 = 2;
  if (monster.药水使用冷却 > 0) {
    monster.药水使用冷却--;
    return false;
  }

  let used = false;
  const potionType = monster.携带药水.类型;
  if (potionType === '一次性治疗' && monster.当前生命值 / monster.生命值 < 0.2) {
    used = true;
    monster.当前生命值 = Math.min(monster.生命值, monster.当前生命值 + monster.携带药水.值);
    invoke(() => ports.effects.getLog(), undefined, [
      `${monster.类型} 使用了治疗药水，恢复了 ${monster.携带药水.值} 点生命！`,
      '警告',
    ]);
    invoke(() => ports.effects.getPlanCellEffects(), undefined, [[{ x: monster.x, y: monster.y }], '00FF00']);
  } else if (potionType === '永久强化' && !monster.强化 && monster.当前生命值 / monster.生命值 < 0.7) {
    used = true;
    monster.强化 = true;
    monster.当前生命值 = monster.生命值;
    monster.永久增益.push({ 类型: potionType, 图标: monster.携带药水.图标, 值: monster.携带药水.值 });
    invoke(() => ports.effects.getLog(), undefined, [`${monster.类型} 使用了强化药水，变得更强了！`, '警告']);
    invoke(() => ports.effects.getPlanCellEffects(), undefined, [[{ x: monster.x, y: monster.y }], 'FF0000']);
  } else if (
    potionType === '永久隐身' &&
    monster.当前生命值 / monster.生命值 < 0.4 &&
    !monster.永久增益.some((buff) => buff.类型 === '永久隐身')
  ) {
    used = true;
    monster.图标 = ' ';
    monster.永久增益.push({ 类型: potionType, 图标: monster.携带药水.图标 });
    invoke(() => ports.effects.getLog(), undefined, [`${monster.类型} 使用了隐身药水，消失了！`, '警告']);
  } else if (
    potionType === '永久速度' &&
    playerDistance > monster.跟踪距离 / 2 &&
    !monster.永久增益.some((buff) => buff.类型 === '永久速度')
  ) {
    used = true;
    monster.永久增益.push({ 类型: '永久速度', 图标: monster.携带药水.图标, 值: monster.携带药水.值 });
    invoke(() => ports.effects.getLog(), undefined, [`${monster.类型} 使用了速度药水，移动更快了！`, '警告']);
  } else if (
    potionType === '永久抗火' &&
    ports.world.monsterStatuses.get(monster)?.类型 === '火焰' &&
    !monster.永久增益.some((buff) => buff.类型 === '永久抗火')
  ) {
    used = true;
    monster.永久增益.push({ 类型: potionType, 图标: monster.携带药水.图标 });
    ports.world.monsterStatuses.get(monster).移除状态();
    invoke(() => ports.effects.getLog(), undefined, [`${monster.类型} 获得了永久火焰抗性！`, '警告']);
  } else if (
    potionType === '永久抗毒' &&
    ports.world.monsterStatuses.get(monster)?.类型 === '中毒' &&
    !monster.永久增益.some((buff) => buff.类型 === '永久抗毒')
  ) {
    used = true;
    monster.永久增益.push({ 类型: potionType, 图标: monster.携带药水.图标 });
    ports.world.monsterStatuses.get(monster).移除状态();
    invoke(() => ports.effects.getLog(), undefined, [`${monster.类型} 获得了永久剧毒抗性！`, '警告']);
  } else if (
    potionType === '永久解冻' &&
    ports.world.monsterStatuses.get(monster)?.类型 === '冻结' &&
    !monster.永久增益.some((buff) => buff.类型 === '永久解冻')
  ) {
    used = true;
    monster.永久增益.push({ 类型: potionType, 图标: monster.携带药水.图标 });
    ports.world.monsterStatuses.get(monster).移除状态();
    invoke(() => ports.effects.getLog(), undefined, [`${monster.类型} 解除了冻结并获得了永久抗性！`, '警告']);
  } else if (
    potionType === '永久力量' &&
    !monster.永久增益.some((buff) => buff.类型 === '永久力量') &&
    monster.当前生命值 / monster.生命值 < 0.7
  ) {
    used = true;
    monster.永久增益.push({ 类型: potionType, 图标: monster.携带药水.图标, 值: monster.携带药水.值 });
    invoke(() => ports.effects.getLog(), undefined, [`${monster.类型} 的力量永久增强了！`, '警告']);
  }

  if (!used) return false;
  monster.携带药水 = null;
  invoke(() => ports.effects.getHealthBar(monster), monster, []);
  return true;
}
