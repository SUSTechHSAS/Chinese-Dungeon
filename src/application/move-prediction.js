import { MovePrediction } from '../features/network/prediction.js';

const predictions = new WeakMap();

function predictionFor(runtime) {
  let prediction = predictions.get(runtime);
  if (!prediction) {
    prediction = new MovePrediction();
    prediction.clear(runtime.session?.protocol?.snapshotSeq ?? -1);
    predictions.set(runtime, prediction);
    // A full snapshot (floor switch, resync) replaces the position; older moves no longer apply.
    runtime.events?.on?.('protocol:snapshot', () =>
      prediction.clear(runtime.session?.protocol?.lastSeq ?? -1),
    );
    runtime.events?.on?.('protocol:reset', () => prediction.clear());
  }
  return prediction;
}

const enabled = (runtime) => runtime.session?.protocol?.enabled === true;

/** The seq of the move just sent, when protocol v2 is on; otherwise null. */
export function sentMoveSeq(runtime, sent) {
  return sent !== false && enabled(runtime) ? runtime.session.protocol.lastSeq : null;
}

export function recordPredictedMove(runtime, seq, dx, dy) {
  if (seq !== null && !predictionFor(runtime).record(seq, dx, dy))
    runtime.session?.requestResync?.({ full: true, reason: 'PREDICTION_LIMIT' });
}

/**
 * The snapshot to apply for a selfUpdate. With protocol v2 and an ackSeq, the position is the
 * server's replayed through unacknowledged moves, and it is left out when it equals where the
 * player already is, so a confirmed path causes no correction. v1 snapshots pass through unchanged.
 */
export function reconcileSnapshotPosition(runtime, actor, snapshot) {
  if (!enabled(runtime) || !snapshot?.位置 || !Number.isInteger(snapshot.ackSeq)) return snapshot;
  const predicted = predictionFor(runtime).reconcile(snapshot.位置, snapshot.ackSeq, {
    versioned: Number.isSafeInteger(snapshot.rev) && snapshot.rev >= 0,
  });
  if (predicted === null || (predicted.x === actor.position.x && predicted.y === actor.position.y)) {
    const { 位置: _confirmed, ...rest } = snapshot;
    return rest;
  }
  return { ...snapshot, 位置: predicted };
}
