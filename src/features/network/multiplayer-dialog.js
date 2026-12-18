import { normalizeGameSetup, normalizePlayerCreation } from './game-setup.js';

/** The optional handshake profile is data, not a local character or a mutable room recipe. */
export function normalizeNetworkPlayerCreation(value) {
  if (value === null || value === undefined) return null;
  if (!value || typeof value !== 'object' || ![Object.prototype, null].includes(Object.getPrototypeOf(value)))
    throw Object.assign(new TypeError('INVALID_GAME_SETUP: expected a player creation record'), {
      code: 'INVALID_GAME_SETUP',
    });
  const fields = {};
  for (const key of Reflect.ownKeys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (
      !['profession', 'gameSetup'].includes(key) ||
      !descriptor?.enumerable ||
      !Object.hasOwn(descriptor, 'value')
    )
      throw Object.assign(new TypeError('INVALID_GAME_SETUP: unknown or executable creation field'), {
        code: 'INVALID_GAME_SETUP',
      });
    fields[key] = descriptor.value;
  }
  return Object.freeze({
    ...normalizePlayerCreation({ profession: fields.profession }),
    gameSetup: normalizeGameSetup(fields.gameSetup),
  });
}

/** Validate and submit the multiplayer connection form without touching DOM or runtime state. */
export function executeMultiplayerConnection({ name, url, playerCreation }, ports) {
  // A second click during the close animation must not replace the in-flight socket
  // or mutate the nickname/authentication context of the first attempt.
  if (ports.isConnecting?.()) return false;
  const fail = (message) => {
    ports.reportFormError?.(message);
    ports.notify(message, '错误');
    return false;
  };
  if (!name) {
    return fail('请输入玩家名称！');
  }
  if (!url) {
    return fail('请输入服务器地址！');
  }

  let creation;
  try {
    creation = normalizeNetworkPlayerCreation(playerCreation);
  } catch (error) {
    return fail(
      error.code === 'INVALID_PROFESSION'
        ? '请选择有效的冒险者职业！'
        : '开局设置无效，请检查地图、难度、种子及自定义规则。',
    );
  }

  const previousName = ports.getPlayerName?.();
  let accepted = false;
  try {
    ports.reportFormError?.('');
    ports.setPlayerName(name);
    if (creation === null) {
      // Keep the existing no-configuration call and its storage ordering for old clients.
      ports.storePlayerName(name);
      ports.storeServerUrl(url);
      accepted = ports.connect(url) === true;
    } else {
      accepted = ports.connect(url, creation) === true;
      if (accepted) {
        ports.storePlayerName(name);
        ports.storeServerUrl(url);
      }
    }
    // A rejected candidate must keep the configured form and its previous saved selection.
    if (!accepted) {
      if (creation !== null && previousName !== undefined) ports.setPlayerName(previousName);
      ports.reportFormError?.('连接没有建立，请检查服务器地址与开局设置后重试。');
      return false;
    }
  } catch (error) {
    if (!accepted && creation !== null && previousName !== undefined) ports.setPlayerName(previousName);
    return fail(`连接失败: ${error?.message ?? String(error)}`);
  }
  if (!ports.keepDialogUntilReady) ports.closeDialog();
  return true;
}
