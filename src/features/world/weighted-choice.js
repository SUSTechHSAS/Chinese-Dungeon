import { shuffleInPlace } from '../../core/shuffle.js';
export function chooseWeightedOption(options, getRandom) {
  const shuffled = shuffleInPlace([...options], () => getRandom());
  let cumulativeWeight = 0;
  const cumulative = shuffled.map((option) => {
    cumulativeWeight += option.权重;
    return { ...option, 累计权重: cumulativeWeight };
  });

  const target = getRandom() * cumulativeWeight;
  let left = 0;
  let right = cumulative.length - 1;
  while (left <= right) {
    const middle = Math.floor((left + right) / 2);
    if (target <= cumulative[middle].累计权重) {
      if (middle === 0 || target > cumulative[middle - 1].累计权重)
        return cumulative[middle].值 || cumulative[middle];
      right = middle - 1;
    } else {
      left = middle + 1;
    }
  }
  return cumulative[0]?.值 || cumulative[0];
}
