import { build } from 'esbuild';
import { access, cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { localizePlayableCss, localizePlayableHtml, PLAYABLE_SOUND_FILES } from './play-client.mjs';

export const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export async function expandView(file = 'src/ui/index.template.html', ancestors = []) {
  const path = resolve(projectRoot, file);
  const inside = relative(resolve(projectRoot, 'src/ui'), path);
  if (isAbsolute(inside) || inside === '..' || inside.startsWith('..' + sep) || ancestors.includes(path))
    throw new Error('Invalid or circular view include: ' + file);
  const source = await readFile(path, 'utf8');
  const includes = [...source.matchAll(/<!-- @include (.*?) -->/g)];
  const fragments = await Promise.all(includes.map(([, name]) => expandView(name, [...ancestors, path])));
  let index = 0;
  return source.replace(/<!-- @include (.*?) -->/g, () => fragments[index++]);
}

async function optionalAsset(name, output) {
  const source = resolve(projectRoot, name);
  try {
    await access(source);
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
  const destination = resolve(output, name);
  await mkdir(dirname(destination), { recursive: true });
  await cp(source, destination);
  return true;
}

export async function buildProject() {
  const publicRoot = resolve(projectRoot, 'public');
  const assets = resolve(publicRoot, 'assets');
  const dist = resolve(projectRoot, 'dist');
  const html = localizePlayableHtml(await expandView());
  const styleFiles = (await readdir(resolve(projectRoot, 'src/styles')))
    .filter((name) => name.endsWith('.css'))
    .sort();
  const styles = await Promise.all(
    styleFiles.map((name) => readFile(resolve(projectRoot, 'src/styles', name), 'utf8')),
  );

  // Both folders contain only build output and are excluded from Git.
  await rm(publicRoot, { recursive: true, force: true });
  await mkdir(resolve(assets, 'vendor'), { recursive: true });
  const missingFonts = [];
  const missingSounds = [];
  for (const name of ['FluentEmojiColor.ttf', 'AppleColorEmoji.woff'])
    if (!(await optionalAsset(name, publicRoot))) missingFonts.push(name);
  for (const name of PLAYABLE_SOUND_FILES)
    if (!(await optionalAsset('sounds/' + name, publicRoot))) missingSounds.push(name);
  await writeFile(resolve(publicRoot, 'index.html'), html);
  await writeFile(resolve(assets, 'game.css'), localizePlayableCss(styles.join('\n') + '\n', missingFonts));
  const availability = { gamePort: 3000, missingFonts, missingSounds, reportEndpoint: null };
  await writeFile(
    resolve(assets, 'offline-runtime.js'),
    'globalThis.ChineseDungeonOfflineAssets ??= ' +
      JSON.stringify(availability) +
      ';\n' +
      (await readFile(resolve(projectRoot, 'tools/playable-offline.js'), 'utf8')),
  );
  await cp(resolve(projectRoot, 'node_modules/gsap/dist/gsap.min.js'), resolve(assets, 'vendor/gsap.min.js'));
  await build({
    entryPoints: [resolve(projectRoot, 'src/main.js')],
    outfile: resolve(assets, 'game.js'),
    bundle: true,
    platform: 'browser',
    format: 'iife',
    target: 'es2022',
    charset: 'utf8',
    keepNames: true,
    legalComments: 'eof',
    logLevel: 'warning',
  });
  await build({
    entryPoints: [resolve(projectRoot, 'server/native-worker-entry.mjs')],
    outfile: resolve(projectRoot, 'server/native-worker.mjs'),
    bundle: true,
    packages: 'external',
    platform: 'node',
    format: 'esm',
    target: 'node20',
    charset: 'utf8',
    keepNames: true,
    legalComments: 'eof',
    logLevel: 'warning',
  });

  // Preserve the ready-to-play files added by the upstream Major update.
  await cp(assets, resolve(projectRoot, 'assets'), { recursive: true });
  await writeFile(resolve(projectRoot, 'ChineseDungeon.html'), html);

  await rm(dist, { recursive: true, force: true });
  await cp(publicRoot, dist, { recursive: true });
  // Keep existing bookmarks at the Pages project path working with relative assets.
  await writeFile(resolve(dist, 'ChineseDungeon.html'), html);
  for (const name of [
    'ChineseDungeon-Viewer.html',
    'LevelManager.html',
    '自定义NPC演示.json',
    'screenshot.png',
    'LICENSE',
    'THIRD-PARTY-NOTICES.md',
  ])
    await cp(resolve(projectRoot, name), resolve(dist, name));
  await cp(resolve(projectRoot, 'licenses'), resolve(dist, 'licenses'), { recursive: true });
  await writeFile(resolve(dist, '.nojekyll'), '');
  console.log('Built browser assets, native worker and GitHub Pages site (dist/).');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await buildProject();
