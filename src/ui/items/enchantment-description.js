export function formatEnchantmentDescription(enchantments) {
  const numberToRoman = (num) => {
    const romanMap = {
      1: 'I',
      2: 'II',
      3: 'III',
      4: 'IV',
      5: 'V',
      6: 'VI',
      7: 'VII',
      8: 'VIII',
      9: 'IX',
      10: 'X',
    };
    return romanMap[num] || '';
  };

  return enchantments
    .map((enchant) => {
      const romanLevel = numberToRoman(enchant.等级);
      return `[${enchant.种类}] ${romanLevel}级`;
    })
    .join('\n');
}
