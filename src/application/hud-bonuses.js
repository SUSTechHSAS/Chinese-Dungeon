import { getLocalActor } from './actor-directory.js';
import { playerBonusSummary } from '../features/player/bonus-summary.js';

const views = new WeakMap();
export function updateHudBonuses(runtime) {
  if (runtime.headless || runtime.disposed) return;
  const document = runtime.platform.document,
    hud = document?.querySelector?.('.hud');
  if (!hud) return;
  const rows = playerBonusSummary(getLocalActor(runtime), runtime.data.神龛效果列表);
  const signature = JSON.stringify(rows);
  let view = views.get(runtime);
  if (view?.hud === hud && view.node.parentNode === hud && view.signature === signature) return;
  if (!view || view.hud !== hud || view.node.parentNode !== hud) {
    view?.node.remove();
    const node = document.createElement('div');
    node.className = 'hud-bonuses';
    node.setAttribute('aria-label', '我的职业与永久加成');
    hud.appendChild(node);
    view = { hud, node };
    views.set(runtime, view);
  }
  view.node.replaceChildren(
    ...rows.map((row) => {
      const line = document.createElement('div');
      line.textContent = row.text;
      line.title = row.detail ?? '';
      line.className = `hud-bonus ${row.kind ?? ''}`;
      return line;
    }),
  );
  view.signature = signature;
}
