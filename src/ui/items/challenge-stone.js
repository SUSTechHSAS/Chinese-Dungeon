export function interactWithSurvivalStone(stone, ports) {
  if (ports.game.survivalActive) {
    Reflect.apply(ports.effects.getNotify(), undefined, ['已有挑战正在进行！', '错误']);
    return false;
  }

  if (stone.自定义数据.get('已激活')) {
    Reflect.apply(ports.effects.getNotify(), undefined, ['石碑上的能量已经平息。', '信息']);
    return false;
  }

  Reflect.apply(ports.effects.getConfirm(), undefined, [
    '你确定要激活石碑，开始无尽的生存挑战吗？挑战将在你倒下时结束。',
    () => stone.开始生存挑战(),
  ]);
  return true;
}
