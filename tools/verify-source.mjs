import assert from 'node:assert/strict';
import { builtinModules, createRequire } from 'node:module';
import { readFile, readdir, stat } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';
import postcss from 'postcss';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(resolve(root, 'package.json'));
const builtins = new Set(builtinModules.flatMap((name) => [name, 'node:' + name]));

async function files(directory) {
  const entries = await readdir(resolve(root, directory), { withFileTypes: true });
  const groups = await Promise.all(
    entries.map((entry) =>
      entry.isDirectory() ? files(directory + '/' + entry.name) : [directory + '/' + entry.name],
    ),
  );
  return groups.flat();
}

let scripts = 0;
let styles = 0;
for (const name of (await Promise.all(['src', 'server', 'tools'].map(files))).flat()) {
  if (name === 'server/native-worker.mjs') continue;
  const path = resolve(root, name);
  if (/\.(?:mjs|js)$/.test(name)) {
    const tree = parse(await readFile(path, 'utf8'), {
      ecmaVersion: 'latest',
      sourceType: 'module',
    });
    for (const statement of tree.body) {
      const imported = statement.source?.value;
      if (typeof imported !== 'string') continue;
      if (imported.startsWith('.'))
        assert.ok((await stat(resolve(dirname(path), imported))).isFile(), name + ': ' + imported);
      else if (!builtins.has(imported)) require.resolve(imported);
    }
    scripts++;
  } else if (name.endsWith('.css')) {
    postcss.parse(await readFile(path, 'utf8'), { from: path });
    styles++;
  }
}

const pkg = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'));
for (const [name, command] of Object.entries(pkg.scripts)) {
  for (const match of command.matchAll(/\b(?:node\s+(?:--[\w=-]+\s+)*)([^\s]+\.(?:mjs|js))\b/g)) {
    if (match[1].includes('*')) {
      const escaped = basename(match[1])
        .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
        .replace(/\*/g, '.*');
      const candidates = await readdir(resolve(root, dirname(match[1])));
      assert.ok(
        candidates.some((file) => new RegExp('^' + escaped + '$').test(file)),
        'Missing npm script: ' + name,
      );
    } else {
      assert.ok((await stat(resolve(root, match[1]))).isFile(), 'Missing npm script: ' + name);
    }
  }
}
console.log(`Verified ${scripts} JavaScript modules, ${styles} stylesheets and npm script paths.`);
