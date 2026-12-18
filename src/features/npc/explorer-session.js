/** Open the explorer session only after the shared trade-count gate. */
export function openExplorerSession(actor, npc, ports) {
  if (!actor || typeof actor !== 'object') throw new TypeError('Explorer session actor is required');
  if (!ports || typeof ports !== 'object') throw new TypeError('Explorer session ports are required');

  if (ports.getTradeCount(npc) <= 0) {
    ports.notify(actor, '我已经收够今天想要的东西了，下次再见！', '信息');
    return false;
  }
  return ports.open(actor, npc);
}
