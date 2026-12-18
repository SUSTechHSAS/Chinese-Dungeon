import { Blob, Buffer, File } from 'node:buffer';
import { AsyncResource } from 'node:async_hooks';
import { webcrypto } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { parse, parseFragment, serialize, serializeOuter } from 'parse5';

const nativeSetTimeout = globalThis.setTimeout.bind(globalThis);
const nativeClearTimeout = globalThis.clearTimeout.bind(globalThis);
const nativeSetInterval = globalThis.setInterval.bind(globalThis);
const nativeClearInterval = globalThis.clearInterval.bind(globalThis);
const NativeEvent = globalThis.Event;
const NativeEventTarget = globalThis.EventTarget;
const NativeURL = globalThis.URL;
const HTML_NAMESPACE = 'http://www.w3.org/1999/xhtml';
const NODE_RECORD = Symbol('node resource record');
const NO_VALUE = Symbol('unchanged form value');

/** Resource ceilings, not dungeon-generation settings. */
export const NODE_PLATFORM_LIMITS = Object.freeze({
  maxTimers: 1024,
  maxAnimationFrames: 1024,
  maxAfterFrameTasks: 1024,
  maxHtmlBytes: 4 * 1024 * 1024,
  maxDomNodes: 50000,
  maxDomBytes: 16 * 1024 * 1024,
  maxDomDepth: 256,
  maxSelectorLength: 4096,
  maxSelectorParts: 128,
  maxListeners: 10000,
  maxStorageBytes: 2 * 1024 * 1024,
  maxObjectURLs: 128,
  maxObjectURLBytes: 16 * 1024 * 1024,
  maxCanvasStateDepth: 64,
});

function exception(message, name = 'NotSupportedError') {
  return new DOMException(message, name);
}

function byteLength(value) {
  return Buffer.byteLength(String(value), 'utf8');
}

function resolveLimits(overrides) {
  if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides)) {
    throw new TypeError('Node platform limits must be an object');
  }
  const limits = { ...NODE_PLATFORM_LIMITS };
  for (const [name, value] of Object.entries(overrides)) {
    if (!Object.hasOwn(limits, name)) throw new TypeError(`Unknown Node platform limit: ${name}`);
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new TypeError(`${name} must be a non-negative safe integer`);
    }
    limits[name] = value;
  }
  return Object.freeze(limits);
}

function positiveNumber(value, name) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new TypeError(`${name} must be a positive finite number`);
  }
  return value;
}

function isPromiseLike(value) {
  return (
    value != null &&
    (typeof value === 'object' || typeof value === 'function') &&
    typeof value.then === 'function'
  );
}

function normaliseDelay(value, interval = false) {
  const number = Number(value ?? 0);
  return Math.max(interval ? 1 : 0, Math.min(2147483647, Number.isFinite(number) ? number : 0));
}

/** Numeric handles never contain Node's circular Timeout objects or get reused on reset. */
function createScheduler({ limits, dispatchCallback, reportError, unrefTimers, getWindow }) {
  const timers = new Map();
  const frames = new Map();
  const afterTasks = new Map();
  const upcomingFrames = new Set();
  const upcomingAfterTasks = new Set();
  let generation = 0;
  let closed = false;
  let nextId = 1;
  let frameAlarm = null;
  let frameAlarmToken = 0;
  let activeBatch = null;
  let frameDepth = 0;

  const current = (entry) => !closed && !entry.cancelled && entry.generation === generation;
  const assertOpen = () => {
    if (closed) throw exception('The Node platform is disposed', 'InvalidStateError');
  };
  const allocateId = () => {
    assertOpen();
    if (!Number.isSafeInteger(nextId)) throw new RangeError('Node platform handle space exhausted');
    return nextId++;
  };
  const retainHandle = (handle) => {
    if (unrefTimers) handle.unref?.();
    return handle;
  };
  const removeEntry = (entry) => {
    if (entry.pool.delete(entry.id)) entry.scope.emitDestroy();
    upcomingFrames.delete(entry.id);
    upcomingAfterTasks.delete(entry.id);
  };
  const cancelEntry = (entry) => {
    if (!entry) return;
    entry.cancelled = true;
    if (entry.handle != null) {
      (entry.kind === 'interval' ? nativeClearInterval : nativeClearTimeout)(entry.handle);
      entry.handle = null;
    }
    // A queued dispatcher or an already-running Promise still owns its budget until it settles.
    if (!entry.running) removeEntry(entry);
  };

  async function dispatch(entry, values) {
    if (!current(entry)) {
      if (!entry.running) removeEntry(entry);
      return;
    }
    entry.running = true;
    const metadata = Object.freeze({ kind: entry.kind, id: entry.id, generation: entry.generation });
    const errors = new Set();
    let called = false;
    let callbackResult;
    let callbackCompletion;
    const invoke = () => {
      // Dispatchers may queue this closure. Both generation checks are intentional.
      if (called) return callbackResult;
      called = true;
      if (!current(entry)) return;
      const inFrame = entry.kind === 'animationFrame';
      if (inFrame) frameDepth++;
      try {
        callbackResult = Reflect.apply(entry.callback, getWindow(), values);
        if (isPromiseLike(callbackResult)) {
          callbackCompletion = Promise.resolve(callbackResult).then(
            () => undefined,
            (error) => {
              errors.add(error);
            },
          );
        }
        return callbackResult;
      } catch (error) {
        errors.add(error);
        throw error;
      } finally {
        if (inFrame) frameDepth--;
      }
    };
    try {
      // A shared RAF alarm must not give every callback the first registrant's ALS scope.
      // AsyncResource preserves context without this platform inspecting any runtime/host.
      const dispatched = entry.scope.runInAsyncScope(dispatchCallback, undefined, invoke, metadata);
      if (!called && current(entry) && !isPromiseLike(dispatched)) {
        cancelEntry(entry);
        throw new TypeError('dispatchCallback must invoke synchronously or return its queued work Promise');
      }
      await dispatched;
      if (!called && current(entry)) {
        cancelEntry(entry);
        throw new TypeError('dispatchCallback settled without invoking its callback');
      }
    } catch (error) {
      errors.add(error);
      // An invalid/rejected queued dispatch cannot later publish a detached callback.
      if (!called) cancelEntry(entry);
    } finally {
      try {
        if (callbackCompletion) await callbackCompletion;
        for (const error of errors) await reportError(error, metadata);
      } finally {
        entry.running = false;
        entry.work = null;
        if (entry.kind !== 'interval' || !current(entry)) removeEntry(entry);
      }
    }
  }

  function fire(entry, values) {
    if (entry.running || !current(entry)) return;
    entry.work = dispatch(entry, values);
    // dispatch handles user failures. Retain even an unexpected reporting failure through cleanup.
    entry.work.catch((error) =>
      reportError(error, { kind: 'platform', id: entry.id, generation: entry.generation }),
    );
  }

  function newEntry(pool, cap, kind, callback) {
    assertOpen();
    if (typeof callback !== 'function') throw new TypeError(`${kind} callback must be a function`);
    if (pool.size >= cap) throw new RangeError(`Node platform ${kind} budget exhausted`);
    const entry = {
      id: allocateId(),
      kind,
      callback,
      generation,
      pool,
      scope: new AsyncResource('ChineseDungeonPlatformCallback'),
      handle: null,
      running: false,
      cancelled: false,
      work: null,
    };
    pool.set(entry.id, entry);
    return entry;
  }

  function armFrame() {
    if (closed || frameAlarm != null || activeBatch || (!upcomingFrames.size && !upcomingAfterTasks.size))
      return;
    const token = ++frameAlarmToken;
    frameAlarm = retainHandle(
      nativeSetTimeout(() => {
        if (token !== frameAlarmToken) return;
        frameAlarm = null;
        if (closed) return;
        const batch = { generation };
        activeBatch = batch;
        const ids = [...upcomingFrames];
        upcomingFrames.clear();
        const time = performance.now();
        const work = [];
        for (const id of ids) {
          const entry = frames.get(id);
          if (!entry || !current(entry)) continue;
          fire(entry, [time]);
          if (entry.work) work.push(entry.work);
        }
        batch.work = (async () => {
          try {
            await Promise.all(work);
            if (closed || batch.generation !== generation) return;
            const tasks = [...upcomingAfterTasks];
            upcomingAfterTasks.clear();
            // afterFrame is ordered after the complete frame batch, including queued dispatches.
            for (const id of tasks) {
              const entry = afterTasks.get(id);
              if (!entry || !current(entry)) continue;
              fire(entry, []);
              if (entry.work) await entry.work;
            }
          } finally {
            if (activeBatch === batch) {
              activeBatch = null;
              armFrame();
            }
          }
        })();
        batch.work.catch((error) => reportError(error, { kind: 'frameBatch', generation: batch.generation }));
      }, 1000 / 60),
    );
  }

  const scheduler = {
    get generation() {
      return generation;
    },
    get closed() {
      return closed;
    },
    get inAnimationFrame() {
      return frameDepth > 0;
    },
    setTimeout(callback, delay, ...args) {
      const entry = newEntry(timers, limits.maxTimers, 'timeout', callback);
      try {
        entry.handle = retainHandle(
          nativeSetTimeout(() => {
            entry.handle = null;
            fire(entry, args);
          }, normaliseDelay(delay)),
        );
      } catch (error) {
        removeEntry(entry);
        throw error;
      }
      return entry.id;
    },
    setInterval(callback, delay, ...args) {
      const entry = newEntry(timers, limits.maxTimers, 'interval', callback);
      try {
        // Coalesce, rather than enqueue overlapping async interval invocations indefinitely.
        entry.handle = retainHandle(nativeSetInterval(() => fire(entry, args), normaliseDelay(delay, true)));
      } catch (error) {
        removeEntry(entry);
        throw error;
      }
      return entry.id;
    },
    clearTimeout(id) {
      cancelEntry(timers.get(Number(id)));
    },
    clearInterval(id) {
      cancelEntry(timers.get(Number(id)));
    },
    requestAnimationFrame(callback) {
      const entry = newEntry(frames, limits.maxAnimationFrames, 'animationFrame', callback);
      upcomingFrames.add(entry.id);
      armFrame();
      return entry.id;
    },
    cancelAnimationFrame(id) {
      cancelEntry(frames.get(Number(id)));
      if (!upcomingFrames.size && !upcomingAfterTasks.size && frameAlarm != null) {
        nativeClearTimeout(frameAlarm);
        frameAlarm = null;
        frameAlarmToken++;
      }
    },
    afterFrame(callback) {
      const entry = newEntry(afterTasks, limits.maxAfterFrameTasks, 'afterFrame', callback);
      upcomingAfterTasks.add(entry.id);
      armFrame();
      return entry.id;
    },
    cancelAfterFrame(id) {
      cancelEntry(afterTasks.get(Number(id)));
    },
    advanceGeneration() {
      assertOpen();
      if (!Number.isSafeInteger(generation + 1))
        throw new RangeError('Node platform generation space exhausted');
      generation++;
      for (const pool of [timers, frames, afterTasks]) for (const entry of pool.values()) cancelEntry(entry);
      if (frameAlarm != null) nativeClearTimeout(frameAlarm);
      frameAlarm = null;
      frameAlarmToken++;
      // A retired unresolved batch must not prevent a new generation from scheduling work.
      activeBatch = null;
      upcomingFrames.clear();
      upcomingAfterTasks.clear();
      return generation;
    },
    dispose() {
      if (closed) return;
      scheduler.advanceGeneration();
      closed = true;
    },
    stats() {
      let timeouts = 0,
        intervals = 0,
        pendingCallbacks = 0;
      for (const entry of timers.values()) {
        if (entry.kind === 'interval') intervals++;
        else timeouts++;
        if (entry.running) pendingCallbacks++;
      }
      for (const pool of [frames, afterTasks])
        for (const entry of pool.values()) if (entry.running) pendingCallbacks++;
      return {
        generation,
        closed,
        timers: timers.size,
        timeouts,
        intervals,
        animationFrames: frames.size,
        afterFrameTasks: afterTasks.size,
        pendingCallbacks,
        frameAlarm: frameAlarm != null,
      };
    },
  };
  return scheduler;
}

