import { roundDurability } from '../../features/items/durability.js';
export function createBaseItemTooltip(item, ports) {
  const lines = [];
  lines.push(`${item.获取名称()} `);
  lines.push(`类型：${item.类型} `);
  lines.push(`品质：${'★'.repeat(item.品质)} `);
  lines.push(`材质：${item.材质}`);

  if (item.最大堆叠数量 > 1) {
    lines.push(`堆叠：${item.堆叠数量} / ${item.最大堆叠数量}`);
  }
  if (item.效果描述) {
    lines.push(`效果描述：${item.效果描述} `);
  }

  const 融合Buffs = item.自定义数据?.get('fusedBuffs');
  if (融合Buffs && 融合Buffs.length > 0) {
    lines.push('--- 强化效果 ---');
    融合Buffs.forEach((buff) => {
      const 格式化Buff提示 = ports.格式化Buff提示;
      let buffs = 格式化Buff提示(buff);
      if (buffs) lines.push(buffs);
    });
  }

  if (item.自定义数据?.has('附魔') && item.自定义数据.get('附魔').length > 0) {
    const 获取附魔描述 = ports.获取附魔描述;
    const 附魔描述 = 获取附魔描述(item.自定义数据.get('附魔'));
    if (附魔描述) lines.push(附魔描述);
  }

  if (item.自定义数据?.has('耐久') && item.自定义数据?.has('原耐久')) {
    lines.push(`耐久：${roundDurability(item.自定义数据.get('耐久'))} / ${roundDurability(item.自定义数据.get('原耐久'))}`);
  }

  if (item.自定义数据?.has('冷却剩余') && item.自定义数据?.has('冷却回合')) {
    if (item.自定义数据.get('冷却回合') > 0) {
      lines.push(
        `冷却：${item.自定义数据.get('冷却剩余')} / ${item.最终冷却回合 || item.自定义数据.get('冷却回合')}回合`,
      );
    }
  }
  if (item.自定义数据?.get('不可破坏')) {
    lines.push('[不可破坏]');
  }

  return lines.filter((line) => line && line.trim() !== '').join('\n');
}
