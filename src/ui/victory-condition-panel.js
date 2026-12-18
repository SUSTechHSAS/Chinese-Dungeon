import {
  getCurrentHealth,
  getMinimumHealthColor,
  getMinimumHealthUpdate,
  getRemainingConditionColor,
  getRemainingConditionProgress,
  getRemainingConditionUpdate,
  hasVisibleVictoryConditions,
} from './victory-condition-display.js';

export function updateVictoryConditionPanel(actor, ports) {
  if (actor == null) throw new TypeError('Victory display requires an explicit actor');
  const conditions = ports.getConditions();

  const clear = (type) => {
    if (ports.getHintGroup()[type]) {
      ports.getHintGroup()[type].销毁();
      ports.getHintGroup()[type] = null;
    }
  };

  if (
    !hasVisibleVictoryConditions(conditions) ||
    (ports.getGameMode() !== '编辑器游玩' && ports.getGameMode() !== '游戏中')
  ) {
    Object.keys(ports.getHintGroup()).forEach(clear);
    return;
  }

  if (!ports.getHintGroup().标题) {
    ports.getHintGroup().标题 = new (ports.getTextElementConstructor())({ 内容: '胜利条件:' });
    const title = ports.getHintGroup().标题.容器元素.querySelector('.hud-label');
    if (title) title.style.fontWeight = 'bold';
    ports.getHintGroup().标题.容器元素.style.marginTop = '8px';
    ports.getHintGroup().标题.容器元素.style.borderTop = '1px dashed #444';
    ports.getHintGroup().标题.容器元素.style.paddingTop = '8px';
  }

  if (conditions.回合数限制 > 0) {
    if (!ports.getHintGroup().回合) {
      ports.getHintGroup().回合 = new (ports.getProgressElementConstructor())({
        图标: ports.getIcon('沙漏'),
        初始值: 0,
      });
    }
    const progress = getRemainingConditionProgress(actor, '回合数限制', () => conditions.回合数限制);
    const color = getRemainingConditionColor(actor, '回合数限制', () => conditions.回合数限制);
    ports
      .getHintGroup()
      .回合.更新(
        getRemainingConditionUpdate(actor, '回合数限制', () => conditions.回合数限制, progress, color),
      );
  } else {
    clear('回合');
  }

  if (conditions.伤害限制 > 0) {
    if (!ports.getHintGroup().伤害) {
      ports.getHintGroup().伤害 = new (ports.getProgressElementConstructor())({
        图标: ports.getIcon('爱心'),
        初始值: 0,
      });
    }
    const progress = getRemainingConditionProgress(actor, '伤害限制', () => conditions.伤害限制);
    const color = getRemainingConditionColor(actor, '伤害限制', () => conditions.伤害限制);
    ports
      .getHintGroup()
      .伤害.更新(
        getRemainingConditionUpdate(actor, '伤害限制', () => conditions.伤害限制, progress, color, true),
      );
  } else {
    clear('伤害');
  }

  if (conditions.生命下限 > 0) {
    if (!ports.getHintGroup().生命) {
      ports.getHintGroup().生命 = new (ports.getProgressElementConstructor())({
        图标: ports.getIcon('修补心'),
        初始值: 100,
      });
    }
    const currentHealth = getCurrentHealth(actor);
    const color = getMinimumHealthColor(currentHealth, () => conditions.生命下限);
    const maxHealth = 100 + (actor.attributes.最大生命值加成 || 0);
    ports
      .getHintGroup()
      .生命.更新(getMinimumHealthUpdate(currentHealth, () => conditions.生命下限, color, maxHealth));
  } else {
    clear('生命');
  }

  if (conditions.死亡次数限制 > 0) {
    if (!ports.getHintGroup().死亡) {
      ports.getHintGroup().死亡 = new (ports.getProgressElementConstructor())({
        图标: ports.getIcon('死亡图标'),
        初始值: 100,
      });
    }
    const progress = getRemainingConditionProgress(actor, '死亡次数限制', () => conditions.死亡次数限制);
    const color = getRemainingConditionColor(actor, '死亡次数限制', () => conditions.死亡次数限制, true);
    ports
      .getHintGroup()
      .死亡.更新(
        getRemainingConditionUpdate(actor, '死亡次数限制', () => conditions.死亡次数限制, progress, color),
      );
  } else {
    clear('死亡');
  }
}
