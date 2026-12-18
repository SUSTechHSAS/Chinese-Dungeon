import { dirname, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startPlayableClient } from './play-client.mjs';

const clientRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const failure = (code) => Object.assign(new Error(code), { code });
const portValue = (value) => {
  if (!/^\d+$/.test(String(value))) throw failure('PLAYABLE_CLIENT_INVALID_PORT');
  const port = Number(value);
  if (!Number.isSafeInteger(port) || port < 1 || port > 65535) throw failure('PLAYABLE_CLIENT_INVALID_PORT');
  return port;
};

/** A replacement browser entry only: never starts or saves the existing game server. */
export function readClientOnlyArguments(args) {
  const options = { webPort: 4174, gamePort: 3000 };
  if (args.length === 1 && args[0] === '--help') return { help: true };
  const seen = new Set();
  for (let index = 0; index < args.length; index++) {
    const name = { '--web-port': 'webPort', '--game-port': 'gamePort' }[args[index]];
    if (!name || seen.has(name) || ++index >= args.length) throw failure('PLAYABLE_CLIENT_INVALID_ARGUMENTS');
    seen.add(name);
    options[name] = portValue(args[index]);
  }
  if (options.webPort === options.gamePort) throw failure('PLAYABLE_CLIENT_INVALID_PORT');
  return options;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const options = readClientOnlyArguments(process.argv.slice(2));
    if (options.help) {
      console.log('用法：node tools/play-client-only.mjs [--web-port 4174] [--game-port 3000]');
      console.log('仅启动修复客户端，不启动、重启或保存游戏服务器，不读取私有存档。');
    } else {
      const client = await startPlayableClient({
        root: clientRoot,
        port: options.webPort,
        host: '0.0.0.0',
        gamePort: options.gamePort,
        diagnostics: true,
      });
      console.log(`修复客户端入口：http://127.0.0.1:${client.port}/`);
      console.log(`请在游戏联机弹窗中填写服务器地址（局域网玩家使用服务器局域网 IP，端口 ${options.gamePort}）。`);
      console.log('先关闭同昵称的旧游戏页，再在新入口用原昵称连接；不要关闭原服务器。');
      console.log('本窗口不保存游戏。Q 回车或 Ctrl+C 仅关闭这个客户端入口。');
      let closing;
      let input;
      const close = () => {
        if (!closing) {
          input?.close();
          closing = client.close().catch((error) => {
            console.error('客户端入口关闭失败：' + (error.code ?? 'PLAYABLE_CLIENT_CLOSE_FAILED'));
            process.exitCode = 1;
          });
        }
        return closing;
      };
      process.once('SIGINT', close);
      process.once('SIGTERM', close);
      if (process.stdin.isTTY) {
        input = createInterface({ input: process.stdin, output: process.stdout });
        input.on('line', (line) => {
          if (line.trim().toUpperCase() === 'Q') void close();
          else console.log('仅客户端入口：Q 回车关闭；游戏保存请在原服务器窗口操作。');
        });
      }
    }
  } catch (error) {
    console.error('修复客户端启动失败：' + (error.code ?? 'PLAYABLE_CLIENT_START_FAILED'));
    process.exitCode = 1;
  }
}
