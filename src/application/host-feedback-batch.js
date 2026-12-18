/** Coalesce owner feedback only. No native state, action routing or RNG belongs to this scheduler. */
export function createHostFeedbackBatch({ protocol, getRecipient, onError = () => {}, maxPending = 512 }) {
  if (
    !protocol ||
    typeof protocol.notifyBatch !== 'function' ||
    typeof protocol.idle !== 'function' ||
    typeof getRecipient !== 'function' ||
    typeof onError !== 'function' ||
    !Number.isSafeInteger(maxPending) ||
    maxPending < 1 ||
    maxPending > 512
  )
    throw new TypeError('Invalid private feedback batch ports');
  const tasks = new Set();
  let closed = false,
    pending = [],
    scheduled = null;
  const report = (error) => {
    try {
      onError(error);
    } catch {
      /* A diagnostic cannot retry or mutate a native operation. */
    }
  };
  const currentItems = (items) =>
    closed
      ? []
      : items.filter((item) => item.recipient != null && getRecipient(item.actorId) === item.recipient);
  const start = (job) => {
    if (job.started) return job.task;
    job.started = true;
    if (scheduled === job) scheduled = null;
    const captured = pending;
    pending = [];
    if (closed) return (job.task = Promise.resolve());
    const items = currentItems(captured).map(({ actorId, event, input }) => ({ actorId, event, input }));
    if (!items.length) return (job.task = Promise.resolve());
    let request;
    try {
      request = protocol.notifyBatch(items);
    } catch (error) {
      report(error);
      return (job.task = Promise.resolve());
    }
    job.task = Promise.resolve(request)
      .then(async (result) => {
        // A full authority FIFO did not admit this batch. One safe retry retains its original tokens.
        if (result?.code === 'QUEUE_FULL' && !closed) {
          await protocol.idle();
          const retry = currentItems(captured).map(({ actorId, event, input }) => ({
            actorId,
            event,
            input,
          }));
          if (retry.length) result = await protocol.notifyBatch(retry);
        }
        if (result?.code === 'QUEUE_FULL' && !closed) report(new Error('HOST_FEEDBACK_QUEUE_FULL'));
        return result;
      })
      .catch(report);
    return job.task;
  };
  const schedule = () => {
    if (closed || scheduled) return;
    const job = { started: false, task: null, promise: null };
    scheduled = job;
    job.promise = Promise.resolve()
      .then(() => start(job))
      .catch(report);
    tasks.add(job.promise);
    const done = () => tasks.delete(job.promise);
    job.promise.then(done, done);
  };
  return Object.freeze({
    enqueue(actorId, event, input) {
      if (closed) return false;
      const recipient = getRecipient(actorId);
      if (closed || recipient == null) return false;
      pending.push({ actorId, event, input: Object.freeze({ ...input }), recipient });
      schedule();
      // Submit a full buffer immediately; the next legitimate message gets a new bounded buffer.
      if (pending.length >= maxPending) start(scheduled);
      return true;
    },
    async idle() {
      for (;;) {
        const flush = scheduled?.promise;
        if (flush) await flush;
        if (tasks.size) await Promise.allSettled([...tasks]);
        await protocol.idle();
        // Delivery/capture may have emitted another batch while we were awaiting the authority.
        if (!scheduled && !pending.length && !tasks.size) return;
      }
    },
    close() {
      if (closed) return;
      closed = true;
      pending = [];
      // Keep scheduled promises tracked until their cancelled microtask actually settles.
    },
  });
}
