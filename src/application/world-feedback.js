import { diffMonsters, diffRoster, summarizeMonsters } from '../features/network/world-feedback.js';
import { escapePartyText } from '../features/network/party.js';
import { triggerLocalMonsterHitAnimation } from './monster-hit-animation.js';
import { isNetworkWorldEffectCellVisible } from './world-update-effects.js';

/** At most this many floating numbers per update, so a view full of changes stays readable. */
const MAX_FLOATS = 16;

const pending = new WeakMap();

function float(runtime, text, x, y, colour) {
  runtime.rules.effects.显示浮动文字.call(void 0, text, x, y, colour);
}

/**
 * Protocol v2: show what the server's combat did between two updates (application of
 * features/network/world-feedback.js). The monster list is captured as the worldUpdate arrives,
 * before the v1535 handler replaces it, and compared once the update has been applied.
 */
export function installWorldFeedback(runtime, on) {
  // A whole new floor is not a change to report.
  runtime.events.on('protocol:snapshot', () => pending.delete(runtime));
  runtime.events.on('protocol:reset', () => pending.delete(runtime));
  runtime.events.on('network:incoming', ({ event }) => {
    if (event === 'worldUpdate' && !pending.has(runtime))
      pending.set(runtime, summarizeMonsters(runtime.state.world.所有怪物));
  });
  on('worldUpdate', (data) => {
    const before = pending.get(runtime);
    pending.delete(runtime);
    if (!before) return;
    const after = summarizeMonsters(runtime.state.world.所有怪物);
    showMonsterFeedback(runtime, diffMonsters(before, after, data.怪物移动事件, data.脏单元格));
  });
}

export function showMonsterFeedback(runtime, events) {
  let remaining = MAX_FLOATS;
  for (const event of events) {
    // Death still drives the native game result, but is not a floating-text cue.
    // It must not consume the bounded budget for actual damage/healing numbers.
    if (event.kind !== 'damage' && event.kind !== 'heal') continue;
    if (remaining-- <= 0) break;
    if (!isNetworkWorldEffectCellVisible(runtime, event.x, event.y)) continue;
    if (event.kind === 'damage') {
      float(runtime, `-${event.amount.toFixed(0)}`, event.x, event.y, '#ffffff');
      const target = (runtime.state?.world?.所有怪物 ?? []).find(
        (monster) => monster.x === event.x && monster.y === event.y && monster.当前生命值 > 0,
      );
      if (target && typeof runtime.platform?.setTimeout === 'function')
        triggerLocalMonsterHitAnimation(runtime, target);
    } else if (event.kind === 'heal')
      float(runtime, `+${event.amount.toFixed(0)}`, event.x, event.y, '#00ff00');
  }
}

/** Teammates' health changes from one roster to the next (called before the roster is replaced). */
export function showTeammateFeedback(runtime, previous, next) {
  const log = (text) => runtime.rules.notifications.添加日志.call(void 0, text, '信息');
  for (const event of diffRoster(previous, next).slice(0, MAX_FLOATS)) {
    const name = escapePartyText(event.名称);
    if (event.kind === 'damage') float(runtime, `-${event.amount.toFixed(0)}`, event.x, event.y, '#ff0000');
    else if (event.kind === 'heal')
      float(runtime, `+${event.amount.toFixed(0)}`, event.x, event.y, '#00ff00');
    else if (event.kind === 'down') {
      log(`${name} 倒下了，站到旁边按互动键可以救援`);
      runtime.rules.notifications.显示通知.call(void 0, `${name} 倒下了！`, '警告');
    } else if (event.kind === 'up') log(`${name} 重新站起来了`);
  }
}