/** Weak accounting includes detached nodes still held by game code, without retaining them. */
class DomResources {
  constructor(limits, reportError, viewport) {
    this.limits = limits;
    this.reportError = reportError;
    this.viewport = viewport;
    this.document = null;
    this.closed = false;
    this.nodes = new Set();
    this.targets = new Set();
    this.bytes = 0;
    this.listenerCount = 0;
    this.pendingEvents = new Set();
    this.finalizer = new FinalizationRegistry((record) => this.forget(record));
    this.targetFinalizer = new FinalizationRegistry((record) => this.forgetTarget(record));
  }
  assertOpen() {
    if (this.closed) throw exception('The inert document is disposed', 'InvalidStateError');
  }
  forget(record) {
    if (this.nodes.delete(record)) this.bytes -= record.bytes;
  }
  forgetTarget(record) {
    if (this.targets.delete(record)) this.listenerCount -= record.count;
  }
  trackTarget(target) {
    this.assertOpen();
    const cap = Math.min(Number.MAX_SAFE_INTEGER, this.limits.maxDomNodes + this.limits.maxListeners + 2);
    if (this.targets.size >= cap)
      for (const record of this.targets) if (!record.ref.deref()) this.forgetTarget(record);
    if (this.targets.size >= cap) throw new RangeError('Node platform event-target budget exhausted');
    const record = { ref: new WeakRef(target), count: 0 };
    this.targets.add(record);
    this.targetFinalizer.register(target, record);
    return record;
  }
  prune() {
    for (const record of this.nodes) if (!record.ref.deref()) this.forget(record);
  }
  track(node, bytes = 0) {
    this.assertOpen();
    if (this.nodes.size >= this.limits.maxDomNodes || this.bytes + bytes > this.limits.maxDomBytes)
      this.prune();
    if (this.nodes.size >= this.limits.maxDomNodes || this.bytes + bytes > this.limits.maxDomBytes) {
      throw new RangeError('Node platform DOM budget exhausted');
    }
    const record = { ref: new WeakRef(node), bytes };
    this.nodes.add(record);
    this.bytes += bytes;
    this.finalizer.register(node, record);
    return record;
  }
  resize(record, bytes) {
    this.assertOpen();
    if (this.bytes - record.bytes + bytes > this.limits.maxDomBytes) this.prune();
    if (this.bytes - record.bytes + bytes > this.limits.maxDomBytes)
      throw new RangeError('Node platform DOM byte budget exhausted');
    this.bytes += bytes - record.bytes;
    record.bytes = bytes;
  }
  clearEvents() {
    for (const record of this.targets) record.ref.deref()?.clearEventListeners();
  }
  observeEventPromise(value, type) {
    let work;
    work = Promise.resolve(value)
      .catch((error) => this.reportError(error, { kind: 'event', type }))
      .finally(() => this.pendingEvents.delete(work));
    this.pendingEvents.add(work);
  }
  validateMarkup(html) {
    this.assertOpen();
    if (typeof html !== 'string') throw new TypeError('The inert document requires an HTML string');
    if (byteLength(html) > this.limits.maxHtmlBytes)
      throw new RangeError('Node platform HTML byte budget exhausted');
  }
  validateTree(root, extraNodes = 0) {
    let count = extraNodes,
      bytes = 0;
    const stack = (root.childNodes ?? []).map((node) => [node, 1]);
    while (stack.length) {
      const [node, depth] = stack.pop();
      if (depth > this.limits.maxDomDepth) throw new RangeError('Node platform DOM depth budget exhausted');
      count++;
      if (node.value != null) bytes += byteLength(node.value);
      if (node.data != null) bytes += byteLength(node.data);
      for (const attr of node.attrs ?? []) bytes += byteLength(attr.name) + byteLength(attr.value);
      for (const child of node.childNodes ?? []) stack.push([child, depth + 1]);
      if (node.content) stack.push([node.content, depth + 1]);
      if (count > this.limits.maxDomNodes || bytes > this.limits.maxDomBytes)
        throw new RangeError('Node platform parsed DOM budget exhausted');
    }
    this.prune();
    if (this.nodes.size + count > this.limits.maxDomNodes || this.bytes + bytes > this.limits.maxDomBytes) {
      throw new RangeError('Node platform DOM budget exhausted');
    }
  }
  dispose() {
    if (this.closed) return;
    this.clearEvents();
    this.closed = true;
  }
}

/** Explicit EventTarget support; no physical input, bubbling, or inline-handler evaluation. */
class InertEventTarget extends NativeEventTarget {
  constructor(resources) {
    super();
    this._resources = resources;
    this._listeners = new Map();
    this._handlers = new Map();
    this._listenerRecord = resources.trackTarget(this);
  }
  addEventListener(type, listener, options) {
    if (listener == null) return;
    this._resources.assertOpen();
    if (
      typeof listener !== 'function' &&
      (typeof listener !== 'object' || typeof listener.handleEvent !== 'function')
    ) {
      throw new TypeError('Event listener must be a function or handleEvent object');
    }
    type = String(type);
    const capture = typeof options === 'boolean' ? options : Boolean(options?.capture);
    const signal = typeof options === 'object' ? options?.signal : undefined;
    if (signal != null && !(signal instanceof globalThis.AbortSignal))
      throw new TypeError('Listener signal must be an AbortSignal');
    if (signal?.aborted) return;
    let listeners = this._listeners.get(type);
    if (!listeners) this._listeners.set(type, (listeners = []));
    if (listeners.some((entry) => entry.listener === listener && entry.capture === capture)) return;
    if (this._resources.listenerCount >= this._resources.limits.maxListeners)
      throw new RangeError('Node platform listener budget exhausted');
    const entry = {
      listener,
      capture,
      signal,
      once: typeof options === 'object' && Boolean(options?.once),
      abort: null,
      wrapped: null,
    };
    entry.wrapped = (event) => {
      if (entry.once) this.removeEventListener(type, listener, capture);
      try {
        if (this._resources.pendingEvents.size >= this._resources.limits.maxListeners)
          throw new RangeError('Node platform pending event budget exhausted');
        const value =
          typeof listener === 'function'
            ? Reflect.apply(listener, this, [event])
            : listener.handleEvent(event);
        if (isPromiseLike(value)) this._resources.observeEventPromise(value, type);
        if (value === false && this._handlers.get(type) === listener) event.preventDefault();
      } catch (error) {
        this._resources.observeEventPromise(
          this._resources.reportError(error, { kind: 'event', type }),
          type,
        );
      }
    };
    super.addEventListener(type, entry.wrapped, { capture });
    listeners.push(entry);
    this._resources.listenerCount++;
    this._listenerRecord.count++;
    if (signal) {
      entry.abort = () => this.removeEventListener(type, listener, capture);
      signal.addEventListener('abort', entry.abort, { once: true });
    }
  }
  removeEventListener(type, listener, options) {
    type = String(type);
    const capture = typeof options === 'boolean' ? options : Boolean(options?.capture);
    const listeners = this._listeners.get(type);
    const index =
      listeners?.findIndex((entry) => entry.listener === listener && entry.capture === capture) ?? -1;
    if (index < 0) return;
    const [entry] = listeners.splice(index, 1);
    super.removeEventListener(type, entry.wrapped, capture);
    entry.signal?.removeEventListener('abort', entry.abort);
    this._resources.listenerCount--;
    this._listenerRecord.count--;
    if (!listeners.length) this._listeners.delete(type);
  }
  clearEventListeners() {
    for (const [type, listeners] of this._listeners)
      for (const entry of [...listeners]) this.removeEventListener(type, entry.listener, entry.capture);
    this._handlers.clear();
  }
  _setHandler(type, listener) {
    const previous = this._handlers.get(type);
    if (previous) this.removeEventListener(type, previous);
    this._handlers.delete(type);
    if (typeof listener === 'function') {
      this.addEventListener(type, listener);
      this._handlers.set(type, listener);
    }
  }
}

for (const type of [
  'click',
  'change',
  'input',
  'keydown',
  'keyup',
  'mousedown',
  'mouseup',
  'mousemove',
  'mouseenter',
  'mouseleave',
  'pointerdown',
  'pointerup',
  'touchstart',
  'touchmove',
  'touchend',
  'wheel',
  'scroll',
  'focus',
  'blur',
  'load',
  'error',
  'loadstart',
  'loadend',
  'abort',
  'progress',
  'resize',
  'contextmenu',
  'animationend',
  'transitionend',
]) {
  Object.defineProperty(InertEventTarget.prototype, `on${type}`, {
    configurable: true,
    get() {
      return this._handlers.get(type) ?? null;
    },
    set(listener) {
      this._setHandler(type, listener);
    },
  });
}

