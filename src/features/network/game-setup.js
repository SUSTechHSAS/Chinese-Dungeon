import { createCustomGameSettings } from '../../state/defaults.js';
import { applyDifficultyPreset } from '../game/difficulty-presets.js';

/** Data-only admission shared by the lobby, server and native Worker. */
export const GAME_SETUP_CAPABILITY = 'game-setup-v1';
export const PROFESSIONS = Object.freeze(['战士', '法师', '忍者', '游侠', '甲兵', '死灵']);
export const GAME_GENERATORS = Object.freeze(['default', 'cave', 'maze']);
export const GAME_DIFFICULTIES = Object.freeze(['休闲', '标准', '挑战', '极限', '自定义']);

const field = (key, type, extra = {}) => Object.freeze({ key, label: key, type, ...extra });
export const CUSTOM_GAME_SETTINGS_FIELDS = Object.freeze([
  field('开启怪物等级', 'boolean'),
  field('开启药水增益怪物', 'boolean'),
  field('开启巡逻怪物', 'boolean'),
  field('开启红蓝砖块谜题', 'boolean'),
  field('开启Boss战', 'boolean'),
  field('天气系统', 'select', {
    values: Object.freeze(['关闭', '三层一次', '五层一次', '两层一次', '大概率随机', '低概率随机']),
  }),
  field('陷阱密度', 'select', { values: Object.freeze(['无', '稀少', '普通', '致命']) }),
  field('物品掉落率', 'number', { min: 0.5, max: 2, step: 0.1 }),
  field('地牢初始大小', 'number', { min: 50, max: 200, step: 10, integer: true }),
  field('初始房间数量', 'number', { min: 5, max: 30, step: 1, integer: true, mazeUnlimited: 999 }),
  field('洞穴开阔度', 'number', { min: 40, max: 65, step: 1 }),
  field('剔除死胡同', 'number', { min: 0, max: 1, step: 0.05 }),
  field('洞穴随机重生', 'boolean'),
  field('禁用传送菜单', 'boolean'),
  field('极限模式', 'boolean'),
  field('怪物强度系数', 'number', { min: 0.1, max: 5, step: 0.1 }),
  field('开启升级奖励', 'boolean'),
]);

const setupFields = ['version', 'generator', 'difficulty', 'settings', 'seed', 'dailyChallenge'];
const settingNames = CUSTOM_GAME_SETTINGS_FIELDS.map(({ key }) => key);
const failure = (code, detail) => Object.assign(new TypeError(`${code}: ${detail}`), { code });

/** Inspect descriptors before reading anything: no accessors, scripts or arbitrary subclasses. */
function readRecord(value, names, code) {
  if (!value || typeof value !== 'object' || ![Object.prototype, null].includes(Object.getPrototypeOf(value)))
    throw failure(code, 'expected a plain record');
  const result = {};
  for (const key of Reflect.ownKeys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (
      typeof key !== 'string' ||
      !names.includes(key) ||
      !descriptor?.enumerable ||
      !Object.hasOwn(descriptor, 'value')
    )
      throw failure(code, 'unknown or executable field');
    result[key] = descriptor.value;
  }
  return result;
}

export function normalizeProfession(value) {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string' || !PROFESSIONS.includes(value))
    throw failure('INVALID_PROFESSION', 'choose one of the six professions');
  return value;
}

/** Creation is a birth-only profile. It contains no attributes, items or client-chosen identity. */
export function normalizePlayerCreation(value = {}) {
  const record = readRecord(value, ['profession'], 'INVALID_PROFESSION');
  return Object.freeze({ profession: normalizeProfession(record.profession) });
}

export function createGameSetupSettings(difficulty = '标准') {
  if (!GAME_DIFFICULTIES.includes(difficulty)) throw failure('INVALID_GAME_SETUP', 'difficulty');
  const settings = createCustomGameSettings();
  applyDifficultyPreset(difficulty === '自定义' ? '标准' : difficulty, () => settings);
  return settings;
}

