/** Browser-only dependencies. Supply another platform to test rules without globals. */
export function createBrowserPlatform(host = window) {
  const globals = new Proxy(Object.create(null), {
    get(_target, name) {
      if (!(name in host)) throw new ReferenceError(`${String(name)} is not defined`);
      return host[name];
    },
    set(_target, name, value) {
      host[name] = value;
      return true;
    },
  });
  const platform = { window: host, document: host.document, console: host.console, globals };
  const timers = new Set();
  const intervals = new Set();
  const frames = new Set();
  const bound = [
    'alert',
    'confirm',
    'prompt',
    'fetch',
    'getComputedStyle',
    'createImageBitmap',
    'atob',
    'btoa',
  ];
  for (const name of bound) {
    if (typeof host[name] === 'function') platform[name] = host[name].bind(host);
  }
  const values = [
    'Audio',
    'Blob',
    'DOMMatrixReadOnly',
    'Event',
    'File',
    'FileReader',
    'Function',
    'Image',
    'TextEncoder',
    'URL',
    'crypto',
    'history',
    'localStorage',
    'performance',
  ];
  for (const name of values) Object.defineProperty(platform, name, { get: () => host[name] });
  platform.now = () => host.Date.now();
  platform.optionalGlobal = (name) => host[name];
  platform.setTimeout = (callback, delay, ...args) => {
    const id = host.setTimeout(
      typeof callback === 'function'
        ? function (...values) {
            timers.delete(id);
            return callback.apply(this, values);
          }
        : callback,
      delay,
      ...args,
    );
    timers.add(id);
    return id;
  };
  platform.clearTimeout = (id) => {
    timers.delete(id);
    host.clearTimeout(id);
  };
  platform.setInterval = (callback, delay, ...args) => {
    const id = host.setInterval(callback, delay, ...args);
    intervals.add(id);
    return id;
  };
  platform.clearInterval = (id) => {
    intervals.delete(id);
    host.clearInterval(id);
  };
  // The game runs more than one animation-frame callback per frame (the render loop, held-key
  // movement). Tracking which callbacks belong to the running frame gives afterFrame: a task that
  // runs after the frame's last callback, still before the browser shows the frame.
  let upcomingFrame = new Set();
  let runningFrame = new Set();
  const afterFrameTasks = [];
  platform.inAnimationFrame = false;
  platform.afterFrame = (task) => afterFrameTasks.push(task);
  platform.requestAnimationFrame = (callback) => {
    const id = host.requestAnimationFrame((time) => {
      frames.delete(id);
      if (!platform.inAnimationFrame) {
        runningFrame = upcomingFrame;
        upcomingFrame = new Set();
        platform.inAnimationFrame = true;
      }
      runningFrame.delete(id);
      try {
        callback(time);
      } finally {
        if (runningFrame.size === 0) {
          platform.inAnimationFrame = false;
          for (const task of afterFrameTasks.splice(0)) {
            // One failing task (a paint error) must not skip the rest of the frame's work.
            try {
              task();
            } catch (error) {
              host.reportError
                ? host.reportError(error)
                : host.setTimeout(() => {
                    throw error;
                  });
            }
          }
        }
      }
    });
    frames.add(id);
    upcomingFrame.add(id);
    return id;
  };
  platform.cancelAnimationFrame = (id) => {
    frames.delete(id);
    upcomingFrame.delete(id);
    runningFrame.delete(id);
    host.cancelAnimationFrame(id);
  };
  platform.dispose = () => {
    for (const id of timers) host.clearTimeout(id);
    for (const id of intervals) host.clearInterval(id);
    for (const id of frames) host.cancelAnimationFrame(id);
    timers.clear();
    intervals.clear();
    frames.clear();
  };
  return platform;
}
