import { constants } from 'node:fs';
import { lstat, mkdir, open, realpath, rename, unlink } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { createServer } from 'node:net';
import { homedir, networkInterfaces } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { performance } from 'node:perf_hooks';
import { startPlayableClient } from './play-client.mjs';
import { formatSaveFailure, startSaveManager } from '../server/save-manager.mjs';
import { nativeStartupPhaseLabel } from '../server/native-worker-room.mjs';
import { createAdminWebHandler } from '../server/admin-web.mjs';

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const runFile = promisify(execFile);
const failure = (code) => Object.assign(new Error(code), { code });
const inside = (base, file) => {
  const part = relative(base, file);
  return part === '' || (!isAbsolute(part) && part !== '..' && !part.startsWith('..' + sep));
};
const portValue = (value) => {
  const number = Number(value);
  if (!/^\d+$/.test(String(value)) || !Number.isInteger(number) || number < 1 || number > 65535)
    throw failure('PLAYABLE_INVALID_PORT');
  return number;
};

export function readPlayableArguments(args) {
  const result = {};
  for (let index = 0; index < args.length; index++) {
    const option = args[index];
    if (option === '--help' && args.length === 1) return { help: true };
    const name = {
      '--web-port': 'webPort',
      '--game-port': 'gamePort',
      '--data-dir': 'dataDirectory',
      '--map': 'customMapFile',
      '--map-room': 'customMapRoom',
      '--recover': 'recover',
    }[option];
    if (!name || Object.hasOwn(result, name) || ++index >= args.length)
      throw failure('PLAYABLE_INVALID_ARGUMENTS');
    result[name] = ['dataDirectory', 'customMapFile', 'customMapRoom'].includes(name)
      ? args[index]
      : portValue(args[index]);
  }
  if (result.customMapRoom !== undefined && result.customMapFile === undefined)
    throw failure('PLAYABLE_INVALID_ARGUMENTS');
  if (result.recover !== undefined && (result.recover > 3 || result.customMapFile !== undefined))
    throw failure('PLAYABLE_INVALID_ARGUMENTS');
  return result;
}

export function readPlayableCommand(line) {
  const input = line.trim();
  if (/^(s|save)$/i.test(input)) return { kind: 'save' };
  if (/^(q|quit)$/i.test(input)) return { kind: 'quit' };
  const match = /^(?:i|import)\s+(.+)$/i.exec(input);
  if (match) {
    let file = match[1].trim();
    if (file.startsWith('"') || file.startsWith("'")) {
      if (file.length < 3 || file.at(-1) !== file[0]) return { kind: 'invalid' };
      file = file.slice(1, -1);
    }
    if (!file.trim() || file.length > 4096 || /[\x00-\x1f]/.test(file)) return { kind: 'invalid' };
    return { kind: 'import', file };
  }
  return { kind: input ? 'invalid' : 'empty' };
}

async function prospectiveDirectory(directory) {
  let ancestor = directory;
  for (;;) {
    try {
      const canonical = await realpath(ancestor);
      if (!(await lstat(canonical)).isDirectory()) throw failure('PLAYABLE_INVALID_DATA_DIRECTORY');
      return resolve(canonical, relative(ancestor, directory));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      const parent = dirname(ancestor);
      if (parent === ancestor) throw error;
      ancestor = parent;
    }
  }
}

