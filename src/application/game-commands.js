import { registerGameStartImplementation, startGameForRuntime } from './game-start.js';
import {
  hasLocalCraftingRules,
  hasActorCraftingImplementation,
  registerLocalCraftingImplementation,
  runLocalCraftingOperation,
} from './player-crafting.js';
import { getLocalActor } from './actor-directory.js';

/**
 * Public operations share one entry point; every implementation still operates on the local player.
 * scope describes ownership, not permission. onlinePolicy documents existing behaviour only:
 * - legacy-request: the implementation sends a request without executing the local operation;
 * - legacy-predicted: it sends a request AND continues locally, without acknowledged rollback;
 * - native-request: native authority sends an intent; legacy online behaviour stays unchanged;
 * - unsupported: no working online action (starting rest is disabled);
 * - local-only: local lifecycle/UI work with no multiplayer execution contract.
 * These labels neither change routing nor grant authority to callers or remote players.
 */
export const gameCommandDescriptors = Object.freeze(
  [
    {
      type: 'player.move',
      name: '移动玩家',
      toArguments: (p) => [p.dx, p.dy, p.cooldown ?? false, p.steps ?? 1],
      scope: 'player',
      onlinePolicy: 'legacy-predicted',
    },
    {
      type: 'player.interact',
      name: '尝试互动',
      toArguments: () => [],
      scope: 'player',
      onlinePolicy: 'legacy-predicted',
    },
    {
      type: 'player.wait',
      name: '玩家等待',
      toArguments: (p) => [p.resting ?? false],
      scope: 'player',
      onlinePolicy: 'native-request',
    },
    {
      type: 'player.rest.start',
      name: '开始休息',
      toArguments: () => [],
      scope: 'player',
      onlinePolicy: 'unsupported',
    },
    {
      type: 'player.rest.stop',
      name: '停止休息',
      toArguments: () => [],
      scope: 'player',
      onlinePolicy: 'local-only',
    },
    {
      type: 'inventory.sort',
      name: '整理背包',
      toArguments: (p) => [p.silent ?? false],
      scope: 'player',
      onlinePolicy: 'legacy-request',
    },
    {
      type: 'inventory.use',
      name: '使用背包物品',
      toArguments: (p) => [p.id],
      scope: 'player',
      onlinePolicy: 'legacy-predicted',
    },
    {
      type: 'inventory.drop',
      name: '处理丢弃物品',
      toArguments: (p) => [p.id],
      scope: 'player',
      onlinePolicy: 'legacy-request',
    },
    {
      type: 'equipment.use',
      name: '使用装备槽物品',
      toArguments: (p) => [p.slot],
      scope: 'player',
      onlinePolicy: 'legacy-predicted',
    },
    {
      type: 'equipment.page',
      name: '切换装备页',
      toArguments: (p) => [p.direction],
      scope: 'player',
      onlinePolicy: 'legacy-predicted',
    },
    {
      type: 'crafting.add',
      name: '添加到融合区',
      toArguments: (p) => [p.item],
      scope: 'player',
      onlinePolicy: 'legacy-predicted',
    },
    {
      type: 'crafting.remove',
      name: '从融合区移除',
      toArguments: (p) => [p.index],
      scope: 'player',
      onlinePolicy: 'legacy-predicted',
    },
    {
      type: 'crafting.execute',
      name: '执行融合',
      toArguments: () => [],
      scope: 'player',
      onlinePolicy: 'legacy-request',
    },
    {
      type: 'world.floor',
      name: '切换楼层',
      toArguments: (p) => [p.floor],
      scope: 'world',
      onlinePolicy: 'legacy-request',
    },
    {
      type: 'game.start',
      name: '启动游戏',
      toArguments: (p) => [p.save ?? null, p.custom ?? false, p.seed ?? null, p.profession ?? null],
      scope: 'world',
      onlinePolicy: 'local-only',
    },
    {
      type: 'editor.enter',
      name: '进入地图编辑器',
      toArguments: () => [],
      scope: 'ui',
      onlinePolicy: 'local-only',
    },
    {
      type: 'editor.undo',
      name: 'undoEditorAction',
      toArguments: () => [],
      scope: 'ui',
      onlinePolicy: 'local-only',
    },
    {
      type: 'editor.redo',
      name: 'redoEditorAction',
      toArguments: () => [],
      scope: 'ui',
      onlinePolicy: 'local-only',
    },
  ].map(Object.freeze),
);

/** Omitted actorId means local; supplied identity is selection, never proof of authority. */
function requireLocalActor(runtime, type, metadata) {
  if (metadata == null || !('actorId' in Object(metadata))) return;
  const actorId = metadata.actorId;
  const directory = runtime.players;
  const local = directory?.local ?? getLocalActor(runtime);
  if (directory) directory.require(actorId);
  else if (actorId !== local.id) throw new Error(`Unknown player: ${String(actorId)}`);
  if (actorId !== local.id) throw new Error(`Command ${type} only supports local player: ${local.id}`);
}

function toLength(value) {
  const number = Number(value);
  if (Number.isNaN(number) || number <= 0) return 0;
  if (number === Infinity) return Number.MAX_SAFE_INTEGER;
  return Math.min(Math.floor(number), Number.MAX_SAFE_INTEGER);
}

function waitArgumentsWithActor(runtime, args) {
  let sourceLength = 0;
  let capturedLength = false;
  let length = 0;
  return new Proxy(Object.create(null), {
    get(_target, property) {
      if (property === 'length') {
        if (!capturedLength) {
          sourceLength = toLength(args.length);
          length = Math.min(Math.max(2, sourceLength + 1), Number.MAX_SAFE_INTEGER);
          capturedLength = true;
        }
        return length;
      }
      if (typeof property !== 'string' || !/^(0|[1-9]\d*)$/.test(property)) return undefined;
      const index = Number(property);
      if (index >= length) return undefined;
      if (index === 0) return sourceLength === 0 ? false : args[0];
      if (index === 1) return getLocalActor(runtime);
      return args[index - 1];
    },
  });
}

export function installGameCommands(runtime) {
  const craftingOperations = Object.freeze({
    'crafting.add': 'addToFusion',
    'crafting.remove': 'removeFromFusion',
    'crafting.execute': 'executeFusion',
  });
  for (const { type, name, toArguments } of gameCommandDescriptors) {
    const implementation = runtime.read(name);
    if (name === '启动游戏') registerGameStartImplementation(runtime, implementation);
    const operation = craftingOperations[type];
    if (operation) registerLocalCraftingImplementation(runtime, operation, implementation);
    runtime.commands.register(type, (payload, command) => {
      requireLocalActor(runtime, type, command.metadata);
      const args = payload.args ?? toArguments(payload);
      if (name === '启动游戏') return startGameForRuntime(runtime, args, runtime.platform.window);
      if (type === 'player.wait')
        return implementation.apply(runtime.platform.window, waitArgumentsWithActor(runtime, args));
      if (operation && hasActorCraftingImplementation(runtime, operation) && hasLocalCraftingRules(runtime))
        return runLocalCraftingOperation(runtime, operation, ...Array.from(args));
      return implementation.apply(runtime.platform.window, args);
    });
    const entry = function (...args) {
      return runtime.commands.execute(type, { args }, { source: 'game' });
    };
    Object.defineProperty(entry, 'name', { value: name });
    runtime.write(name, entry);
  }
}
