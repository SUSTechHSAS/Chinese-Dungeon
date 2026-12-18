import { sortPropertyItemPool } from './property-list-controls.js';

function createDropModal(session) {
  const overlay = session.ports.document.createElement('div');
  overlay.className = '重铸遮罩';
  overlay.style.zIndex = '10008';
  const panel = session.ports.document.createElement('div');
  panel.className = '重铸弹窗';
  panel.style.maxWidth = '350px';
  panel.innerHTML = `
    <div class="重铸弹窗-header">
      <h3>选择掉落物</h3>
      <button class="关闭按钮">&times;</button>
    </div>
    <div class="重铸弹窗-items" style="max-height: 60vh; display: flex; flex-direction: column; gap: 5px;"></div>
  `;
  overlay.appendChild(panel);
  session.ports.document.body.appendChild(overlay);
  return { overlay, panel };
}

function createDropChoice(session, text, iconHTML, choose) {
  const entry = session.ports.document.createElement('div');
  entry.className = '掉落物选择条目';
  entry.style.cssText =
    'display: flex; align-items: center; gap: 10px; padding: 8px 12px; border-radius: 6px; cursor: pointer; transition: background-color 0.2s;';
  entry.innerHTML = `<span style="font-size: 1.5em; flex-shrink: 0; width: 24px; text-align: center;">${iconHTML}</span><span>${text}</span>`;
  entry.onmouseover = () => (entry.style.backgroundColor = 'rgba(255,255,255,0.1)');
  entry.onmouseout = () => (entry.style.backgroundColor = 'transparent');
  entry.onclick = choose;
  return entry;
}

function getDropPool(definitions) {
  const pool = definitions.filter((definition) => {
    try {
      const preview = new definition.类({});
      const types = ['武器', '防御装备', '药水', '卷轴', '饰品', '消耗品', '钥匙', '金币', '工具', '炸弹'];
      return types.includes(preview.类型);
    } catch {
      return false;
    }
  });
  // Only filtering catches construction errors; sort/row previews still throw.
  return sortPropertyItemPool(pool);
}

/** A drop is selected by preview name, but instantiated only from its chosen
 * definition. Universal keys and duplicate display names remain separate rules.
 */
export function openMonsterDropSelector(session, refresh) {
  const { target } = session;
  const { overlay, panel } = createDropModal(session);
  const list = panel.querySelector('.重铸弹窗-items');
  const { items: allItems } = Reflect.apply(
    session.ports.effects.getDefinitions(session.ports.actor),
    undefined,
    [],
  );
  const empty = createDropChoice(session, '无掉落物', '🚫', () => {
    target.掉落物 = null;
    target.掉落概率 = 0;
    refresh();
    overlay.remove();
  });
  list.appendChild(empty);
  const names = new Set();
  const pool = getDropPool(allItems);
  pool.forEach((definition) => {
    const preview = new definition.类({});
    const name = preview.名称 || preview.类型;
    if (!(preview instanceof session.ports.types.万能钥匙) && name && !names.has(name)) {
      const entry = createDropChoice(
        session,
        name,
        Reflect.apply(session.ports.effects.getIconHTML(session.ports.actor), undefined, [preview.图标]),
        () => {
          target.掉落物 = new definition.类({});
          target.掉落概率 = 1;
          refresh();
          overlay.remove();
        },
      );
      list.appendChild(entry);
      names.add(name);
    }
  });
  panel.querySelector('.关闭按钮').onclick = () => overlay.remove();
  overlay.onclick = (event) => {
    if (event.target === overlay) overlay.remove();
  };
}
