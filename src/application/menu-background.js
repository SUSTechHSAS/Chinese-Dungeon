import {
  animateBackground,
  initParticles,
  resizeBackgroundCanvas,
} from '../features/rendering/menu-background.js';
import { bindMenuBackgroundResize, getMenuBackgroundCanvasElement } from '../ui/menu-background.js';

const portsByRuntime = new WeakMap();

function getPorts(runtime) {
  if (!portsByRuntime.has(runtime)) {
    const backgroundCanvas = runtime.view.backgroundCanvas;
    const backgroundContext = runtime.view.bgCtx;
    portsByRuntime.set(runtime, {
      platform: {
        getInnerWidth: () => runtime.platform.window.innerWidth,
        getInnerHeight: () => runtime.platform.window.innerHeight,
        requestFrame: (callback) => runtime.platform.requestAnimationFrame.call(void 0, callback),
      },
      view: {
        getCanvas: () => backgroundCanvas,
        getContext: () => backgroundContext,
      },
      data: {
        getParticleCount: () => runtime.data.particleCount,
      },
      state: {
        getParticles: () => runtime.state.render.particles,
        setParticles: (value) => {
          runtime.state.render.particles = value;
        },
      },
      random: () => runtime.platform.globals.Math.random(),
      effects: {
        getAnimateBackground: () => runtime.rules.background.animateBackground,
      },
    });
  }
  return portsByRuntime.get(runtime);
}

export function getMenuBackgroundCanvasWithRuntime(runtime) {
  return getMenuBackgroundCanvasElement(runtime.platform.document);
}

export function getMenuBackgroundContextWithRuntime(runtime) {
  return runtime.view.backgroundCanvas.getContext('2d');
}

export function bindMenuBackgroundResizeWithRuntime(runtime) {
  return bindMenuBackgroundResize({
    window: runtime.platform.window,
    on: (target, type, callback) => runtime.dom.on(target, type, callback),
    resizeBackgroundCanvas: () => runtime.rules.background.resizeBackgroundCanvas.call(void 0),
    initParticles: () => runtime.rules.background.initParticles.call(void 0),
  });
}

/** Keep each startup phase separate while resolving the live rule at invocation time. */
export function runInitialResizeBackgroundWithRuntime(runtime) {
  return runtime.rules.background.resizeBackgroundCanvas.call(void 0);
}

export function runInitialParticlesWithRuntime(runtime) {
  return runtime.rules.background.initParticles.call(void 0);
}

export function runInitialAnimateBackgroundWithRuntime(runtime) {
  return runtime.rules.background.animateBackground.call(void 0);
}

export function resizeBackgroundCanvasWithRuntime(runtime) {
  return resizeBackgroundCanvas(getPorts(runtime));
}

export function initParticlesWithRuntime(runtime) {
  return initParticles(getPorts(runtime));
}

export function animateBackgroundWithRuntime(runtime) {
  return animateBackground(getPorts(runtime));
}
