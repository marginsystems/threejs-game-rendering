import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function nextVersion(base, published) {
  const [major, minor] = base.split('.');
  const patches = published
    .map(version => version.match(/^(\d+)\.(\d+)\.(\d+)$/))
    .filter(match => match && match[1] === major && match[2] === minor)
    .map(match => Number(match[3]));
  return `${major}.${minor}.${Math.max(-1, ...patches) + 1}`;
}

export async function publishedVersions(name, get = fetch) {
  const response = await get(`https://registry.npmjs.org/${name}`, { headers: { accept: 'application/vnd.npm.install-v1+json' } });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`npm answered ${response.status} for ${name}`);
  return Object.keys((await response.json()).versions);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { name, version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  const published = await publishedVersions(name);
  if (published) console.log(nextVersion(version, published));
  else console.error(`${name} is not on npm yet. Its owner publishes the first version by hand.`);
}
