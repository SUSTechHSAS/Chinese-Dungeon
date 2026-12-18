export function calculateEndingRating(actor, statistics, capabilities) {
  if (actor == null) throw new TypeError('Ending rating requires an explicit actor');

  let score = 75;
  const comments = {
    positive: [],
    neutral: [],
    negative: [],
  };

  if (statistics.游戏时长秒 < 12000) {
    score += 20;
    comments.positive.push('风驰电掣');
  } else if (statistics.游戏时长秒 > 36000) {
    score -= 10;
    comments.negative.push('一次漫长的苦旅');
  } else {
    comments.neutral.push('步履不停');
  }

  if (statistics.承受伤害 === 0) {
    score += 30;
    comments.positive.push('毫发无伤的幻神');
  } else if (statistics.承受伤害 < 600) {
    score += 10;
    comments.positive.push('身法灵动');
  } else if (statistics.承受伤害 > 2000) {
    score -= 10;
    comments.negative.push('伤痕累累');
  }

  if (statistics.击杀怪物 > 500) {
    score += 15;
    comments.positive.push('地牢灾星');
  } else if (statistics.击杀怪物 < 300) {
    score -= 5;
  } else {
    comments.neutral.push('清道夫');
  }

  if (statistics.获得金币 > 200) {
    score += 10;
    comments.positive.push('富甲一方');
  }

  if (capabilities.getDeathCount(actor) === 0) {
    score += 25;
    comments.positive.push('不灭灵魂');
  } else {
    score -= capabilities.getDeathCount(actor);
    comments.negative.push(`浴火重生x${capabilities.getDeathCount(actor)}`);
  }

  let finalComment = '';
  if (comments.positive.length >= 2) {
    finalComment = `“${comments.positive[0]}，${comments.positive[1]}”`;
  } else if (comments.positive.length === 1) {
    finalComment =
      comments.neutral.length > 0
        ? `“${comments.positive[0]}，亦是${comments.neutral[0]}”`
        : `“${comments.positive[0]}”`;
  } else if (comments.negative.length > 0) {
    finalComment = `“${comments.negative.join('，')}”`;
  } else {
    finalComment = '“一次平凡但完整的冒险”';
  }

  if (score >= 135)
    return {
      评级: 'S+',
      标题: '地牢传奇',
      颜色类: '评级-S-plus',
      结束语: '你的事迹，已成为地牢中永恒的神话。\n' + finalComment,
    };
  if (score >= 120)
    return {
      评级: 'S',
      标题: '地牢征服者',
      颜色类: '评级-S',
      结束语: '黑暗在你面前退却，你已是此地无可争议的主宰。\n' + finalComment,
    };
  if (score >= 100)
    return {
      评级: 'A',
      标题: '英勇探险家',
      颜色类: '评级-A',
      结束语: '凭借勇气与智慧，你战胜了所有险阻。\n' + finalComment,
    };
  if (score >= 85)
    return {
      评级: 'B',
      标题: '熟练的冒险者',
      颜色类: '评级-B',
      结束语: '历经磨难，地牢的秘密已向你敞开。' + finalComment,
    };
  if (score >= 70)
    return {
      评级: 'C',
      标题: '幸存者',
      颜色类: '评级-C',
      结束语: '你在深渊的边缘走了一遭，并活了下来。\n' + finalComment,
    };
  return { 评级: 'D', 标题: '惨胜', 颜色类: '评级-D', 结束语: '你赢了，但代价是什么呢？\n' + finalComment };
}
