import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { nextVersion, publishedVersions } from '../scripts/next-version.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const workflow = readFileSync(join(root, '.github/workflows/npm.yml'), 'utf8');

test('the package holds the skills, the kit and the installer, and no demos', () => {
  const [{ files }] = JSON.parse(execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
  const paths = files.map(file => file.path);
  assert.equal(paths.filter(path => /^skills\/[^/]+\/SKILL\.md$/.test(path)).length, 5);
  for (const path of ['bin/threejs-skills.js', 'src/index.js', 'blender/bake.py', 'KIT.md', 'README.md', 'LICENSE']) assert.ok(paths.includes(path), `${path} is missing`);
  assert.deepEqual(paths.filter(path => /^(docs|example|tests|scripts|\.github)\//.test(path)), []);
});

test('the command installs from GitHub and forwards its arguments', () => {
  const folder = mkdtempSync(join(tmpdir(), 'threejs-skills-'));
  try {
    mkdirSync(join(folder, 'bin'));
    mkdirSync(join(folder, 'node_modules/skills/bin'), { recursive: true });
    copyFileSync(join(root, manifest.bin['threejs-skills']), join(folder, 'bin/threejs-skills.js'));
    writeFileSync(join(folder, 'package.json'), '{"type":"module"}');
    writeFileSync(join(folder, 'node_modules/skills/bin/cli.mjs'), 'console.log(JSON.stringify(process.argv.slice(2)))');
    const output = execFileSync(process.execPath, [join(folder, 'bin/threejs-skills.js'), '--agent', 'codex', '-y'], { encoding: 'utf8' });
    assert.deepEqual(JSON.parse(output), ['add', 'marginsystems/threejs-game-rendering', '--agent', 'codex', '-y']);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test('both entry points resolve by the published name', () => {
  assert.equal(import.meta.resolve('threejs-skills'), new URL('../src/index.js', import.meta.url).href);
  assert.equal(import.meta.resolve('threejs-skills/motion'), new URL('../skills/threejs-character-animation/assets/motion/index.js', import.meta.url).href);
});

test('the next version is one patch above the highest published one', () => {
  assert.equal(nextVersion('0.1.0', ['0.1.0', '0.1.10', '0.1.9']), '0.1.11');
  assert.equal(nextVersion('0.2.0', ['0.1.0', '0.1.11']), '0.2.0');
  assert.equal(nextVersion('0.1.0', []), '0.1.0');
  assert.equal(nextVersion('0.1.0', ['0.1.3', '0.1.4-beta.1', '1.1.9']), '0.1.4');
});

test('a package that is not on npm yet has no versions, and an npm outage stops the release', async () => {
  assert.equal(await publishedVersions('threejs-skills', async () => new Response('', { status: 404 })), null);
  assert.deepEqual(await publishedVersions('threejs-skills', async () => Response.json({ versions: { '0.1.0': {} } })), ['0.1.0']);
  await assert.rejects(publishedVersions('threejs-skills', async () => new Response('', { status: 503 })), /503/);
});

test('every shipped folder starts a release', () => {
  for (const path of manifest.files) assert.match(workflow, new RegExp(`^      - "?${path.replace('.', '\\.')}(/\\*\\*)?"?$`, 'm'));
});