async function readPrivateJson(file, maximum = 4096) {
  try {
    const before = await lstat(file);
    if (!before.isFile() || before.isSymbolicLink() || before.size > maximum)
      throw failure('PLAYABLE_INVALID_PRIVATE_FILE');
    const handle = await open(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
    try {
      const current = await handle.stat();
      if (before.dev !== current.dev || before.ino !== current.ino || current.size > maximum)
        throw failure('PLAYABLE_PRIVATE_FILE_CHANGED');
      const bytes = await handle.readFile();
      if (bytes.length > maximum) throw failure('PLAYABLE_INVALID_PRIVATE_FILE');
      try {
        return JSON.parse(bytes.toString('utf8'));
      } catch {
        throw failure('PLAYABLE_INVALID_PRIVATE_JSON');
      }
    } finally {
      await handle.close();
    }
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

// A PID can belong to an unrelated process after an exit or reboot. Use the OS
// creation time, not the executable name: even another node.exe can reuse it.
export async function readLauncherProcessStartedAt(pid) {
  if (process.platform !== 'win32' || !Number.isSafeInteger(pid) || pid < 1) return null;
  try {
    const powershell = join(
      process.env.SystemRoot ?? 'C:\\Windows',
      'System32',
      'WindowsPowerShell',
      'v1.0',
      'powershell.exe',
    );
    const { stdout } = await runFile(
      powershell,
      [
        '-NoLogo',
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        `try { $launcherProcess = [System.Diagnostics.Process]::GetProcessById(${pid}); ([DateTimeOffset]$launcherProcess.StartTime.ToUniversalTime()).ToUnixTimeMilliseconds() } catch { exit 1 }`,
      ],
      { windowsHide: true, timeout: 5000, maxBuffer: 4096 },
    );
    const timestamp = Number(stdout.trim());
    return Number.isSafeInteger(timestamp) && timestamp > 0 ? timestamp : null;
  } catch {
    // An unavailable OS query is not evidence that an owner has exited.
    return null;
  }
}

async function acquireLauncherLease(directory) {
  if (process.platform !== 'win32') return async () => {};
  // The OS releases this named pipe on process exit, including forced exits.
  // It serializes stale-file recovery across new launchers without a second
  // persistent lock file that could itself become stale.
  const key = createHash('sha256')
    .update((await realpath(directory)).toLowerCase())
    .digest('hex');
  const lease = createServer((socket) => socket.destroy());
  await new Promise((resolveLease, reject) => {
    const onError = (error) => {
      reject(error.code === 'EADDRINUSE' ? failure('PLAYABLE_DATA_DIRECTORY_IN_USE') : error);
    };
    lease.once('error', onError);
    lease.listen('\\\\.\\pipe\\chinese-dungeon-launcher-' + key, () => {
      lease.off('error', onError);
      resolveLease();
    });
  });
  let closing;
  return () =>
    (closing ??= new Promise((resolveLease, reject) => {
      lease.close((error) => (error ? reject(error) : resolveLease()));
    }));
}

export async function acquireDataLock(
  directory,
  gamePort,
  log,
  { readProcessStartedAt = readLauncherProcessStartedAt } = {},
) {
  const releaseLease = await acquireLauncherLease(directory);
  const file = join(directory, 'launcher.lock');
  const nonce = randomUUID();
  let handle;
  try {
    // Node already has a stable process time origin. Avoid spawning PowerShell on every launch.
    const processStartedAt = Math.round(performance.timeOrigin);
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        handle = await open(file, 'wx', 0o600);
        break;
      } catch (error) {
        if (error.code !== 'EEXIST' || attempt !== 0) throw error;
        const previous = await readPrivateJson(file);
        const lockStat = await lstat(file);
        if (
          previous?.format !== 'chinese-dungeon-local-lock' ||
          !Number.isSafeInteger(previous.pid) ||
          previous.pid < 1 ||
          (previous.processStartedAt !== undefined &&
            previous.processStartedAt !== null &&
            (!Number.isSafeInteger(previous.processStartedAt) || previous.processStartedAt < 1))
        )
          throw failure('PLAYABLE_INVALID_DATA_LOCK');
        let alive = true;
        try {
          process.kill(previous.pid, 0);
        } catch (probe) {
          if (probe.code === 'ESRCH') alive = false;
        }
        if (alive) {
          const ownerStartedAt = await readProcessStartedAt(previous.pid);
          if (Number.isSafeInteger(ownerStartedAt) && ownerStartedAt > 0) {
            alive = Number.isSafeInteger(previous.processStartedAt)
              ? Math.abs(previous.processStartedAt - ownerStartedAt) <= 1000
              : ownerStartedAt <= lockStat.mtimeMs + 1000;
          }
        }
        if (alive) throw failure('PLAYABLE_DATA_DIRECTORY_IN_USE');
        // Do not move a different owner's lock if an older launcher changed it
        // during the OS query. New launchers are serialized by the pipe above.
        const current = await readPrivateJson(file);
        const currentStat = await lstat(file);
        if (
          current?.nonce !== previous.nonce ||
          current?.pid !== previous.pid ||
          ['dev', 'ino', 'size', 'mtimeMs', 'ctimeMs'].some((key) => currentStat[key] !== lockStat[key])
        )
          throw failure('PLAYABLE_DATA_DIRECTORY_IN_USE');
        await rename(file, join(directory, 'stale-launcher-' + randomUUID() + '.lock'));
        log('已保留上次异常退出或进程编号已被复用的锁记录，继续启动。');
      }
    }
    try {
      await handle.writeFile(
        JSON.stringify({
          format: 'chinese-dungeon-local-lock',
          pid: process.pid,
          nonce,
          gamePort,
          processStartedAt,
        }) + '\n',
      );
      await handle.sync();
    } finally {
      await handle.close();
    }
  } catch (error) {
    await releaseLease();
    throw error;
  }
  return async () => {
    try {
      const current = await readPrivateJson(file);
      if (current?.nonce === nonce && current.pid === process.pid) await unlink(file);
    } finally {
      await releaseLease();
    }
  };
}

/** One owner of both loopback services. No private data is exposed through HTTP. */
export async function startPlayableGame({
  root = packageRoot,
  webPort = 4173,
  gamePort = 3000,
  dataDirectory = null,
  customMapFile = null,
  customMapRoom = null,
  recover = null,
  log = console.log,
} = {}) {
  webPort = portValue(webPort);
  gamePort = portValue(gamePort);
  if (webPort === gamePort || typeof log !== 'function') throw failure('PLAYABLE_INVALID_PORTS');
  const base = await realpath(root);
  if (
    dataDirectory !== null &&
    (typeof dataDirectory !== 'string' ||
      !dataDirectory.trim() ||
      dataDirectory.length > 4096 ||
      dataDirectory.includes('\0'))
  )
    throw failure('PLAYABLE_INVALID_DATA_DIRECTORY');
  const requested = resolve(
    dataDirectory ??
      join(
        process.env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local'),
        'ChineseDungeon',
        'R110',
        'port-' + gamePort,
      ),
  );
  const prospective = await prospectiveDirectory(requested);
  if (inside(base, prospective)) throw failure('PLAYABLE_DATA_DIRECTORY_MUST_BE_PRIVATE');
  await mkdir(prospective, { recursive: true });
  const directory = await realpath(prospective);
  if (inside(base, directory)) throw failure('PLAYABLE_DATA_DIRECTORY_MUST_BE_PRIVATE');
  const releaseLock = await acquireDataLock(directory, gamePort, log);
  let manager,
    client,
    closing = null;
  try {
    manager = await startSaveManager({ directory, gamePort, log, customMapFile, customMapRoom, recover });
    client = await startPlayableClient({
      root: base,
      host: '0.0.0.0',
      port: webPort,
      gamePort,
      adminHandler: await createAdminWebHandler(manager),
    });
    log('可玩入口：http://127.0.0.1:' + client.port);
    const lanAddresses = new Set(
      Object.values(networkInterfaces())
        .flat()
        .filter((entry) => entry?.family === 'IPv4' && !entry.internal)
        .map((entry) => entry.address),
    );
    for (const address of lanAddresses) {
      log('局域网可玩入口：http://' + address + ':' + client.port);
      log('局域网联机地址：http://' + address + ':' + manager.game.port);
    }
    log('网页监听：0.0.0.0:' + client.port + '；服务器管理页仅限本机');
    log('服务器管理：http://127.0.0.1:' + client.port + '/server/');
    log('本机联机：http://127.0.0.1:' + manager.game.port + '（动画模式，默认350ms/回合，可在管理页调整）');
    log('游戏服务器监听：' + manager.game.host + ':' + manager.game.port);
    log('局域网玩家直接打开上述可玩入口，再选择本机联机，无需在自己的电脑运行客户端。');
    log('同名续玩已启用：退出／断线不删除角色，成功保存后重启可用原昵称继续，无需密码。');
    log('私有存档目录：' + directory);
    for (const map of manager.game.stats().customMaps)
      log('自制地图「' + map.title + '」联机地址：http://127.0.0.1:' + manager.game.port + map.namespace);
  } catch (error) {
    await Promise.allSettled([client?.close(), manager?.close({ saveOnClose: false })]);
    await releaseLock();
    throw error;
  }
  const close = ({ saveOnClose = true } = {}) => {
    if (closing) return closing;
    closing = (async () => {
      const result = await manager.close({ saveOnClose });
      if (!result.closed) {
        closing = null;
        return result;
      }
      await client.close();
      await releaseLock();
      return result;
    })();
    return closing;
  };
  return Object.freeze({
    client,
    get game() {
      return manager.game;
    },
    manager,
    dataDirectory: directory,
    save: manager.save,
    importCustomMap: manager.importCustomMap,
    close,
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  let running;
  try {
    const options = readPlayableArguments(process.argv.slice(2));
    if (options.help) {
      console.log(
        '用法：node tools/play-game.mjs [--web-port 4173] [--game-port 3000] [--data-dir 私有目录] [--map "地图.json" | --recover 1至3] [--map-room /custom]',
      );
    } else {
      running = await startPlayableGame(options);
      console.log('浏览器单机：普通/自定义模式，用游戏内“导出存档”保存。');
      console.log('服务器单人/双人：选择“本机联机”，以不同昵称连接上面的联机地址。');
      console.log('输入 I "地图JSON完整路径" 回车导入自制地图；按显示的独立房间地址联机。');
      console.log('输入 S 回车保存；Q 回车保存并退出。请勿直接关闭窗口。');
      console.log('有人在线时每 5 分钟尝试创建独立恢复点。异常退出后可用“恢复进度.cmd”从最近的恢复点创建副本。');
      const commands = createInterface({
        input: process.stdin,
        output: process.stdout,
        terminal: process.stdin.isTTY,
      });
      let finishing = false;
      const stop = async () => {
        if (finishing) return;
        finishing = true;
        try {
          const result = await running.close();
          if (!result.closed) {
            finishing = false;
            return;
          }
          commands.close();
          process.stdin.unref?.();
        } catch (error) {
          console.error('关闭失败：' + (error.code ?? 'PLAYABLE_CLOSE_FAILED'));
          finishing = false;
        }
      };
      process.on('SIGINT', () => {
        void stop();
      });
      process.on('SIGTERM', () => {
        void stop();
      });
      commands.on('line', (line) => {
        if (finishing) return;
        const command = readPlayableCommand(line);
        if (command.kind === 'quit') void stop();
        else if (command.kind === 'save')
          void running.save().catch((error) => console.error(formatSaveFailure(error.code)));
        else if (command.kind === 'import')
          void running
            .importCustomMap(command.file)
            .catch((error) =>
              console.error(
                '地图导入失败（' +
                  (error.code ?? 'CUSTOM_MAP_IMPORT_FAILED') +
                  '）；现有房间和存档未覆盖。请检查路径、JSON格式和游戏版本。',
              ),
            );
        else if (command.kind === 'invalid')
          console.log('请输入 I "地图JSON完整路径" 导入、S 保存，或 Q 保存并退出。');
      });
    }
  } catch (error) {
    console.error('启动失败：' + (error.code ?? 'PLAYABLE_START_FAILED'));
    if (error.code === 'PLAYABLE_DATA_DIRECTORY_IN_USE') {
      console.error('另一启动器仍持有这个存档目录，或暂时无法核实旧进程身份。未改动存档。');
      console.error('如旧游戏仍在运行，请使用它的入口；需要更换版本时，在旧窗口输入 Q 保存退出后重试。');
    } else if (error.code === 'RECOVERY_POINT_NOT_FOUND') {
      console.error('当前存档没有可用的自动恢复点。原存档未被覆盖，可用“启动游戏.cmd”读取手动存档。');
    } else if (error.code === 'EADDRINUSE') {
      console.error('未自动重建或覆盖存档。端口被占用时请关闭自己的旧启动器，或选择不同端口和数据目录。');
    } else {
      const phase = nativeStartupPhaseLabel(error.startupPhase);
      if (phase) console.error('启动失败时正在' + phase + '。存档未被自动重建或覆盖。');
      else console.error('存档未被自动重建或覆盖。请根据上方错误代码排查后重试。');
    }
    process.exitCode = 1;
  }
}
