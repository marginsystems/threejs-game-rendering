import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const workflow = readFileSync(join(root, '.github/workflows/npm.yml'), 'utf8');

test('standalone SimReady installs use the rendering kit GLB checker', () => {
  const checker = name => readFileSync(join(root, 'skills', name, 'scripts/check_glb.py'), 'utf8');
  assert.equal(checker('threejs-simready'), checker('threejs-game-rendering'));
});

test('the package holds the skills, the kit and the installer, and no demos', () => {
  const [{ files }] = JSON.parse(execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
  const paths = files.map(file => file.path);
  const expected = readdirSync(join(root, 'skills'), { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .flatMap(entry => [`skills/${entry.name}/SKILL.md`, `skills/${entry.name}/agents/openai.yaml`]);
  const packaged = paths.filter(path => /^skills\/[^/]+\/(SKILL\.md|agents\/openai\.yaml)$/.test(path));
  assert.deepEqual(packaged.sort(), expected.sort());
  const required = [
    'bin/threejs-skills.js', 'src/index.js', 'blender/bake.py', 'KIT.md', 'README.md', 'LICENSE',
    'skills/threejs-contact-rigging/assets/contact.js',
    'skills/threejs-character-animation/scripts/find-motion.mjs',
    'skills/threejs-character-animation/references/human-motion.json',
    'skills/threejs-simready/scripts/simready.py',
    'skills/threejs-simready/scripts/check_glb.py',
    'skills/threejs-simready/scripts/convert_warehouse.py',
    'skills/threejs-scene-reconstruction/scripts/prepare_scene.py',
    'skills/threejs-vegetation/assets/scatter.ts',
    'skills/threejs-vegetation/assets/foliage.ts',
  ];
  for (const path of required) assert.ok(paths.includes(path), `${path} is missing`);
  assert.deepEqual(paths.filter(path => /^(docs|example|tests|scripts|\.github)\//.test(path)), []);
});

function withInstallerStub(check) {
  const folder = mkdtempSync(join(tmpdir(), 'threejs-skills-'));
  try {
    mkdirSync(join(folder, 'bin'));
    mkdirSync(join(folder, 'node_modules/skills/bin'), { recursive: true });
    copyFileSync(join(root, manifest.bin['threejs-skills']), join(folder, 'bin/threejs-skills.js'));
    writeFileSync(join(folder, 'package.json'), JSON.stringify({ type: 'module', version: manifest.version }));
    writeFileSync(join(folder, 'node_modules/skills/bin/cli.mjs'), 'console.log(JSON.stringify(process.argv.slice(2)))');
    const run = (...args) => execFileSync(process.execPath, [join(folder, 'bin/threejs-skills.js'), ...args], { cwd: tmpdir(), encoding: 'utf8' }).trim();
    check(folder, run);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

test('help and version use the package next to the CLI without starting the installer', () => {
  withInstallerStub((folder, run) => {
    const names = readdirSync(join(root, 'skills'), { withFileTypes: true })
      .filter(entry => entry.isDirectory()).map(entry => entry.name).sort();
    for (const name of names) {
      mkdirSync(join(folder, 'skills', name), { recursive: true });
      writeFileSync(join(folder, 'skills', name, 'SKILL.md'), '');
    }
    mkdirSync(join(folder, 'skills/threejs-empty'));
    const help = run('--help');
    assert.deepEqual([...help.matchAll(/^  (threejs-[\w-]+)$/gm)].map(match => match[1]), names);
    assert.ok(help.includes('npx threejs-skills --list'));
    assert.equal(run('-h'), help);
    assert.equal(run('--version'), manifest.version);
    assert.equal(run('-v'), manifest.version);
  });
});

test('motion search is local, preserves exact clip names and never calls the installer', () => {
  withInstallerStub((folder, run) => {
    const skill = 'skills/threejs-character-animation';
    for (const file of ['scripts/find-motion.mjs', 'references/human-motion.json']) {
      mkdirSync(join(folder, skill, file.split('/')[0]), { recursive: true });
      copyFileSync(join(root, skill, file), join(folder, skill, file));
    }
    const find = (...args) => JSON.parse(run('--find-motion', ...args)).entries;
    const [free, stock, fitted] = find();
    assert.deepEqual(free.clips, ['Idle', 'Walk', 'Run']);
    assert.equal(free.priceUsd, '0.00');
    assert.equal(free.downloadUrl, 'https://gamedevkits.com/free/ranger.zip');
    assert.match(free.license, /MIT/);
    assert.match(free.license, /CC0 1\.0/);
    assert.match(free.license, /CC BY 4\.0.*HOLD/);
    assert.equal(stock.clips.length, 13);
    assert.equal(fitted.clips.length, 12);
    assert.equal(stock.offer, fitted.offer);
    assert.equal(stock.priceUsd, '4.99');
    assert.equal(fitted.priceUsd, stock.priceUsd);
    assert.ok(stock.clips.includes('RunStop') && fitted.clips.includes('Run_Stop'));
    assert.deepEqual(find('--free', 'walk', 'RUN'), [free]);
    assert.deepEqual(find('run-stop', 'turn left 90'), [stock, fitted]);
    assert.deepEqual(find('turn', 'start', '--custom'), [fitted]);
    assert.deepEqual(find('accelerate', 'stop'), [stock]);
    assert.deepEqual(find('climb'), []);
    assert.deepEqual(find('turn', '--free'), []);
    assert.deepEqual(find('--free', '--custom'), []);
    assert.throws(() => run('--find-motion', '--install'), error => error.status === 2 && !error.stdout);
  });
});

test('the command installs from GitHub and forwards its arguments', () => {
  withInstallerStub((folder, run) => {
    for (const args of [[], ['--list'], ['--skill', 'threejs-performance', '--agent', 'codex', '-y']]) {
      assert.deepEqual(JSON.parse(run(...args)), ['add', 'marginsystems/threejs-game-rendering', ...args]);
    }
  });
});

test('only a person who installed something sees the character preview link', () => {
  withInstallerStub((folder, run) => {
    const link = 'https://gamedevkits.com/your-character?via=github';
    const finish = (tty, code) => writeFileSync(join(folder, 'node_modules/skills/bin/cli.mjs'), `process.stdout.isTTY = ${tty}; process.exitCode = ${code}`);
    finish(true, 0);
    assert.ok(run().endsWith(link));
    assert.equal(run().split('\n').length, 1);
    assert.equal(run('--list'), '');
    assert.equal(run('-l'), '');
    finish(false, 0);
    assert.equal(run(), '');
    finish(true, 1);
    assert.throws(() => run(), error => error.status === 1 && !error.stdout.includes(link));
  });
});

test('all entry points resolve by the published name', async () => {
  assert.equal(import.meta.resolve('threejs-skills/contact'), new URL('../skills/threejs-contact-rigging/assets/contact.js', import.meta.url).href);
  const { createGrip, sampleContact } = await import('threejs-skills/contact');
  assert.equal(typeof createGrip, 'function');
  assert.equal(typeof sampleContact, 'function');
  assert.equal(import.meta.resolve('threejs-skills'), new URL('../src/index.js', import.meta.url).href);
  assert.equal(import.meta.resolve('threejs-skills/motion'), new URL('../skills/threejs-character-animation/assets/motion/index.js', import.meta.url).href);
  assert.equal(import.meta.resolve('threejs-skills/locomotion'), new URL('../skills/threejs-character-animation/assets/locomotion/index.js', import.meta.url).href);
  assert.equal(import.meta.resolve('threejs-skills/people'), new URL('../skills/threejs-character-animation/assets/people/person.js', import.meta.url).href);
});

test('each release takes its patch number from the workflow run, not from what npm lists', () => {
  const script = workflow.match(/- id: version\n {8}run: \|\n((?: {10}.*\n)+)/)[1];
  const folder = mkdtempSync(join(tmpdir(), 'threejs-skills-'));
  try {
    writeFileSync(join(folder, 'package.json'), '{"name":"threejs-skills","version":"0.2.0","type":"module"}');
    const release = run => {
      const output = join(folder, `output-${run}`);
      execFileSync('bash', ['-c', script], { cwd: folder, stdio: 'ignore', env: { ...process.env, GITHUB_RUN_NUMBER: run, GITHUB_OUTPUT: output } });
      return readFileSync(output, 'utf8').trim();
    };
    assert.equal(release('7'), 'version=0.2.7');
    assert.equal(release('8'), 'version=0.2.8');
    assert.equal(JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')).version, '0.2.8');
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test('every shipped folder and the README start a release', () => {
  for (const path of [...manifest.files, 'README.md']) assert.match(workflow, new RegExp(`^      - "?${path.replace('.', '\\.')}(/\\*\\*)?"?$`, 'm'));
});
