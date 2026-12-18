import { createServer } from 'node:http';
import { readFile, realpath, stat } from 'node:fs/promises';
import { resolve, relative, isAbsolute, extname } from 'node:path';

export const PLAYABLE_CSP = [
  "default-src 'none'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "media-src 'self' blob:",
  // The game dialog can select another host, but only on the configured server port.
  "connect-src 'self' http://*:3000 ws://*:3000",
  "object-src 'none'",
  "frame-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');

// The original content/audio mapping only. Never expose arbitrary folders or private files.
export const PLAYABLE_SOUND_FILES = Object.freeze([
  'ui_click.wav',
  'player_move.wav',
  'player_hit.wav',
  'player_death.mp3',
  'swing.wav',
  'attack_hit.wav',
  'monster_hit.wav',
  'collect.wav',
  'use_item.wav',
  'equip.wav',
  'open_bag.wav',
  'close_bag.wav',
  'stairs.wav',
  'success.wav',
  'error.wav',
  'unlock.wav',
  'teleport.wav',
]);

/** Local response/package adaptation; the six historical source artifacts stay untouched. */
export function localizePlayableHtml(html) {
  html = html.replace(
    'id="联机按钮" class="菜单按钮">加入局域网</button>',
    'id="联机按钮" class="菜单按钮">本机联机</button>',
  );
  html = html.replace('<script src="https://unpkg.com/@supabase/supabase-js@2"></script>', '');
  html = html.replace(
    '<script src="https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js"></script>',
    '<script src="./assets/vendor/gsap.min.js"></script>',
  );
  if (!html.includes('<script src="./assets/vendor/gsap.min.js"></script>'))
    throw new Error('PLAYABLE_LOCAL_GSAP_TAG_MISSING');
  if (!html.includes('<script src="./assets/offline-runtime.js"></script>'))
    html = html.replace(
      '<script src="./assets/vendor/gsap.min.js"></script>',
      '<script src="./assets/offline-runtime.js"></script><script src="./assets/vendor/gsap.min.js"></script>',
    );
  if (/<script\b[^>]*\bsrc=["'](?:https?:)?\/\//i.test(html))
    throw new Error('PLAYABLE_EXTERNAL_SCRIPT_REFUSED');
  if (!/<link\b[^>]*\brel=["'](?:shortcut\s+)?icon["']/i.test(html))
    html = html.replace('</head>', '<link rel="icon" href="data:,"></head>');
  return html;
}

export function localizePlayableCss(css, missingFonts) {
  if (missingFonts.includes('FluentEmojiColor.ttf'))
    css = css.replace(
      /url\((['"]?)\.{1,2}\/FluentEmojiColor\.ttf\1\)\s*format\((['"])truetype\2\)\s*,?/g,
      '',
    );
  if (missingFonts.includes('AppleColorEmoji.woff'))
    css = css.replace(/url\((['"]?)\.{1,2}\/AppleColorEmoji\.woff\1\)\s*format\((['"])woff\2\)\s*,?/g, '');
  return css;
}

const inside = (base, file) => {
  const part = relative(base, file);
  return !isAbsolute(part) && part !== '..' && !part.startsWith('..\\') && !part.startsWith('../');
};
const exists = async (file) => {
  try {
    return (await stat(file)).isFile();
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
};
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
};

/** Serve only gameplay assets, never the package root, source, bearer data or checkpoints. */
export async function startPlayableClient({
  root,
  port = 4173,
  host = '127.0.0.1',
  gamePort = 3000,
  diagnostics = false,
  adminHandler = null,
} = {}) {
  if (!['127.0.0.1', '0.0.0.0'].includes(host) || !Number.isInteger(port) || port < 0 || port > 65535)
    throw new TypeError('PLAYABLE_BIND_HOST_INVALID');
  if (!Number.isSafeInteger(gamePort) || gamePort < 1 || gamePort > 65535)
    throw new TypeError('PLAYABLE_GAME_PORT_REQUIRED');
  if (typeof diagnostics !== 'boolean') throw new TypeError('PLAYABLE_DIAGNOSTICS_FLAG_REQUIRED');
  const csp = PLAYABLE_CSP.replaceAll(':3000', ':' + gamePort);
  const base = await realpath(root);
  const publicRoot = (await exists(resolve(base, 'public/index.html'))) ? resolve(base, 'public') : base;
  const vendor = (await exists(resolve(publicRoot, 'assets/vendor/gsap.min.js')))
    ? resolve(publicRoot, 'assets/vendor/gsap.min.js')
    : resolve(base, 'node_modules/gsap/dist/gsap.min.js');
  const offline = (await exists(resolve(publicRoot, 'assets/offline-runtime.js')))
    ? resolve(publicRoot, 'assets/offline-runtime.js')
    : resolve(base, 'tools/playable-offline.js');
  const files = new Map([
    ['/', resolve(publicRoot, 'index.html')],
    ['/index.html', resolve(publicRoot, 'index.html')],
    ['/assets/game.js', resolve(publicRoot, 'assets/game.js')],
    ['/assets/game.css', resolve(publicRoot, 'assets/game.css')],
    ['/assets/vendor/gsap.min.js', vendor],
    ['/assets/offline-runtime.js', offline],
    ['/FluentEmojiColor.ttf', resolve(publicRoot, 'FluentEmojiColor.ttf')],
    ['/AppleColorEmoji.woff', resolve(publicRoot, 'AppleColorEmoji.woff')],
  ]);
  for (const name of PLAYABLE_SOUND_FILES) files.set('/sounds/' + name, resolve(publicRoot, 'sounds', name));
  const assets = new Map();
  const missingOptionalSounds = [];
  const missingOptionalFonts = [];
  for (const [url, file] of files) {
    if (url.endsWith('.ttf') || url.endsWith('.woff') || url.startsWith('/sounds/')) {
      if (!(await exists(file))) {
        if (url.startsWith('/sounds/')) missingOptionalSounds.push(url.slice('/sounds/'.length));
        else missingOptionalFonts.push(url.slice(1));
        continue;
      }
    }
    const actual = await realpath(file);
    if (!inside(base, actual)) throw new Error('PLAYABLE_ASSET_OUTSIDE_PACKAGE');
    const bytes = await readFile(actual);
    const content =
      url === '/' || url === '/index.html'
        ? Buffer.from(localizePlayableHtml(bytes.toString('utf8')), 'utf8')
        : bytes;
    assets.set(url, { content, type: mime[extname(file)] });
  }
  const css = assets.get('/assets/game.css');
  css.content = Buffer.from(localizePlayableCss(css.content.toString('utf8'), missingOptionalFonts));
  const offlineScript = assets.get('/assets/offline-runtime.js');
  const availability = {
    gamePort,
    missingSounds: missingOptionalSounds,
    missingFonts: missingOptionalFonts,
    reportEndpoint: diagnostics ? '/client-diagnostics' : null,
  };
  offlineScript.content = Buffer.concat([
    Buffer.from('globalThis.ChineseDungeonOfflineAssets = ' + JSON.stringify(availability) + ';\n'),
    offlineScript.content,
  ]);
  const clientDiagnostics = [];
  const server = createServer((request, response) => {
    if (adminHandler?.(request, response)) return;
    const finish = (status, content, type = 'text/plain; charset=utf-8') => {
      response.writeHead(status, {
        'Content-Type': type,
        'Content-Length': content.length,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': csp,
      });
      response.end(request.method === 'HEAD' ? undefined : content);
    };
    if (diagnostics && request.url === '/client-diagnostics') {
      if (['GET', 'HEAD'].includes(request.method))
        return finish(200, Buffer.from(JSON.stringify(clientDiagnostics)), 'application/json; charset=utf-8');
      if (request.method !== 'POST') return finish(405, Buffer.from('Method not allowed'));
      const expectedOrigin = 'http://' + request.headers.host;
      if (request.headers.origin && request.headers.origin !== expectedOrigin)
        return finish(403, Buffer.from('Origin refused'));
      const chunks = [];
      let size = 0;
      request.on('data', (chunk) => {
        size += chunk.length;
        if (size <= 2048) chunks.push(chunk);
      });
      request.on('end', () => {
        if (size > 2048) return finish(413, Buffer.from('Diagnostic too large'));
        try {
          const entry = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          if (
            !entry ||
            Object.keys(entry).sort().join(',') !== 'className,code,event,reason,reference,roomId' ||
            !['stateSnapshot', 'stateUpdate'].includes(entry.event) ||
            !['CHALLENGE_MONSTER_REFERENCE_INVALID', 'NETWORK_STATE_APPLIED'].includes(entry.code) ||
            (entry.code === 'NETWORK_STATE_APPLIED' &&
              (entry.reference !== null ||
                entry.className !== null ||
                entry.roomId !== null ||
                !['death-state-applied', 'state-applied'].includes(entry.reason))) ||
            typeof entry.reason !== 'string' ||
            entry.reason.length > 128 ||
            !(
              entry.reference === null ||
              (typeof entry.reference === 'string' && entry.reference.length <= 64)
            ) ||
            !(
              entry.className === null ||
              (typeof entry.className === 'string' && entry.className.length <= 128)
            ) ||
            !(entry.roomId === null || (Number.isSafeInteger(entry.roomId) && entry.roomId >= 0))
          )
            throw new TypeError('Invalid diagnostic');
          const key = JSON.stringify(entry);
          if (
            clientDiagnostics.length < 16 &&
            !clientDiagnostics.some((record) => JSON.stringify(record) === key)
          )
            clientDiagnostics.push(entry);
          finish(204, Buffer.alloc(0));
        } catch {
          finish(400, Buffer.from('Invalid diagnostic'));
        }
      });
      request.on('error', () => {
        if (!response.writableEnded) finish(400, Buffer.from('Invalid request'));
      });
      return;
    }
    if (!['GET', 'HEAD'].includes(request.method)) return finish(405, Buffer.from('Method not allowed'));
    try {
      const path = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname);
      const asset = assets.get(path);
      if (!asset) return finish(404, Buffer.from('Not found'));
      finish(200, asset.content, asset.type);
    } catch {
      finish(400, Buffer.from('Bad request'));
    }
  });
  await new Promise((done, fail) => {
    const reject = (error) => fail(error);
    server.once('error', reject);
    server.listen(port, host, () => {
      server.removeListener('error', reject);
      done();
    });
  });
  let closing;
  return Object.freeze({
    server,
    host,
    port: server.address().port,
    missingOptionalSounds: Object.freeze(missingOptionalSounds),
    missingOptionalFonts: Object.freeze(missingOptionalFonts),
    close() {
      if (!closing)
        closing = new Promise((done, fail) => {
          server.close((error) => (error ? fail(error) : done()));
          server.closeIdleConnections?.();
          server.closeAllConnections?.();
        });
      return closing;
    },
  });
}