/** The server's Shanghai calendar day, independent of individual browsers' time zones. */
export function dailyChallengeSeed(now = new Date()) {
  const date = now instanceof Date ? now : new Date(now);
  if (!Number.isFinite(date.getTime())) throw failure('INVALID_GAME_SETUP', 'daily challenge date');
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const part = (type) => parts.find((entry) => entry.type === type).value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

/**
 * Only the first connection of a fresh room may submit this intent. The server supplies
 * dailySeed once; Workers/reconnects retain that resolved date instead of choosing a new day.
 * null is deliberately distinct from an explicitly configured standard game, for old clients.
 */
export function normalizeGameSetup(value, { dailySeed } = {}) {
  if (value === null || value === undefined) return null;
  const record = readRecord(value, setupFields, 'INVALID_GAME_SETUP');
  if (record.version !== 1) throw failure('INVALID_GAME_SETUP', 'version');
  const generator = Object.hasOwn(record, 'generator') ? record.generator : 'default';
  const difficulty = Object.hasOwn(record, 'difficulty') ? record.difficulty : '标准';
  const dailyChallenge = Object.hasOwn(record, 'dailyChallenge') ? record.dailyChallenge : false;
  if (!GAME_GENERATORS.includes(generator)) throw failure('INVALID_GAME_SETUP', 'generator');
  if (!GAME_DIFFICULTIES.includes(difficulty)) throw failure('INVALID_GAME_SETUP', 'difficulty');
  if (typeof dailyChallenge !== 'boolean') throw failure('INVALID_GAME_SETUP', 'dailyChallenge');
  let seed = Object.hasOwn(record, 'seed') ? record.seed : null;
  if (seed !== null && (typeof seed !== 'string' || seed.length > 128 || seed.includes('\0')))
    throw failure('INVALID_GAME_SETUP', 'seed');
  if (typeof seed === 'string') seed = seed.trim() || null;
  if (dailyChallenge && dailySeed !== undefined) {
    if (typeof dailySeed !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dailySeed))
      throw failure('INVALID_GAME_SETUP', 'dailySeed');
    seed = dailySeed;
  }
  if (dailyChallenge && seed !== null && !/^\d{4}-\d{2}-\d{2}$/.test(seed))
    throw failure('INVALID_GAME_SETUP', 'daily challenge seed');

  const settings = createGameSetupSettings(difficulty);
  const supplied = Object.hasOwn(record, 'settings')
    ? readRecord(record.settings, settingNames, 'INVALID_GAME_SETUP')
    : {};
  for (const { key, type, values, min, max, integer, mazeUnlimited } of CUSTOM_GAME_SETTINGS_FIELDS) {
    if (!Object.hasOwn(supplied, key)) continue;
    const amount = supplied[key];
    const unlimited = mazeUnlimited === amount && generator === 'maze';
    const valid =
      type === 'boolean'
        ? typeof amount === 'boolean'
        : type === 'select'
          ? values.includes(amount)
          : typeof amount === 'number' &&
            Number.isFinite(amount) &&
            (!integer || Number.isSafeInteger(amount)) &&
            (unlimited || (amount >= min && amount <= max));
    if (!valid) throw failure('INVALID_GAME_SETUP', key);
    // A named preset cannot be mislabeled while carrying easier/different custom rules.
    if (difficulty !== '自定义' && amount !== settings[key])
      throw failure('INVALID_GAME_SETUP', `${key} differs from the selected difficulty`);
    settings[key] = amount;
  }
  return Object.freeze({
    version: 1,
    generator,
    difficulty,
    settings: Object.freeze(settings),
    seed,
    dailyChallenge,
  });
}

/** Strict published shape; partial form intents are not authoritative room receipts. */
export function isGameSetup(value) {
  try {
    const normalized = normalizeGameSetup(value);
    return (
      normalized !== null &&
      Object.keys(value).length === setupFields.length &&
      Object.keys(value.settings).length === settingNames.length &&
      setupFields.every((key) =>
        key === 'settings'
          ? settingNames.every((name) => value.settings[name] === normalized.settings[name])
          : value[key] === normalized[key],
      ) &&
      (!value.dailyChallenge || value.seed !== null)
    );
  } catch {
    return false;
  }
}
