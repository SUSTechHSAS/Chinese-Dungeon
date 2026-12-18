import { getLocalEditorContext } from './editor-context.js';
import { applyWrenchRule, applyWrenchRules } from '../features/editor/wrench-rules.js';
import {
  renderWrenchRules,
  initializeWrenchTool,
  openWrenchPanel,
  closeWrenchPanel,
} from '../ui/editor/wrench-panel.js';

const localPorts = new WeakMap();

function wrenchEffects(runtime) {
  return {
    getRandom: () => runtime.state.game.prng,
    getApplyRule: () => runtime.rules.wrench.应用单个扳手规则,
    getNotify: () => runtime.rules.notifications.显示通知,
    getRender: () => runtime.rules.renderer.绘制,
    getRefresh: () => runtime.rules.wrench.更新扳手规则窗口,
    getOpen: () => runtime.rules.wrench.打开扳手规则窗口,
    getClose: () => runtime.rules.wrench.关闭扳手规则窗口,
    getRequestFrame: () => runtime.platform.requestAnimationFrame,
    getSchedule: () => runtime.platform.setTimeout,
  };
}

export function getLocalEditorWrenchPorts(runtime) {
  if (!localPorts.has(runtime))
    localPorts.set(
      runtime,
      Object.create(getLocalEditorContext(runtime), {
        ruleSets: {
          get: () => runtime.state.editor.扳手规则集,
        },
        slot: {
          get: () => runtime.state.editor.当前扳手快捷槽,
          set: (value) => {
            runtime.state.editor.当前扳手快捷槽 = value;
          },
        },
        effects: { value: wrenchEffects(runtime) },
      }),
    );
  return localPorts.get(runtime);
}

export function startLocalWrenchTool(runtime) {
  return runtime.rules.wrench.初始化扳手工具.call(void 0);
}

export function applyLocalWrenchRule(runtime, entity, rule) {
  return applyWrenchRule(entity, rule, getLocalEditorWrenchPorts(runtime));
}

export function applyLocalWrenchRules(runtime, entity, rules) {
  return applyWrenchRules(entity, rules, getLocalEditorWrenchPorts(runtime));
}

export function renderLocalWrenchRules(runtime) {
  return renderWrenchRules(getLocalEditorWrenchPorts(runtime));
}

export function initializeLocalWrenchTool(runtime) {
  return initializeWrenchTool(getLocalEditorWrenchPorts(runtime));
}

export function openLocalWrenchPanel(runtime) {
  return openWrenchPanel(getLocalEditorWrenchPorts(runtime));
}

export function closeLocalWrenchPanel(runtime) {
  return closeWrenchPanel(getLocalEditorWrenchPorts(runtime));
}
