// Materialize a portable copy without installing a skill or running dependency hooks.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, renameSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const commit = '55513e46e0998af456953eefc95942ba53b1b90c';
const upstream = 'https://github.com/PabloMesquida/three-procedural-locomotion.git';
const [folder, localCheckout] = process.argv.slice(2);
if (!folder) throw Error('Usage: node prepare.mjs <new-folder> [upstream-checkout]');
const target = resolve(folder);
if (existsSync(target)) throw Error('Choose a new folder. Refusing to overwrite ' + target);
const git = (cwd, ...args) => execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8' }).trim();
const scratch = mkdtempSync(join(tmpdir(), 'human-source-'));
let staging;
try {
  git(scratch, 'init', '--quiet');
  git(scratch, 'fetch', '--depth=1', '--quiet', localCheckout ? resolve(localCheckout) : upstream, commit);
  if (git(scratch, 'rev-parse', 'FETCH_HEAD') !== commit) throw Error('Unexpected upstream revision');
  git(scratch, 'restore', '--source=' + commit, '--', 'src', 'LICENSE');
  mkdirSync(dirname(target), { recursive: true });
  staging = mkdtempSync(join(dirname(target), '.' + basename(target) + '-'));
  const assets = fileURLToPath(new URL('../assets/', import.meta.url));
  cpSync(assets, staging, { recursive: true });
  const vendor = join(staging, 'locomotion');
  mkdirSync(vendor);
  cpSync(join(scratch, 'src'), join(vendor, 'src'), { recursive: true });
  cpSync(join(scratch, 'LICENSE'), join(vendor, 'LICENSE'));
  renameSync(staging, target);
  staging = undefined;
  console.log('Prepared ' + target + ' with three-procedural-locomotion at ' + commit);
} finally {
  if (staging) rmSync(staging, { recursive: true, force: true });
  rmSync(scratch, { recursive: true, force: true });
}
