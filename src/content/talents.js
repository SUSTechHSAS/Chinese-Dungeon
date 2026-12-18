/**
 * content/talents
 * Migrated v1535 source — edit this module; builds do not regenerate it.
 * Dependencies are explicit through the injected GameRuntime.
 */
export const id = 'content/talents';

export function install($game) {
  // Original statement 48, HTML line 6869
  $game.addInitializer(48, function () {
    $game.initialize('玩家天赋池', [
      {
        id: '力量强化',
        名称: '蛮牛之力',
        图标: '💪',
        描述: '你的基础攻击力永久提升 2 点。',
        稀有度: '普通',
        权重: 100,
        行动: (actor) => {
          actor.attributes.攻击加成 += 2;
        },
      },
      {
        id: '防御强化',
        名称: '铁皮护身',
        图标: '🛡️',
        描述: '你的基础防御力永久提升 1 点。',
        稀有度: '普通',
        权重: 100,
        行动: (actor) => {
          actor.attributes.防御加成 += 1;
        },
      },
      {
        id: '生命强化',
        名称: '巨人血统',
        图标: '❤️',
        描述: '最大生命值上限提升 20 点，并恢复等量生命。',
        稀有度: '普通',
        权重: 100,
        行动: (actor, capabilities) => {
          actor.attributes.最大生命值加成 += 20;
          capabilities.updateInterface();
        },
      },
      {
        id: '能量强化',
        名称: '奥术智慧',
        图标: '🧠',
        描述: '最大能量上限提升 20 点，并恢复等量能量。',
        稀有度: '普通',
        权重: 100,
        行动: (actor, capabilities) => {
          actor.attributes.初始能量加成 += 20;
          capabilities.updateInterface();
        },
      },
      {
        id: '致命一击',
        名称: '弱点洞察',
        图标: '🎯',
        描述: '暴击几率永久提升 5%。',
        稀有度: '稀有',
        权重: 60,
        行动: (actor) => {
          actor.attributes.暴击率 = (actor.attributes.暴击率 || 0) + 0.05;
        },
      },
      {
        id: '灵动身法',
        名称: '幻影步',
        图标: '👻',
        描述: '闪避几率永久提升 5%。',
        稀有度: '稀有',
        权重: 60,
        行动: (actor) => {
          actor.attributes.闪避率 = (actor.attributes.闪避率 || 0) + 0.05;
        },
      },
      {
        id: '能量再生',
        名称: '法力之泉',
        图标: '⛲',
        描述: '每回合自动恢复 0.5 点能量。',
        稀有度: '史诗',
        权重: 30,
        行动: (actor) => {
          actor.attributes.能量自然恢复 = (actor.attributes.能量自然恢复 || 0) + 0.5;
        },
      },
      {
        id: '贪婪本性',
        名称: '点金手',
        图标: '💰',
        描述: '所有来源的金币获取量增加 20% (商店折扣)。',
        稀有度: '稀有',
        权重: 50,
        行动: (actor) => {
          actor.attributes.商店价格倍率 *= 0.8;
        },
      },
      {
        id: '生命再生',
        名称: '巨魔之血',
        图标: '🩸',
        描述: '每回合自动恢复 0.2 点生命值。',
        稀有度: '史诗',
        权重: 20,
        行动: (actor) => {
          actor.attributes.生命自然恢复 = (actor.attributes.生命自然恢复 || 0) + 0.2;
        },
      },
      {
        id: '鹰眼视觉',
        名称: '鹰眼',
        图标: '👁️',
        描述: '视野范围永久增加 1 格。',
        稀有度: '稀有',
        权重: 50,
        行动: (actor, capabilities) => {
          actor.attributes.视野加成 = (actor.attributes.视野加成 || 0) + 1;
          capabilities.initializeCanvas();
          capabilities.updateViewport();
        },
      },
      {
        id: '幸运眷顾',
        名称: '命运之子',
        图标: '🍀',
        描述: '幸运一击几率提升 3%，物品掉落率略微提升。',
        稀有度: '传说',
        权重: 10,
        行动: (actor) => {
          actor.attributes.幸运值 = (actor.attributes.幸运值 || 0) + 0.03;
          actor.attributes.掉落倍率 += 0.1;
        },
      },
      {
        id: '工匠大师',
        名称: '精工细作',
        图标: '⚒️',
        描述: '所有装备的耐久度消耗降低 10%。',
        稀有度: '史诗',
        权重: 25,
        行动: (actor) => {
          actor.attributes.耐久消耗减免 = 1 - (1 - (actor.attributes.耐久消耗减免 || 0)) * 0.9;
        },
      },
    ]);
  });
}