class InertNodeList extends Array {
  static get [Symbol.species]() {
    return Array;
  }
  item(index) {
    return this[Number(index)] ?? null;
  }
  namedItem(name) {
    return (
      this.find((node) => node.id === String(name) || node.getAttribute?.('name') === String(name)) ?? null
    );
  }
}

function descendantElements(root) {
  const found = [];
  const stack = [...root.childNodes].reverse();
  while (stack.length) {
    const node = stack.pop();
    if (node.nodeType === 1) found.push(node);
    for (let index = node.childNodes.length - 1; index >= 0; index--) stack.push(node.childNodes[index]);
  }
  return found;
}

function syntaxError(selector) {
  return exception(`Unsupported or invalid inert-DOM selector: ${selector}`, 'SyntaxError');
}

function splitSelectorGroups(source) {
  const groups = [];
  let start = 0,
    bracket = 0,
    parentheses = 0,
    quote = '';
  for (let index = 0; index < source.length; index++) {
    const char = source[index];
    if (char === '\\') {
      index++;
      continue;
    }
    if (quote) {
      if (char === quote) quote = '';
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (char === '[') bracket++;
    else if (char === ']') bracket--;
    else if (!bracket && char === '(') parentheses++;
    else if (!bracket && char === ')') parentheses--;
    else if (!bracket && !parentheses && char === ',') {
      groups.push(source.slice(start, index).trim());
      start = index + 1;
    }
    if (bracket < 0 || parentheses < 0) throw syntaxError(source);
  }
  if (quote || bracket || parentheses) throw syntaxError(source);
  groups.push(source.slice(start).trim());
  if (groups.some((group) => !group)) throw syntaxError(source);
  return groups;
}

function parseSelector(selector, limits) {
  selector = String(selector);
  if (!selector.length || selector.length > limits.maxSelectorLength) throw syntaxError(selector);
  let parts = 0;
  const count = () => {
    if (++parts > limits.maxSelectorParts) throw syntaxError(selector);
  };
  const identifier = (source, start) => {
    let value = '',
      index = start;
    while (index < source.length) {
      const char = source[index];
      if (char === '\\' && index + 1 < source.length) {
        value += source[index + 1];
        index += 2;
      } else if (/[\w\u0080-\uffff-]/u.test(char)) {
        value += char;
        index++;
      } else break;
    }
    if (!value) throw syntaxError(selector);
    return [value, index];
  };
  const closeOf = (source, start, open, close) => {
    let depth = 1,
      quote = '';
    for (let index = start + 1; index < source.length; index++) {
      const char = source[index];
      if (char === '\\') {
        index++;
        continue;
      }
      if (quote) {
        if (char === quote) quote = '';
        continue;
      }
      if (char === '"' || char === "'") {
        quote = char;
        continue;
      }
      if (char === open) depth++;
      if (char === close && --depth === 0) return index;
    }
    throw syntaxError(selector);
  };
  const compound = (source) => {
    count();
    const filters = [];
    let index = 0;
    if (source[index] === '*') index++;
    else if (source[index] && !['#', '.', '[', ':'].includes(source[index])) {
      const [tag, end] = identifier(source, index);
      filters.push({ kind: 'tag', value: tag.toLowerCase() });
      index = end;
    }
    while (index < source.length) {
      count();
      const char = source[index++];
      if (char === '#' || char === '.') {
        const [value, end] = identifier(source, index);
        filters.push({ kind: char === '#' ? 'id' : 'class', value });
        index = end;
      } else if (char === '[') {
        const end = closeOf(source, index - 1, '[', ']');
        const match =
          /^\s*([^\s~|^$*!=]+)\s*(?:(~=|\|=|\^=|\$=|\*=|=)\s*(?:"([^"]*)"|'([^']*)'|([^\s]+?))\s*([iIsS])?)?\s*$/u.exec(
            source.slice(index, end),
          );
        if (!match) throw syntaxError(selector);
        filters.push({
          kind: 'attribute',
          name: match[1].toLowerCase(),
          operator: match[2],
          value: match[3] ?? match[4] ?? match[5],
          insensitive: match[6]?.toLowerCase() === 'i',
        });
        index = end + 1;
      } else if (char === ':') {
        const [name, end] = identifier(source, index);
        index = end;
        let argument;
        if (source[index] === '(') {
          const close = closeOf(source, index, '(', ')');
          argument = source.slice(index + 1, close).trim();
          index = close + 1;
        }
        if (['not', 'is', 'where'].includes(name)) {
          if (!argument) throw syntaxError(selector);
          filters.push({ kind: name, choices: splitSelectorGroups(argument).map(compound) });
        } else if (name === 'nth-child') {
          const expression = argument?.replace(/\s/g, '').toLowerCase();
          let a = 0,
            b = 0;
          if (expression === 'odd') {
            a = 2;
            b = 1;
          } else if (expression === 'even') a = 2;
          else if (/^[+-]?\d+$/.test(expression ?? '')) b = Number(expression);
          else {
            const match = /^([+-]?\d*)n([+-]\d+)?$/.exec(expression ?? '');
            if (!match) throw syntaxError(selector);
            a = match[1] === '' || match[1] === '+' ? 1 : match[1] === '-' ? -1 : Number(match[1]);
            b = Number(match[2] ?? 0);
          }
          if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b)) throw syntaxError(selector);
          filters.push({ kind: name, a, b });
        } else {
          if (
            argument !== undefined ||
            ![
              'scope',
              'checked',
              'disabled',
              'enabled',
              'hover',
              'focus',
              'first-child',
              'last-child',
              'only-child',
              'empty',
            ].includes(name)
          )
            throw syntaxError(selector);
          filters.push({ kind: name });
        }
      } else throw syntaxError(selector);
    }
    return filters;
  };
  return splitSelectorGroups(selector).map((source) => {
    const group = [];
    let index = 0,
      combinator = null;
    while (index < source.length) {
      while (/\s/u.test(source[index] ?? '') && index < source.length) index++;
      const start = index;
      let bracket = 0,
        parentheses = 0,
        quote = '';
      while (index < source.length) {
        const char = source[index];
        if (char === '\\') {
          index += 2;
          continue;
        }
        if (quote) {
          if (char === quote) quote = '';
          index++;
          continue;
        }
        if (char === '"' || char === "'") quote = char;
        else if (char === '[') bracket++;
        else if (char === ']') bracket--;
        else if (!bracket && char === '(') parentheses++;
        else if (!bracket && char === ')') parentheses--;
        else if (!bracket && !parentheses && /[\s>+~]/u.test(char)) break;
        index++;
      }
      if (index === start) throw syntaxError(selector);
      group.push({ filters: compound(source.slice(start, index)), combinator });
      let spaces = false;
      while (index < source.length && /\s/u.test(source[index])) {
        spaces = true;
        index++;
      }
      if (index < source.length && ['>', '+', '~'].includes(source[index])) {
        combinator = source[index++];
        while (index < source.length && /\s/u.test(source[index])) index++;
        if (index === source.length) throw syntaxError(selector);
      } else combinator = spaces ? ' ' : null;
    }
    return group;
  });
}

function matchesFilters(element, filters, scope) {
  return filters.every((filter) => {
    switch (filter.kind) {
      case 'tag':
        return element.localName === filter.value;
      case 'id':
        return element.id === filter.value;
      case 'class':
        return element.classList.contains(filter.value);
      case 'scope':
        return element === scope;
      case 'checked':
        return element.localName === 'option' ? element.selected : Boolean(element.checked);
      case 'disabled':
        return Boolean(element.disabled);
      case 'enabled':
        return (
          ['button', 'input', 'select', 'textarea', 'option', 'optgroup', 'fieldset'].includes(
            element.localName,
          ) && !element.disabled
        );
      case 'hover':
        return false;
      case 'focus':
        return element.ownerDocument?.activeElement === element;
      case 'empty':
        return !element.childNodes.some(
          (node) => node.nodeType === 1 || (node.nodeType === 3 && node.data.length),
        );
      case 'first-child':
        return element.parentElement?.firstElementChild === element;
      case 'last-child':
        return element.parentElement?.lastElementChild === element;
      case 'only-child':
        return element.parentElement?.children.length === 1;
      case 'nth-child': {
        const index = element.parentElement?.children.indexOf(element) ?? -1;
        if (index < 0) return false;
        const difference = index + 1 - filter.b;
        return filter.a === 0
          ? difference === 0
          : difference / filter.a >= 0 && Number.isInteger(difference / filter.a);
      }
      case 'not':
        return !filter.choices.some((choice) => matchesFilters(element, choice, scope));
      case 'is':
      case 'where':
        return filter.choices.some((choice) => matchesFilters(element, choice, scope));
      case 'attribute': {
        let value = element.getAttribute(filter.name),
          expected = filter.value;
        if (value == null) return false;
        if (!filter.operator) return true;
        if (filter.insensitive) {
          value = value.toLowerCase();
          expected = expected.toLowerCase();
        }
        switch (filter.operator) {
          case '=':
            return value === expected;
          case '~=':
            return value.split(/\s+/u).includes(expected);
          case '|=':
            return value === expected || value.startsWith(`${expected}-`);
          case '^=':
            return Boolean(expected) && value.startsWith(expected);
          case '$=':
            return Boolean(expected) && value.endsWith(expected);
          case '*=':
            return Boolean(expected) && value.includes(expected);
          default:
            return false;
        }
      }
      default:
        return false;
    }
  });
}

function matchesSelector(element, groups, scope) {
  const matchAt = (node, group, index) => {
    if (!node || !matchesFilters(node, group[index].filters, scope)) return false;
    if (index === 0) return true;
    switch (group[index].combinator) {
      case '>':
        return matchAt(node.parentElement, group, index - 1);
      case '+':
        return matchAt(node.previousElementSibling, group, index - 1);
      case '~':
        for (let sibling = node.previousElementSibling; sibling; sibling = sibling.previousElementSibling)
          if (matchAt(sibling, group, index - 1)) return true;
        return false;
      case ' ':
        for (let parent = node.parentElement; parent; parent = parent.parentElement)
          if (matchAt(parent, group, index - 1)) return true;
        return false;
      default:
        return false;
    }
  };
  return groups.some((group) => matchAt(element, group, group.length - 1));
}

