import { isPlayerContext } from './context.js';

/** Held input only. Every tick is one acknowledged server WAIT, never a local world turn. */
export function createNetworkRestLoop(actor, ports) {
  if (!isPlayerContext(actor)) throw new TypeError('Network rest requires an explicit player actor');
  let running = false;
  let ownsRest = false;
  let stopped = false;
  let timer = null;
  let sending = false;
  let pendingSequence = null;
  let due = 0;
  let lastHealth = actor.attributes.当前生命值;
  const initialDamage = actor.totalDamageTaken;
  const interval = () => {
    const value = ports.interval();
    return Number.isFinite(value) && value >= 0 ? Math.max(20, Math.min(1000, value)) : 100;
  };
  const canContinue = () =>
    ports.isCurrent() &&
    actor.isResting &&
    actor.attributes.当前生命值 > 0 &&
    actor.attributes.允许移动 <= 0 &&
    actor.statuses.length === 0 &&
    !ports.isRestDisabled() &&
    !(actor.totalDamageTaken > initialDamage) &&
    !(actor.attributes.当前生命值 < lastHealth);
  const stop = () => {
    if (stopped) return false;
    const began = ownsRest;
    stopped = true;
    running = false;
    if (ownsRest) actor.isResting = false;
    ownsRest = false;
    if (timer !== null) ports.cancel(timer);
    timer = null;
    pendingSequence = null;
    ports.onStop?.(began);
    return true;
  };
  const schedule = (delay) => {
    if (stopped || !canContinue()) return stop();
    timer = ports.schedule(() => {
      timer = null;
      tick();
    }, delay);
  };
  const tick = () => {
    if (stopped || !canContinue()) return stop();
    lastHealth = actor.attributes.当前生命值;
    if (pendingSequence !== null && ports.isPending(pendingSequence)) return schedule(20);
    pendingSequence = null;
    const now = ports.now();
    if (now < due) return schedule(Math.max(1, due - now));
    // Identify a synchronous rejection too: outgoing hooks may run inside send().
    pendingSequence = ports.lastSequence() + 1;
    sending = true;
    let accepted;
    try {
      accepted = ports.sendWait() !== false;
    } catch (error) {
      stop();
      throw error;
    } finally {
      sending = false;
    }
    if (stopped || !canContinue()) return stop();
    if (!accepted) pendingSequence = null;
    due = ports.now() + interval();
    schedule(pendingSequence !== null && ports.isPending(pendingSequence) ? 20 : interval());
  };
  return Object.freeze({
    start() {
      if (stopped || running || !ports.isCurrent() || actor.isResting || actor.attributes.允许移动 > 0)
        return false;
      if (actor.statuses.length > 0) {
        ports.notify('你身中药水效果，无法静心休息。', '警告');
        return false;
      }
      if (ports.isRestDisabled()) {
        ports.notify('这个关卡禁用了休息功能。', '警告');
        return false;
      }
      if (!(actor.attributes.当前生命值 > 0)) return false;
      running = true;
      ownsRest = true;
      actor.isResting = true;
      ports.notify('开始休息...', '信息');
      tick();
      return running;
    },
    stop,
    identifySent(sequence) {
      if (sending && Number.isSafeInteger(sequence) && sequence > 0) pendingSequence = sequence;
    },
    reject(sequence) {
      return pendingSequence !== null && sequence === pendingSequence ? stop() : false;
    },
    get sending() {
      return sending;
    },
  });
}
