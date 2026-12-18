import { healthShare } from '../rendering/party-view.js';

const rowViews = new WeakMap();

/**
 * Online party panel (protocol v2): one row per teammate with name, health, downed state and the
 * distance from the local player. Roster updates arrive with every step a teammate takes, so rows
 * are kept per player and only a changed text or bar width is written; nothing is rebuilt. Every
 * string is set as text, never HTML, because names come from other players. Clicking a row calls
 * `onSelect(id)` (walk to that teammate); an optional button calls `startTrade(id)` separately.
 * The rest of the panel lets clicks through to the map.
 */
export function renderPartyPanel(document, players, self, onSelect = null, startTrade = null) {
  let panel = document.getElementById('队伍面板');
  const party = (players ?? []).filter((player) => 'movedAt' in player);
  if (party.length === 0) {
    panel?.remove();
    return;
  }
  if (!panel) {
    panel = document.createElement('div');
    panel.id = '队伍面板';
    panel.setAttribute('aria-label', '队伍');
    Object.assign(panel.style, {
      position: 'fixed',
      top: '8px',
      right: '8px',
      minWidth: '150px',
      padding: '6px 8px',
      font: '12px sans-serif',
      color: '#fff',
      background: 'rgba(0, 0, 0, 0.6)',
      border: '1px solid #00AAFF',
      borderRadius: '4px',
      pointerEvents: 'none',
      zIndex: '900',
    });
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = '队伍开关';
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-controls', '队伍列表');
    toggle.addEventListener('click', (event) => {
      event.stopPropagation();
      toggle.setAttribute('aria-expanded', String(toggle.getAttribute('aria-expanded') !== 'true'));
      if (event.detail) toggle.blur();
    });
    const list = document.createElement('div');
    list.id = '队伍列表';
    panel.append(toggle, list);
    panel.__toggle = toggle;
    panel.__list = list;
    document.body.appendChild(panel);
  }
  panel.__onSelect = onSelect;
  panel.__startTrade = startTrade;
  if ((onSelect || startTrade) && !panel.__clicks) {
    panel.__clicks = true;
    panel.addEventListener('click', (event) => {
      const row = event.target.closest?.('.队伍成员');
      const trade = event.target.closest?.('[data-party-trade]');
      if (row && trade) {
        event.preventDefault();
        event.stopPropagation();
        if (!trade.disabled && typeof panel.__startTrade === 'function') panel.__startTrade(row.dataset.id);
        return;
      }
      if (row && typeof panel.__onSelect === 'function') panel.__onSelect(row.dataset.id);
    });
  }
  const current = [...panel.__list.children];
  const rows = new Map(current.map((row) => [row.dataset.id, row]));
  let downedCount = 0;
  const wanted = party.map((player) => {
    const id = String(player.id);
    let row = rows.get(id);
    let view = rowViews.get(row);
    if (!view) {
      row = document.createElement('div');
      row.className = '队伍成员';
      row.dataset.id = id;
      const label = document.createElement('div');
      const bar = document.createElement('div');
      Object.assign(bar.style, {
        height: '4px',
        margin: '2px 0 4px',
        background: '#330000',
        display: 'none',
      });
      const fill = document.createElement('div');
      fill.style.height = '100%';
      bar.appendChild(fill);
      row.append(label, bar);
      view = { label, bar, fill };
      rowViews.set(row, view);
    }
    const selectable = Boolean(onSelect);
    const interactive = selectable || Boolean(startTrade);
    if (view.interactive !== interactive) {
      view.interactive = interactive;
      row.style.pointerEvents = interactive ? 'auto' : 'none';
    }
    if (view.selectable !== selectable) {
      view.selectable = selectable;
      row.style.cursor = selectable ? 'pointer' : '';
      row.title = selectable ? '点击走到这名队友身边' : '';
    }
    let trade = view.trade;
    const name = player.名称 || '冒险者';
    const downed = player.倒地 === true;
    if (downed) downedCount++;
    if (startTrade) {
      if (!trade) {
        view.trade = trade = document.createElement('button');
        trade.type = 'button';
        trade.dataset.partyTrade = '';
        trade.textContent = '交易';
        Object.assign(trade.style, {
          minHeight: '36px',
          padding: '4px 10px',
          margin: '4px 0',
          color: '#fff',
          background: '#285a80',
          border: '1px solid #75bfff',
          borderRadius: '4px',
          pointerEvents: 'auto',
          touchAction: 'manipulation',
          cursor: 'pointer',
        });
        trade.addEventListener('keydown', (event) => event.stopPropagation());
        trade.addEventListener('keyup', (event) => event.stopPropagation());
        row.appendChild(trade);
      }
      if (trade.disabled !== downed) trade.disabled = downed;
      if (view.tradeName !== name) {
        trade.setAttribute('aria-label', `与 ${name} 交易`);
        view.tradeName = name;
      }
    } else if (trade) {
      trade.remove();
      view.trade = view.tradeName = null;
    }
    const distance = self ? Math.abs(player.x - self.x) + Math.abs(player.y - self.y) : null;
    if (view.distance !== distance || view.name !== name || view.downed !== downed) {
      view.label.textContent = `${name}${downed ? '（倒地）' : ''}${distance === null ? '' : ` · ${distance}格`}`;
      if (view.downed !== downed) view.label.style.color = downed ? '#ff6666' : '#ffffff';
      view.distance = distance;
      view.name = name;
      view.downed = downed;
    }
    const share = healthShare(player);
    if (view.share !== share) {
      if ((view.share == null) !== (share === null)) view.bar.style.display = share === null ? 'none' : 'block';
      if (share !== null) {
        view.fill.style.width = `${Math.round(share * 100)}%`;
        view.fill.style.background = share > 0.3 ? '#4caf50' : '#ff4444';
      }
      view.share = share;
    }
    return row;
  });
  if (panel.__count !== party.length || panel.__downed !== downedCount) {
    panel.__count = party.length;
    panel.__downed = downedCount;
    panel.__toggle.textContent = '队友 ' + party.length + (downedCount ? ' · 倒地 ' + downedCount : '');
  }
  // Reorder or drop rows only when the roster itself changed.
  if (current.length !== wanted.length || current.some((row, index) => row !== wanted[index]))
    panel.__list.replaceChildren(...wanted);
}