class InertNode extends InertEventTarget {
  constructor(resources, nodeType, nodeName, bytes = 0) {
    super(resources);
    this.nodeType = nodeType;
    this.nodeName = nodeName;
    this.parentNode = null;
    this.childNodes = new InertNodeList();
    this[NODE_RECORD] = resources.track(this, bytes);
  }
  get ownerDocument() {
    return this.nodeType === 9 ? null : this._resources.document;
  }
  get parentElement() {
    return this.parentNode?.nodeType === 1 ? this.parentNode : null;
  }
  get children() {
    return InertNodeList.from(this.childNodes.filter((node) => node.nodeType === 1));
  }
  get firstChild() {
    return this.childNodes[0] ?? null;
  }
  get lastChild() {
    return this.childNodes.at(-1) ?? null;
  }
  get firstElementChild() {
    return this.children[0] ?? null;
  }
  get lastElementChild() {
    return this.children.at(-1) ?? null;
  }
  get childElementCount() {
    return this.children.length;
  }
  get nextSibling() {
    const siblings = this.parentNode?.childNodes;
    return siblings?.[siblings.indexOf(this) + 1] ?? null;
  }
  get previousSibling() {
    const siblings = this.parentNode?.childNodes;
    return siblings?.[siblings.indexOf(this) - 1] ?? null;
  }
  get nextElementSibling() {
    let node = this.nextSibling;
    while (node && node.nodeType !== 1) node = node.nextSibling;
    return node;
  }
  get previousElementSibling() {
    let node = this.previousSibling;
    while (node && node.nodeType !== 1) node = node.previousSibling;
    return node;
  }
  get isConnected() {
    let node = this;
    while (node.parentNode) node = node.parentNode;
    return node.nodeType === 9;
  }
  get textContent() {
    if (this.nodeType === 9 || this.nodeType === 10) return null;
    if (this.nodeType === 3 || this.nodeType === 8) return this.data;
    const text = [],
      stack = [...this.childNodes].reverse();
    while (stack.length) {
      const node = stack.pop();
      if (node.nodeType === 3) text.push(node.data);
      else
        for (let index = node.childNodes.length - 1; index >= 0; index--) stack.push(node.childNodes[index]);
    }
    return text.join('');
  }
  set textContent(value) {
    if (this.nodeType === 9 || this.nodeType === 10) return;
    if (this.nodeType === 3 || this.nodeType === 8) {
      this.data = String(value ?? '');
      return;
    }
    const text = String(value ?? '');
    this.replaceChildren(...(text ? [this.ownerDocument.createTextNode(text)] : []));
  }
  get nodeValue() {
    return this.nodeType === 3 || this.nodeType === 8 ? this.data : null;
  }
  set nodeValue(value) {
    if (this.nodeType === 3 || this.nodeType === 8) this.data = String(value ?? '');
  }
  hasChildNodes() {
    return this.childNodes.length > 0;
  }
  contains(node) {
    for (let current = node; current; current = current.parentNode) if (current === this) return true;
    return false;
  }
  _validateInsertion(node) {
    this._resources.assertOpen();
    if (!(node instanceof InertNode) || node._resources !== this._resources)
      throw exception('Only nodes from this inert document can be inserted', 'WrongDocumentError');
    if (node.nodeType === 9 || node.contains(this))
      throw exception('Invalid inert-DOM tree insertion', 'HierarchyRequestError');
    let depth = 0;
    for (
      let current = this;
      current.parentNode || current._templateHost;
      current = current.parentNode ?? current._templateHost
    )
      depth++;
    const stack = [[node, depth + 1]];
    while (stack.length) {
      const [current, level] = stack.pop();
      if (current === this) throw exception('Invalid inert-DOM template insertion', 'HierarchyRequestError');
      if (level > this._resources.limits.maxDomDepth)
        throw new RangeError('Node platform DOM depth budget exhausted');
      for (const child of current.childNodes) stack.push([child, level + 1]);
      if (current.content) stack.push([current.content, level + 1]);
    }
  }
  appendChild(node) {
    return this.insertBefore(node, null);
  }
  insertBefore(node, reference) {
    if (reference != null && reference.parentNode !== this)
      throw exception('Reference node is not a child', 'NotFoundError');
    this._validateInsertion(node);
    if (node === reference) return node;
    if (node.nodeType === 11) {
      for (const child of [...node.childNodes]) this.insertBefore(child, reference);
      return node;
    }
    if (node.parentNode) node.parentNode.removeChild(node);
    const index = reference == null ? this.childNodes.length : this.childNodes.indexOf(reference);
    this.childNodes.splice(index, 0, node);
    node.parentNode = this;
    return node;
  }
  removeChild(node) {
    this._resources.assertOpen();
    const index = this.childNodes.indexOf(node);
    if (index < 0) throw exception('Node is not a child', 'NotFoundError');
    this.childNodes.splice(index, 1);
    node.parentNode = null;
    const doc = this._resources.document;
    if (doc && node.contains(doc._activeElement)) doc._activeElement = null;
    return node;
  }
  replaceChild(node, previous) {
    if (previous.parentNode !== this) throw exception('Node is not a child', 'NotFoundError');
    if (node === previous) return previous;
    this.insertBefore(node, previous);
    this.removeChild(previous);
    return previous;
  }
  _nodes(values) {
    return values.map((value) =>
      value instanceof InertNode ? value : this._resources.document.createTextNode(String(value)),
    );
  }
  append(...values) {
    for (const node of this._nodes(values)) this.appendChild(node);
  }
  prepend(...values) {
    const first = this.firstChild;
    for (const node of this._nodes(values)) this.insertBefore(node, first);
  }
  replaceChildren(...values) {
    const nodes = this._nodes(values);
    for (const node of nodes) this._validateInsertion(node);
    for (const child of [...this.childNodes]) this.removeChild(child);
    for (const node of nodes) this.appendChild(node);
  }
  remove() {
    this.parentNode?.removeChild(this);
  }
  before(...values) {
    if (this.parentNode) for (const node of this._nodes(values)) this.parentNode.insertBefore(node, this);
  }
  after(...values) {
    if (this.parentNode) {
      const next = this.nextSibling;
      for (const node of this._nodes(values)) this.parentNode.insertBefore(node, next);
    }
  }
  replaceWith(...values) {
    const parent = this.parentNode;
    if (!parent) return;
    const nodes = this._nodes(values);
    for (const node of nodes) parent._validateInsertion(node);
    let reference = this.nextSibling;
    while (reference && nodes.includes(reference)) reference = reference.nextSibling;
    parent.removeChild(this);
    for (const node of nodes) parent.insertBefore(node, reference);
  }
  cloneNode(deep = false) {
    return fromParseTree(toParseTree(this, deep), this._resources);
  }
  querySelectorAll(selector) {
    const groups = parseSelector(selector, this._resources.limits);
    const scope = this.nodeType === 9 ? this.documentElement : this;
    return InertNodeList.from(
      descendantElements(this).filter((node) => matchesSelector(node, groups, scope)),
    );
  }
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] ?? null;
  }
  getElementsByTagName(name) {
    name = String(name).toLowerCase();
    return InertNodeList.from(
      descendantElements(this).filter((node) => name === '*' || node.localName === name),
    );
  }
  getElementsByClassName(names) {
    const tokens = String(names).trim().split(/\s+/u);
    return InertNodeList.from(
      descendantElements(this).filter((node) =>
        tokens.every((token) => token && node.classList.contains(token)),
      ),
    );
  }
}

class InertCharacterData extends InertNode {
  constructor(resources, type, name, data) {
    data = String(data);
    super(resources, type, name, byteLength(data));
    this._data = data;
  }
  get data() {
    return this._data;
  }
  set data(value) {
    value = String(value);
    this._resources.resize(this[NODE_RECORD], byteLength(value));
    this._data = value;
  }
  get length() {
    return this.data.length;
  }
  appendData(value) {
    this.data += String(value);
  }
}

