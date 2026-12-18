/** Item previews are intentionally constructed per comparison, never cached.
 * Fluent selectors consume the sort result; standalone callers ignore it.
 */
export function sortPropertyItemPool(pool) {
  return pool.sort((a, b) => new a.类({}).名称.localeCompare(new b.类({}).名称, 'zh-Hans-CN'));
}

/** Read the label after allocation to retain the original DOM/getter order. */
export function createPropertyAddButton(session, readLabel, add) {
  const button = session.ports.document.createElement('button');
  button.textContent = readLabel();
  button.className = '菜单按钮';
  button.style.cssText = 'padding: 5px 10px; font-size: 0.8em; margin-top: 5px;';
  button.onclick = add;
  return button;
}
