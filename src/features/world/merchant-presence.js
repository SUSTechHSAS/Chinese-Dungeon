/** Remove a merchant only while it still owns its recorded world cell. */
export function removeMerchant(merchant, manner, ports) {
  if (merchant.x !== null && merchant.y !== null) {
    const cell = ports.world.getCell(merchant.y, merchant.x);
    if (cell?.关联物品 !== merchant) return false;
    cell.关联物品 = null;
    if (cell.类型 === ports.data.itemCellType) cell.类型 = null;
    ports.effects.getLog().call(void 0, `神秘商人${manner}消失了。`, '信息');
    ports.effects.getDraw().call(void 0);
    return true;
  }
  return false;
}