const STYLE_NAMES = [
  'display',
  'position',
  'width',
  'height',
  'minWidth',
  'minHeight',
  'maxWidth',
  'maxHeight',
  'left',
  'right',
  'top',
  'bottom',
  'margin',
  'marginTop',
  'marginBottom',
  'marginLeft',
  'marginRight',
  'padding',
  'paddingTop',
  'paddingBottom',
  'paddingLeft',
  'paddingRight',
  'background',
  'backgroundColor',
  'backgroundImage',
  'backgroundSize',
  'color',
  'opacity',
  'transform',
  'transformOrigin',
  'transition',
  'animation',
  'animationDelay',
  'animationDuration',
  'font',
  'fontFamily',
  'fontSize',
  'fontWeight',
  'lineHeight',
  'textAlign',
  'textShadow',
  'whiteSpace',
  'wordBreak',
  'border',
  'borderColor',
  'borderRadius',
  'borderWidth',
  'borderStyle',
  'boxShadow',
  'boxSizing',
  'outline',
  'overflow',
  'overflowX',
  'overflowY',
  'zIndex',
  'visibility',
  'pointerEvents',
  'cursor',
  'userSelect',
  'verticalAlign',
  'imageRendering',
  'filter',
  'flex',
  'flexDirection',
  'flexWrap',
  'flexShrink',
  'flexGrow',
  'alignItems',
  'alignSelf',
  'justifyContent',
  'gap',
  'gridTemplateColumns',
  'gridTemplateRows',
  'content',
  'touchAction',
];
const cssName = (name) => String(name).replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`);
const jsStyleName = (name) => String(name).replace(/-([a-z])/g, (_match, char) => char.toUpperCase());

class InertStyle {
  constructor(owner) {
    this._owner = owner;
    this._values = new Map();
    this._priorities = new Map();
  }
  get cssText() {
    return [...this._values]
      .map(([name, value]) => `${name}: ${value}${this._priorities.get(name) ? ' !important' : ''};`)
      .join(' ');
  }
  set cssText(text) {
    const values = new Map(),
      priorities = new Map();
    for (const declaration of String(text).split(';')) {
      const colon = declaration.indexOf(':');
      if (colon < 0) continue;
      const name = declaration.slice(0, colon).trim().toLowerCase();
      let value = declaration.slice(colon + 1).trim();
      if (!name || !value) continue;
      if (/\s*!important\s*$/i.test(value)) {
        value = value.replace(/\s*!important\s*$/i, '');
        priorities.set(name, 'important');
      }
      values.set(name, value);
    }
    const previousValues = this._values,
      previousPriorities = this._priorities;
    this._values = values;
    this._priorities = priorities;
    try {
      this._owner._storeAttribute('style', this.cssText);
    } catch (error) {
      this._values = previousValues;
      this._priorities = previousPriorities;
      throw error;
    }
  }
  get length() {
    return this._values.size;
  }
  item(index) {
    return [...this._values.keys()][Number(index)] ?? '';
  }
  getPropertyValue(name) {
    return this._values.get(cssName(name)) ?? '';
  }
  getPropertyPriority(name) {
    return this._priorities.get(cssName(name)) ?? '';
  }
  setProperty(name, value, priority = '') {
    name = cssName(name);
    if (!name || /[;:]/u.test(name)) throw new TypeError('Invalid inert-DOM style property');
    const values = new Map(this._values),
      priorities = new Map(this._priorities);
    if (value == null || value === '') {
      values.delete(name);
      priorities.delete(name);
    } else {
      values.set(name, String(value));
      if (String(priority).toLowerCase() === 'important') priorities.set(name, 'important');
      else priorities.delete(name);
    }
    const previousValues = this._values,
      previousPriorities = this._priorities;
    this._values = values;
    this._priorities = priorities;
    try {
      this._owner._storeAttribute('style', this.cssText);
    } catch (error) {
      this._values = previousValues;
      this._priorities = previousPriorities;
      throw error;
    }
  }
  removeProperty(name) {
    const previous = this.getPropertyValue(name);
    this.setProperty(name, '');
    return previous;
  }
  [Symbol.iterator]() {
    return this._values.keys();
  }
}
for (const name of STYLE_NAMES)
  Object.defineProperty(InertStyle.prototype, name, {
    get() {
      return this.getPropertyValue(name);
    },
    set(value) {
      this.setProperty(name, value);
    },
  });

class InertClassList {
  constructor(owner) {
    this.owner = owner;
  }
  _tokens() {
    return [...new Set(this.owner.className.trim().split(/\s+/u).filter(Boolean))];
  }
  _validate(tokens) {
    for (const token of tokens)
      if (!token || /\s/u.test(token)) throw exception('Invalid class token', 'InvalidCharacterError');
  }
  get length() {
    return this._tokens().length;
  }
  get value() {
    return this.owner.className;
  }
  set value(value) {
    this.owner.className = String(value);
  }
  contains(token) {
    return this._tokens().includes(String(token));
  }
  item(index) {
    return this._tokens()[Number(index)] ?? null;
  }
  add(...tokens) {
    tokens = tokens.map(String);
    this._validate(tokens);
    this.owner.className = [...new Set([...this._tokens(), ...tokens])].join(' ');
  }
  remove(...tokens) {
    tokens = tokens.map(String);
    this._validate(tokens);
    this.owner.className = this._tokens()
      .filter((token) => !tokens.includes(token))
      .join(' ');
  }
  toggle(token, force) {
    token = String(token);
    this._validate([token]);
    const enabled = force === undefined ? !this.contains(token) : Boolean(force);
    if (enabled) this.add(token);
    else this.remove(token);
    return enabled;
  }
  replace(previous, next) {
    previous = String(previous);
    next = String(next);
    this._validate([previous, next]);
    if (!this.contains(previous)) return false;
    this.owner.className = [
      ...new Set(this._tokens().map((token) => (token === previous ? next : token))),
    ].join(' ');
    return true;
  }
  forEach(callback, thisArg) {
    this._tokens().forEach((token, index) => callback.call(thisArg, token, index, this));
  }
  [Symbol.iterator]() {
    return this._tokens()[Symbol.iterator]();
  }
}

/** This narrowly-scoped proxy reflects data-* attributes, never manufactures missing APIs. */
function createDataset(element) {
  const attribute = (key) => `data-${String(key).replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`)}`;
  const keys = () =>
    [...element._attributes.keys()]
      .filter((name) => name.startsWith('data-'))
      .map((name) => name.slice(5).replace(/-([a-z])/g, (_match, char) => char.toUpperCase()));
  return new Proxy(Object.create(null), {
    get(_target, key) {
      if (typeof key === 'symbol') return key === Symbol.toStringTag ? 'DOMStringMap' : undefined;
      return element.getAttribute(attribute(key)) ?? undefined;
    },
    set(_target, key, value) {
      if (typeof key !== 'string') return false;
      element.setAttribute(attribute(key), String(value));
      return true;
    },
    deleteProperty(_target, key) {
      element.removeAttribute(attribute(key));
      return true;
    },
    has(_target, key) {
      return typeof key === 'string' && element.hasAttribute(attribute(key));
    },
    ownKeys: keys,
    getOwnPropertyDescriptor(_target, key) {
      if (typeof key === 'string' && element.hasAttribute(attribute(key)))
        return {
          configurable: true,
          enumerable: true,
          writable: true,
          value: element.getAttribute(attribute(key)),
        };
    },
    defineProperty(_target, key, descriptor) {
      if (typeof key !== 'string' || !Object.hasOwn(descriptor, 'value')) return false;
      element.setAttribute(attribute(key), descriptor.value);
      return true;
    },
  });
}

function pixelValue(value, fallback = 0) {
  const text = String(value ?? '').trim();
  return /^[+-]?(?:\d+\.?\d*|\.\d+)(?:px)?$/u.test(text) ? Number.parseFloat(text) : fallback;
}

