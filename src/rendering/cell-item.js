import { drawCellItemIcon } from './cell-item-icon.js';
import {
  drawCellBucketBadge,
  drawCellMaterialBadge,
  drawCellCounters,
  drawCellItemFlags,
  drawCellDurability,
} from './cell-item-details.js';
export function drawCellItem(ports, cell, 屏幕X, 屏幕Y) {
  Reflect.apply(ports.effects.getSyncContext(ports.actor), undefined, [ports.ctx]);
  const item = cell.关联物品;
  if (!item) return;
  if (cell.关联物品.是否为隐藏物品 && !(ports.actor.attributes.透视 || ports.mode === '地图编辑器')) return;

  const isRevealedTrap =
    (cell.关联物品 instanceof ports.types.陷阱基类 || cell.关联物品 instanceof ports.types.隐形毒气陷阱) &&
    cell.关联物品.是否为隐藏物品 &&
    (ports.actor.attributes.透视 || ports.mode === '地图编辑器');

  ports.ctx.save();
  ports.ctx.globalAlpha = 1;
  if (isRevealedTrap) ports.ctx.globalAlpha = 0.55;

  Reflect.apply(ports.effects.getSetAlign(ports.actor), undefined, [ports.ctx, 'center', 'middle']);

  const frame = { 屏幕X, 屏幕Y, isRevealedTrap, isFence: ports.isFence?.(item) };
  if (drawCellItemIcon(ports, cell, frame)) return;
  drawCellBucketBadge(ports, cell, frame);
  drawCellMaterialBadge(ports, cell, frame);
  drawCellCounters(ports, cell, frame);
  drawCellItemFlags(ports, cell, frame);
  ports.ctx.restore();
  drawCellDurability(ports, cell, frame);
}