class InertElement extends InertNode {
  constructor(resources, tagName, namespaceURI = HTML_NAMESPACE) {
    tagName = String(tagName).toLowerCase();
    super(resources, 1, namespaceURI === HTML_NAMESPACE ? tagName.toUpperCase() : tagName);
    this.localName = tagName;
    this.tagName = this.nodeName;
    this.namespaceURI = namespaceURI;
    this._attributes = new Map();
    this._attributeNamespaces = new Map();
    this._value = NO_VALUE;
    this._checked = NO_VALUE;
    this._selected = NO_VALUE;
    this._style = new InertStyle(this);
    this.classList = new InertClassList(this);
    this.dataset = createDataset(this);
    this.scrollTop = 0;
    this.scrollLeft = 0;
    this._context = null;
    if (tagName === 'template') {
      this.content = new InertNode(resources, 11, '#document-fragment');
      this.content._templateHost = this;
    }
  }
  get style() {
    return this._style;
  }
  set style(value) {
    this._style.cssText = String(value);
  }
  _storeAttribute(name, value) {
    value = String(value);
    let bytes = 0;
    for (const [key, previous] of this._attributes)
      if (key !== name) bytes += byteLength(key) + byteLength(previous);
    bytes += byteLength(name) + byteLength(value);
    this._resources.resize(this[NODE_RECORD], bytes);
    this._attributes.set(name, value);
  }
  get attributes() {
    const list = InertNodeList.from(
      [...this._attributes].map(([name, value]) => ({
        name,
        value,
        nodeName: name,
        nodeValue: value,
        specified: true,
        ownerElement: this,
        namespaceURI: this._attributeNamespaces.get(name)?.namespace ?? null,
      })),
    );
    list.getNamedItem = (name) => list.find((attr) => attr.name === String(name).toLowerCase()) ?? null;
    return list;
  }
  getAttribute(name) {
    return this._attributes.get(String(name).toLowerCase()) ?? null;
  }
  getAttributeNames() {
    return [...this._attributes.keys()];
  }
  hasAttribute(name) {
    return this._attributes.has(String(name).toLowerCase());
  }
  setAttribute(name, value) {
    name = String(name).toLowerCase();
    if (!name || /[\s"'<>/=]/u.test(name)) throw exception('Invalid attribute name', 'InvalidCharacterError');
    if (name === 'style') this._style.cssText = String(value);
    else this._storeAttribute(name, value);
    // on* attributes remain inert text; neither script tags nor handlers are evaluated.
  }
  removeAttribute(name) {
    this._resources.assertOpen();
    name = String(name).toLowerCase();
    const previous = this._attributes.get(name);
    if (previous === undefined) return;
    this._resources.resize(
      this[NODE_RECORD],
      this[NODE_RECORD].bytes - byteLength(name) - byteLength(previous),
    );
    this._attributes.delete(name);
    this._attributeNamespaces.delete(name);
    if (name === 'style') {
      this._style._values.clear();
      this._style._priorities.clear();
    }
  }
  toggleAttribute(name, force) {
    const enabled = force === undefined ? !this.hasAttribute(name) : Boolean(force);
    if (enabled) this.setAttribute(name, '');
    else this.removeAttribute(name);
    return enabled;
  }
  get innerHTML() {
    return serialize(toParseTree(this));
  }
  set innerHTML(html) {
    html = String(html);
    this._resources.validateMarkup(html);
    const root = parseFragment(toParseTree(this, false), html, { scriptingEnabled: false });
    this._resources.validateTree(root);
    const nodes = (root.childNodes ?? []).map((node) => fromParseTree(node, this._resources));
    (this.localName === 'template' ? this.content : this).replaceChildren(...nodes);
  }
  get outerHTML() {
    return serializeOuter(toParseTree(this));
  }
  set outerHTML(html) {
    if (!this.parentNode) return;
    html = String(html);
    this._resources.validateMarkup(html);
    const root = this.parentElement
      ? parseFragment(toParseTree(this.parentElement, false), html, { scriptingEnabled: false })
      : parseFragment(html, { scriptingEnabled: false });
    this._resources.validateTree(root);
    const nodes = (root.childNodes ?? []).map((node) => fromParseTree(node, this._resources));
    for (const node of nodes) this.parentNode.insertBefore(node, this);
    this.remove();
  }
  matches(selector) {
    return matchesSelector(this, parseSelector(selector, this._resources.limits), this);
  }
  closest(selector) {
    const groups = parseSelector(selector, this._resources.limits);
    for (let node = this; node; node = node.parentElement)
      if (matchesSelector(node, groups, this)) return node;
    return null;
  }
  get value() {
    if (this.localName === 'select') return this.options[this.selectedIndex]?.value ?? '';
    if (this._value !== NO_VALUE) return this._value;
    if (this.localName === 'textarea') return this.textContent;
    if (this.localName === 'option') return this.getAttribute('value') ?? this.textContent;
    return (
      this.getAttribute('value') ??
      (this.localName === 'input' && ['checkbox', 'radio'].includes(this.type) ? 'on' : '')
    );
  }
  set value(value) {
    value = String(value);
    if (this.localName === 'select') {
      let selected = false;
      for (const option of this.options) {
        option._selected = !selected && option.value === value;
        if (option._selected) selected = true;
      }
      this._value = value;
    } else this._value = value;
  }
  get checked() {
    return this._checked === NO_VALUE ? this.hasAttribute('checked') : this._checked;
  }
  set checked(value) {
    this._checked = Boolean(value);
  }
  get selected() {
    return this._selected === NO_VALUE ? this.hasAttribute('selected') : this._selected;
  }
  set selected(value) {
    this._selected = Boolean(value);
    let select = this.parentElement;
    while (select && select.localName !== 'select') select = select.parentElement;
    if (this._selected && select && !select.multiple)
      for (const option of select.options) if (option !== this) option._selected = false;
  }
  get options() {
    return InertNodeList.from(descendantElements(this).filter((node) => node.localName === 'option'));
  }
  get selectedIndex() {
    const options = this.options,
      selected = options.findIndex((option) => option.selected);
    if (selected >= 0) return selected;
    return options.length && this._value === NO_VALUE && !this.multiple ? 0 : -1;
  }
  set selectedIndex(index) {
    index = Number(index);
    const options = this.options;
    for (let item = 0; item < options.length; item++) options[item]._selected = item === index;
    this._value = options[index]?.value ?? '';
  }
  get text() {
    return this.textContent;
  }
  set text(value) {
    this.textContent = value;
  }
  get innerText() {
    return this.textContent;
  }
  set innerText(value) {
    this.textContent = value;
  }
  get width() {
    const fallback = this.localName === 'canvas' ? 300 : 0;
    const value = Number(this.getAttribute('width') ?? fallback);
    return Number.isFinite(value) && value >= 0 ? Math.floor(value) : fallback;
  }
  set width(value) {
    this.setAttribute('width', Math.max(0, Math.floor(Number(value) || 0)));
  }
  get height() {
    const fallback = this.localName === 'canvas' ? 150 : 0;
    const value = Number(this.getAttribute('height') ?? fallback);
    return Number.isFinite(value) && value >= 0 ? Math.floor(value) : fallback;
  }
  set height(value) {
    this.setAttribute('height', Math.max(0, Math.floor(Number(value) || 0)));
  }
  get clientWidth() {
    return Math.max(
      0,
      pixelValue(
        this.style.width,
        ['html', 'body'].includes(this.localName)
          ? this._resources.viewport.width
          : this.localName === 'canvas'
            ? this.width
            : 0,
      ),
    );
  }
  get clientHeight() {
    return Math.max(
      0,
      pixelValue(
        this.style.height,
        ['html', 'body'].includes(this.localName)
          ? this._resources.viewport.height
          : this.localName === 'canvas'
            ? this.height
            : 0,
      ),
    );
  }
  get offsetWidth() {
    return this.clientWidth;
  }
  get offsetHeight() {
    return this.clientHeight;
  }
  get offsetLeft() {
    return pixelValue(this.style.left);
  }
  get offsetTop() {
    return pixelValue(this.style.top);
  }
  get offsetParent() {
    return this.parentElement;
  }
  get scrollWidth() {
    return this.clientWidth;
  }
  get scrollHeight() {
    return this.clientHeight;
  }
  getBoundingClientRect() {
    const x = this.offsetLeft,
      y = this.offsetTop,
      width = this.clientWidth,
      height = this.clientHeight;
    return {
      x,
      y,
      width,
      height,
      left: x,
      top: y,
      right: x + width,
      bottom: y + height,
      toJSON() {
        return { x, y, width, height, left: x, top: y, right: x + width, bottom: y + height };
      },
    };
  }
  focus() {
    if (this.isConnected && !this.disabled) this.ownerDocument._activeElement = this;
  }
  blur() {
    if (this.ownerDocument._activeElement === this) this.ownerDocument._activeElement = null;
  }
  click() {
    if (!this.disabled) this.dispatchEvent(new NativeEvent('click', { cancelable: true }));
  }
  scrollIntoView() {}
  scrollTo(left, top) {
    if (typeof left === 'object') {
      this.scrollLeft = Number(left.left ?? this.scrollLeft);
      this.scrollTop = Number(left.top ?? this.scrollTop);
    } else {
      this.scrollLeft = Number(left ?? 0);
      this.scrollTop = Number(top ?? 0);
    }
  }
  scrollBy(left, top) {
    if (typeof left === 'object')
      this.scrollTo(this.scrollLeft + Number(left.left ?? 0), this.scrollTop + Number(left.top ?? 0));
    else this.scrollTo(this.scrollLeft + Number(left ?? 0), this.scrollTop + Number(top ?? 0));
  }
  getContext(kind) {
    if (this.localName !== 'canvas' || String(kind) !== '2d') return null;
    return (this._context ??= new InertCanvasContext(this, this._resources.limits));
  }
  toDataURL() {
    throw exception('The headless canvas has no rendered pixel buffer');
  }
  toBlob() {
    throw exception('The headless canvas has no rendered pixel buffer');
  }
  insertAdjacentElement(position, element) {
    switch (String(position).toLowerCase()) {
      case 'beforebegin':
        return this.parentNode?.insertBefore(element, this) ?? null;
      case 'afterbegin':
        return this.insertBefore(element, this.firstChild);
      case 'beforeend':
        return this.appendChild(element);
      case 'afterend':
        return this.parentNode?.insertBefore(element, this.nextSibling) ?? null;
      default:
        throw syntaxError(position);
    }
  }
}

for (const [property, attribute] of Object.entries({
  id: 'id',
  className: 'class',
  title: 'title',
  name: 'name',
  type: 'type',
  src: 'src',
  href: 'href',
  alt: 'alt',
  role: 'role',
  download: 'download',
  rel: 'rel',
  placeholder: 'placeholder',
  htmlFor: 'for',
  min: 'min',
  max: 'max',
  step: 'step',
  accept: 'accept',
  autocomplete: 'autocomplete',
})) {
  Object.defineProperty(InertElement.prototype, property, {
    configurable: true,
    get() {
      return this.getAttribute(attribute) ?? '';
    },
    set(value) {
      this.setAttribute(attribute, value);
    },
  });
}
for (const [property, attribute] of Object.entries({
  disabled: 'disabled',
  hidden: 'hidden',
  readOnly: 'readonly',
  multiple: 'multiple',
  required: 'required',
  autofocus: 'autofocus',
})) {
  Object.defineProperty(InertElement.prototype, property, {
    get() {
      return this.hasAttribute(attribute);
    },
    set(value) {
      this.toggleAttribute(attribute, Boolean(value));
    },
  });
}
Object.defineProperty(InertElement.prototype, 'tabIndex', {
  get() {
    return Number(this.getAttribute('tabindex') ?? -1);
  },
  set(value) {
    this.setAttribute('tabindex', Math.trunc(Number(value)));
  },
});

class InertDocument extends InertNode {
  constructor(resources) {
    super(resources, 9, '#document');
    resources.document = this;
    this._activeElement = null;
    this.defaultView = null;
    this.readyState = 'complete';
    this.visibilityState = 'hidden';
    this.hidden = true;
    this.characterSet = 'UTF-8';
    this.contentType = 'text/html';
  }
  get documentElement() {
    return this.children.find((node) => node.localName === 'html') ?? null;
  }
  get head() {
    return this.documentElement?.children.find((node) => node.localName === 'head') ?? null;
  }
  get body() {
    return this.documentElement?.children.find((node) => node.localName === 'body') ?? null;
  }
  get activeElement() {
    return this._activeElement ?? this.body;
  }
  get title() {
    return this.head?.querySelector('title')?.textContent ?? '';
  }
  set title(value) {
    if (!this.head) throw exception('The inert document has no head', 'InvalidStateError');
    let title = this.head.querySelector('title');
    if (!title) {
      title = this.createElement('title');
      this.head.appendChild(title);
    }
    title.textContent = value;
  }
  getElementById(id) {
    id = String(id);
    return id ? (descendantElements(this).find((node) => node.id === id) ?? null) : null;
  }
  createElement(name) {
    name = String(name);
    if (!name || /[\s<>/]/u.test(name)) throw exception('Invalid element name', 'InvalidCharacterError');
    return new InertElement(this._resources, name);
  }
  createElementNS(namespace, name) {
    return new InertElement(this._resources, String(name), namespace);
  }
  createTextNode(value) {
    return new InertCharacterData(this._resources, 3, '#text', value);
  }
  createComment(value) {
    return new InertCharacterData(this._resources, 8, '#comment', value);
  }
  createDocumentFragment() {
    return new InertNode(this._resources, 11, '#document-fragment');
  }
  hasFocus() {
    return false;
  }
}

function fromParseTree(raw, resources) {
  let node;
  if (raw.nodeName === '#text') return new InertCharacterData(resources, 3, '#text', raw.value ?? '');
  if (raw.nodeName === '#comment') return new InertCharacterData(resources, 8, '#comment', raw.data ?? '');
  if (raw.nodeName === '#documentType') {
    node = new InertNode(resources, 10, raw.name ?? 'html');
    node.name = raw.name ?? 'html';
    node.publicId = raw.publicId ?? '';
    node.systemId = raw.systemId ?? '';
  } else if (raw.tagName) {
    node = new InertElement(resources, raw.tagName, raw.namespaceURI);
    for (const attr of raw.attrs ?? []) {
      node.setAttribute(attr.name, attr.value);
      if (attr.namespace || attr.prefix)
        node._attributeNamespaces.set(attr.name, { namespace: attr.namespace, prefix: attr.prefix });
    }
    if (raw.content && node.content)
      for (const child of raw.content.childNodes ?? []) {
        const converted = fromParseTree(child, resources);
        node.content.childNodes.push(converted);
        converted.parentNode = node.content;
      }
  } else node = new InertNode(resources, 11, '#document-fragment');
  for (const child of raw.childNodes ?? []) {
    const converted = fromParseTree(child, resources);
    node.childNodes.push(converted);
    converted.parentNode = node;
  }
  return node;
}

function toParseTree(node, deep = true, parent = null) {
  if (node.nodeType === 3) return { nodeName: '#text', value: node.data, parentNode: parent };
  if (node.nodeType === 8) return { nodeName: '#comment', data: node.data, parentNode: parent };
  if (node.nodeType === 10)
    return {
      nodeName: '#documentType',
      name: node.name,
      publicId: node.publicId,
      systemId: node.systemId,
      parentNode: parent,
    };
  const raw =
    node.nodeType === 1
      ? {
          nodeName: node.localName,
          tagName: node.localName,
          namespaceURI: node.namespaceURI,
          attrs: [...node._attributes].map(([name, value]) => ({
            name,
            value,
            ...node._attributeNamespaces.get(name),
          })),
          childNodes: [],
          parentNode: parent,
        }
      : {
          nodeName: node.nodeType === 9 ? '#document' : '#document-fragment',
          childNodes: [],
          parentNode: parent,
        };
  if (deep) raw.childNodes = node.childNodes.map((child) => toParseTree(child, true, raw));
  if (node.content) raw.content = toParseTree(node.content, deep, raw);
  return raw;
}

const CANVAS_DEFAULTS = Object.freeze({
  fillStyle: '#000000',
  strokeStyle: '#000000',
  font: '10px sans-serif',
  globalAlpha: 1,
  globalCompositeOperation: 'source-over',
  lineWidth: 1,
  lineCap: 'butt',
  lineJoin: 'miter',
  miterLimit: 10,
  textAlign: 'start',
  textBaseline: 'alphabetic',
  direction: 'inherit',
  shadowBlur: 0,
  shadowColor: 'rgba(0, 0, 0, 0)',
  shadowOffsetX: 0,
  shadowOffsetY: 0,
  lineDashOffset: 0,
  imageSmoothingEnabled: true,
  imageSmoothingQuality: 'low',
});

/** A named, inert presentation sink. It does not render or answer gameplay hit tests. */
class InertCanvasContext {
  constructor(canvas, limits) {
    this.canvas = canvas;
    this._limits = limits;
    this._states = [];
    this._lineDash = [];
    Object.assign(this, CANVAS_DEFAULTS);
  }
  save() {
    if (this._states.length >= this._limits.maxCanvasStateDepth)
      throw new RangeError('Node platform canvas-state budget exhausted');
    this._states.push({
      values: Object.fromEntries(Object.keys(CANVAS_DEFAULTS).map((name) => [name, this[name]])),
      dash: [...this._lineDash],
    });
  }
  restore() {
    const state = this._states.pop();
    if (state) {
      Object.assign(this, state.values);
      this._lineDash = state.dash;
    }
  }
  setLineDash(values) {
    this._lineDash = Array.from(values, Number);
  }
  getLineDash() {
    return [...this._lineDash];
  }
  measureText(value) {
    const size = /(?:^|\s)(\d+(?:\.\d+)?)px(?:\s|$)/u.exec(this.font)?.[1] ?? 10;
    const width = String(value).length * Number(size) * 0.6;
    return {
      width,
      actualBoundingBoxLeft: 0,
      actualBoundingBoxRight: width,
      actualBoundingBoxAscent: Number(size),
      actualBoundingBoxDescent: 0,
    };
  }
  createLinearGradient() {
    return new InertCanvasGradient();
  }
  createRadialGradient() {
    return new InertCanvasGradient();
  }
  createPattern() {
    throw exception('The headless canvas does not decode image patterns');
  }
  getImageData() {
    throw exception('The headless canvas has no rendered pixel buffer');
  }
  putImageData() {
    throw exception('The headless canvas has no rendered pixel buffer');
  }
  isPointInPath() {
    throw exception('The headless canvas does not perform hit testing');
  }
  isPointInStroke() {
    throw exception('The headless canvas does not perform hit testing');
  }
}
for (const name of [
  'arc',
  'arcTo',
  'beginPath',
  'bezierCurveTo',
  'clearRect',
  'clip',
  'closePath',
  'drawImage',
  'ellipse',
  'fill',
  'fillRect',
  'fillText',
  'lineTo',
  'moveTo',
  'quadraticCurveTo',
  'rect',
  'resetTransform',
  'rotate',
  'roundRect',
  'scale',
  'setTransform',
  'stroke',
  'strokeRect',
  'strokeText',
  'transform',
  'translate',
]) {
  Object.defineProperty(InertCanvasContext.prototype, name, { value() {}, configurable: true });
}
class InertCanvasGradient {
  addColorStop(offset, color) {
    if (!Number.isFinite(Number(offset)) || Number(offset) < 0 || Number(offset) > 1)
      throw exception('Invalid gradient stop', 'IndexSizeError');
    String(color);
  }
}

class InertDOMMatrixReadOnly {
  constructor(value = 'none') {
    let values;
    if (value == null || value === '' || value === 'none') values = [1, 0, 0, 1, 0, 0];
    else if (typeof value === 'string') {
      const match = /^matrix\(\s*([^)]*)\)$/u.exec(value);
      if (!match) throw exception('Only a 2D CSS matrix is supported by the inert presentation port');
      values = match[1].split(',').map(Number);
    } else values = Array.from(value, Number);
    if (values.length !== 6 || values.some((number) => !Number.isFinite(number)))
      throw new TypeError('A 2D matrix requires six finite values');
    [this.a, this.b, this.c, this.d, this.e, this.f] = values;
    Object.assign(this, {
      m11: this.a,
      m12: this.b,
      m13: 0,
      m14: 0,
      m21: this.c,
      m22: this.d,
      m23: 0,
      m24: 0,
      m31: 0,
      m32: 0,
      m33: 1,
      m34: 0,
      m41: this.e,
      m42: this.f,
      m43: 0,
      m44: 1,
      is2D: true,
    });
    this.isIdentity = values.every((number, index) => number === [1, 0, 0, 1, 0, 0][index]);
    Object.freeze(this);
  }
  toString() {
    return `matrix(${[this.a, this.b, this.c, this.d, this.e, this.f].join(', ')})`;
  }
  transformPoint({ x = 0, y = 0, z = 0, w = 1 } = {}) {
    return { x: this.a * x + this.c * y + this.e * w, y: this.b * x + this.d * y + this.f * w, z, w };
  }
  toFloat64Array() {
    return new Float64Array([this.a, this.b, 0, 0, this.c, this.d, 0, 0, 0, 0, 1, 0, this.e, this.f, 0, 1]);
  }
  toFloat32Array() {
    return new Float32Array(this.toFloat64Array());
  }
}

class MemoryStorage {
  constructor(limit) {
    this._limit = limit;
    this._values = new Map();
    this._bytes = 0;
  }
  get length() {
    return this._values.size;
  }
  key(index) {
    return [...this._values.keys()][Number(index)] ?? null;
  }
  getItem(key) {
    return this._values.get(String(key)) ?? null;
  }
  setItem(key, value) {
    key = String(key);
    value = String(value);
    const previous = this._values.get(key);
    const bytes =
      this._bytes -
      (previous === undefined ? 0 : byteLength(key) + byteLength(previous)) +
      byteLength(key) +
      byteLength(value);
    if (bytes > this._limit)
      throw exception('Node platform localStorage quota exceeded', 'QuotaExceededError');
    this._values.set(key, value);
    this._bytes = bytes;
  }
  removeItem(key) {
    key = String(key);
    const value = this._values.get(key);
    if (value !== undefined) {
      this._bytes -= byteLength(key) + byteLength(value);
      this._values.delete(key);
    }
  }
  clear() {
    this._values.clear();
    this._bytes = 0;
  }
}

class InertLocation {
  constructor() {
    this._url = new NativeURL('http://headless.invalid/');
  }
  _set(value) {
    const url = new NativeURL(String(value), this._url);
    if (url.origin !== this._url.origin)
      throw exception('Navigation outside the headless location is disabled', 'SecurityError');
    this._url = url;
  }
  get href() {
    return this._url.href;
  }
  set href(value) {
    this._set(value);
  }
  get hash() {
    return this._url.hash;
  }
  set hash(value) {
    this._url.hash = String(value);
  }
  get pathname() {
    return this._url.pathname;
  }
  set pathname(value) {
    this._url.pathname = String(value);
  }
  get search() {
    return this._url.search;
  }
  set search(value) {
    this._url.search = String(value);
  }
  get origin() {
    return this._url.origin;
  }
  get protocol() {
    return this._url.protocol;
  }
  get host() {
    return this._url.host;
  }
  get hostname() {
    return this._url.hostname;
  }
  get port() {
    return this._url.port;
  }
  assign(value) {
    this._set(value);
  }
  replace(value) {
    this._set(value);
  }
  reload() {
    throw exception('The headless location cannot reload a browser');
  }
  toString() {
    return this.href;
  }
}

function inertComputedStyle(element) {
  if (!(element instanceof InertElement)) throw new TypeError('getComputedStyle requires an inert element');
  const defaults = {
    display: element.hidden ? 'none' : 'block',
    position: 'static',
    width: `${element.clientWidth}px`,
    height: `${element.clientHeight}px`,
    transform: 'none',
    opacity: '1',
    visibility: 'visible',
    zIndex: 'auto',
    fontSize: '16px',
  };
  const result = Object.create(null);
  for (const name of STYLE_NAMES)
    Object.defineProperty(result, name, {
      enumerable: true,
      get: () => element.style[name] || defaults[name] || '',
    });
  result.getPropertyValue = (name) =>
    element.style.getPropertyValue(name) || defaults[jsStyleName(name)] || '';
  result.getPropertyPriority = (name) => element.style.getPropertyPriority(name);
  return result;
}

/**
 * Real Node time/crypto/Blob ports plus a bounded, typed, inert DOM for the existing view code.
 * This is not a browser or a security sandbox. It never runs HTML scripts, uses the network,
 * fabricates a world/actor, or substitutes a dungeon generator. Unknown capabilities stay absent.
 */
export function createNodePlatform({
  html,
  width = 1280,
  height = 720,
  pixelRatio = 1,
  console: outputConsole = globalThis.console,
  onError,
  limits: overrides = {},
  dispatchCallback = (callback) => callback(),
  unrefTimers = false,
} = {}) {
  const limits = resolveLimits(overrides);
  const viewport = {
    width: positiveNumber(width, 'width'),
    height: positiveNumber(height, 'height'),
    pixelRatio: positiveNumber(pixelRatio, 'pixelRatio'),
  };
  if (typeof dispatchCallback !== 'function') throw new TypeError('dispatchCallback must be a function');
  if (onError !== undefined && typeof onError !== 'function')
    throw new TypeError('onError must be a function');
  if (typeof unrefTimers !== 'boolean') throw new TypeError('unrefTimers must be a boolean');
  if (!outputConsole || typeof outputConsole.error !== 'function')
    throw new TypeError('console must provide error()');
  const reportError = async (error, metadata) => {
    try {
      if (onError) await onError(error, metadata);
      else outputConsole.error(error);
    } catch (reportingError) {
      try {
        outputConsole.error('Node platform error reporter failed', reportingError);
      } catch {
        /* Cleanup must still complete. */
      }
    }
  };
  const resources = new DomResources(limits, reportError, viewport);
  resources.validateMarkup(html);
  const parsed = parse(html, { scriptingEnabled: false });
  resources.validateTree(parsed, 1);
  const document = new InertDocument(resources);
  for (const raw of parsed.childNodes) {
    const node = fromParseTree(raw, resources);
    document.childNodes.push(node);
    node.parentNode = document;
  }
  const window = new InertEventTarget(resources);
  const scheduler = createScheduler({
    limits,
    dispatchCallback,
    reportError,
    unrefTimers,
    getWindow: () => window,
  });
  const location = new InertLocation();
  const localStorage = new MemoryStorage(limits.maxStorageBytes);
  const objectURLs = new Map();
  let objectURLBytes = 0;
  class PlatformURL extends NativeURL {
    static createObjectURL(blob) {
      resources.assertOpen();
      if (!(blob instanceof Blob)) throw new TypeError('createObjectURL requires a Blob');
      if (objectURLs.size >= limits.maxObjectURLs || objectURLBytes + blob.size > limits.maxObjectURLBytes)
        throw new RangeError('Node platform object URL budget exhausted');
      const url = NativeURL.createObjectURL(blob);
      objectURLs.set(url, blob.size);
      objectURLBytes += blob.size;
      return url;
    }
    static revokeObjectURL(url) {
      url = String(url);
      const size = objectURLs.get(url);
      // Do not revoke another room's object URL through this platform.
      if (size !== undefined) {
        NativeURL.revokeObjectURL(url);
        objectURLs.delete(url);
        objectURLBytes -= size;
      }
    }
  }
  class SilentAudio extends InertEventTarget {
    constructor(src = '') {
      super(resources);
      this.src = String(src);
      this.currentTime = 0;
      this.volume = 1;
      this.muted = true;
      this.paused = true;
      this.loop = false;
      this.preload = 'none';
    }
    play() {
      resources.assertOpen();
      this.paused = false;
      return Promise.resolve();
    }
    pause() {
      this.paused = true;
    }
    load() {}
    canPlayType() {
      return '';
    }
  }
  class UnavailableImage extends InertElement {
    constructor(imageWidth = 0, imageHeight = 0) {
      super(resources, 'img');
      this.width = imageWidth;
      this.height = imageHeight;
      this.complete = true;
      this.naturalWidth = 0;
      this.naturalHeight = 0;
      this._errorTimer = null;
    }
    get src() {
      return this.getAttribute('src') ?? '';
    }
    set src(value) {
      this.setAttribute('src', value);
    }
    setAttribute(name, value) {
      super.setAttribute(name, value);
      if (String(name).toLowerCase() !== 'src') return;
      if (this._errorTimer != null) scheduler.clearTimeout(this._errorTimer);
      this.complete = false;
      this._errorTimer = scheduler.setTimeout(() => {
        this._errorTimer = null;
        this.complete = true;
        this.dispatchEvent(new NativeEvent('error'));
      }, 0);
    }
    removeAttribute(name) {
      super.removeAttribute(name);
      if (String(name).toLowerCase() === 'src') {
        if (this._errorTimer != null) scheduler.clearTimeout(this._errorTimer);
        this._errorTimer = null;
        this.complete = true;
      }
    }
    decode() {
      return Promise.reject(exception('The headless image port does not load or decode images'));
    }
  }
  class UnavailableFileReader extends InertEventTarget {
    constructor() {
      super(resources);
      this.result = null;
      this.error = null;
      this.readyState = 0;
    }
    readAsText() {
      throw exception('FileReader is a browser import UI; pass save data directly to the native runtime');
    }
    readAsArrayBuffer() {
      throw exception('FileReader is not implemented by the headless presentation port');
    }
    readAsDataURL() {
      throw exception('FileReader is not implemented by the headless presentation port');
    }
    readAsBinaryString() {
      throw exception('FileReader is not implemented by the headless presentation port');
    }
    abort() {}
  }
  Object.assign(UnavailableFileReader, { EMPTY: 0, LOADING: 1, DONE: 2 });
  const history = {
    state: null,
    length: 1,
    replaceState(state, _unused, url) {
      resources.assertOpen();
      if (url != null) location._set(url);
      this.state = structuredClone(state);
    },
    pushState() {
      throw exception('The headless location does not provide browser navigation history');
    },
    back() {
      throw exception('The headless location does not provide browser navigation history');
    },
    forward() {
      throw exception('The headless location does not provide browser navigation history');
    },
    go() {
      throw exception('The headless location does not provide browser navigation history');
    },
  };
  const readGlobal = (name, required = false) => {
    if (name in window) return window[name];
    // Browser named access is limited to actual, existing markup. Missing IDs stay missing.
    const element = typeof name === 'string' ? document.getElementById(name) : null;
    if (element) return element;
    if (required) throw new ReferenceError(`${String(name)} is not defined`);
    return undefined;
  };
  const platform = {
    kind: 'node-headless',
    headless: true,
    window,
    document,
    console: outputConsole,
    limits,
    Audio: SilentAudio,
    Blob,
    DOMMatrixReadOnly: InertDOMMatrixReadOnly,
    Event: NativeEvent,
    File,
    FileReader: UnavailableFileReader,
    Function: globalThis.Function,
    Image: UnavailableImage,
    TextEncoder: globalThis.TextEncoder,
    URL: PlatformURL,
    crypto: webcrypto,
    history,
    localStorage,
    performance,
    now: () => window.Date.now(),
    optionalGlobal: (name) => readGlobal(name),
    alert() {},
    confirm: () => false,
    prompt: () => null,
    fetch: async () => {
      throw exception('Network access is disabled by the Node headless platform');
    },
    getComputedStyle: inertComputedStyle,
    createImageBitmap: async () => {
      throw exception('The Node headless platform does not decode image bitmaps');
    },
    atob(value) {
      value = String(value).replace(/[\t\n\f\r ]/g, '');
      if (
        !/^[A-Za-z0-9+/]*={0,2}$/.test(value) ||
        value.length % 4 === 1 ||
        (value.includes('=') && value.length % 4 !== 0)
      )
        throw exception('Invalid base64 input', 'InvalidCharacterError');
      return Buffer.from(value, 'base64').toString('latin1');
    },
    btoa(value) {
      value = String(value);
      if ([...value].some((char) => char.charCodeAt(0) > 255))
        throw exception('btoa input is not Latin-1', 'InvalidCharacterError');
      return Buffer.from(value, 'latin1').toString('base64');
    },
    setTimeout: scheduler.setTimeout,
    clearTimeout: scheduler.clearTimeout,
    setInterval: scheduler.setInterval,
    clearInterval: scheduler.clearInterval,
    requestAnimationFrame: scheduler.requestAnimationFrame,
    cancelAnimationFrame: scheduler.cancelAnimationFrame,
    afterFrame: scheduler.afterFrame,
    cancelAfterFrame: scheduler.cancelAfterFrame,
    get inAnimationFrame() {
      return scheduler.inAnimationFrame;
    },
    get generation() {
      return scheduler.generation;
    },
    get closed() {
      return scheduler.closed;
    },
    advanceGeneration() {
      const next = scheduler.advanceGeneration();
      resources.clearEvents();
      window.clearEventListeners();
      for (const url of [...objectURLs.keys()]) PlatformURL.revokeObjectURL(url);
      return next;
    },
    dispose() {
      if (scheduler.closed) return;
      scheduler.dispose();
      resources.dispose();
      window.clearEventListeners();
      for (const url of [...objectURLs.keys()]) PlatformURL.revokeObjectURL(url);
      localStorage.clear();
    },
    stats() {
      return Object.freeze({
        ...scheduler.stats(),
        domNodes: resources.nodes.size,
        domBytes: resources.bytes,
        eventTargets: resources.targets.size,
        listeners: resources.listenerCount,
        pendingEventCallbacks: resources.pendingEvents.size,
        objectURLs: objectURLs.size,
        objectURLBytes,
        storageBytes: localStorage._bytes,
      });
    },
  };
  // These optional services are explicitly unavailable, never fake successful libraries.
  Object.assign(window, platform, {
    gsap: undefined,
    io: undefined,
    supabase: undefined,
    Date: globalThis.Date,
    Math: globalThis.Math,
    Number: globalThis.Number,
    JSON: globalThis.JSON,
    Promise: globalThis.Promise,
    Map: globalThis.Map,
    Set: globalThis.Set,
    WeakMap: globalThis.WeakMap,
    WeakSet: globalThis.WeakSet,
    Array: globalThis.Array,
    Object: globalThis.Object,
    Symbol: globalThis.Symbol,
    RegExp: globalThis.RegExp,
    Error: globalThis.Error,
    TypeError: globalThis.TypeError,
    RangeError: globalThis.RangeError,
    ReferenceError: globalThis.ReferenceError,
    SyntaxError: globalThis.SyntaxError,
    DOMException: globalThis.DOMException,
    EventTarget: NativeEventTarget,
    TextDecoder: globalThis.TextDecoder,
    AbortController: globalThis.AbortController,
    AbortSignal: globalThis.AbortSignal,
    structuredClone: globalThis.structuredClone,
    innerWidth: viewport.width,
    innerHeight: viewport.height,
    outerWidth: viewport.width,
    outerHeight: viewport.height,
    devicePixelRatio: viewport.pixelRatio,
    location,
  });
  for (const name of ['inAnimationFrame', 'generation', 'closed'])
    Object.defineProperty(window, name, { configurable: true, enumerable: true, get: () => platform[name] });
  window.window = window;
  window.self = window;
  window.top = window;
  window.parent = window;
  document.defaultView = window;
  for (const element of descendantElements(document)) {
    const id = element.id;
    if (id && !(id in window))
      Object.defineProperty(window, id, {
        configurable: true,
        enumerable: true,
        get: () => document.getElementById(id) ?? undefined,
        set(value) {
          Object.defineProperty(window, id, { configurable: true, enumerable: true, writable: true, value });
        },
      });
  }
  // Match browser-global TDZ/missing-name behavior; this is not an auto-stubbing proxy.
  platform.globals = new Proxy(Object.create(null), {
    get(_target, name) {
      return readGlobal(name, true);
    },
    set(_target, name, value) {
      window[name] = value;
      return true;
    },
    has(_target, name) {
      return name in window || (typeof name === 'string' && document.getElementById(name) != null);
    },
  });
  window.globals = platform.globals;
  return platform;
}
