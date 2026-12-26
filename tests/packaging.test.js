import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const readme = read('README.md');
const marketplace = JSON.parse(read('.claude-plugin/marketplace.json'));
const plugin = JSON.parse(read('.claude-plugin/plugin.json'));
const skills = readdirSync(new URL('skills/', root), { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name);

test('every skill has matching frontmatter and a README link', () => {
  assert.ok(skills.length >= 14);
  for (const skill of skills) {
    const frontmatter = read(`skills/${skill}/SKILL.md`).split('---')[1];
    assert.match(frontmatter, new RegExp(`^name: ${skill}$`, 'm'));
    assert.match(frontmatter, /^description: \S/m);
    assert.ok(readme.includes(`(skills/${skill}/SKILL.md)`), `${skill} is missing from the README`);
  }
});

test('README and package descriptions count the installed skills', () => {
  const { description } = JSON.parse(read('package.json'));
  assert.ok(description.startsWith(`${skills.length} Three.js `));
  assert.ok(plugin.description.includes(`with ${skills.length} skills`));
  assert.ok(readme.includes(`>${skills.length} open-source skills`));
  assert.ok(readme.includes(`>Browse all ${skills.length}<`));
});

test('the catalog lists each skill once and the agent guide routes to every skill', () => {
  const catalog = [...readme.matchAll(/^\| \[([^\]]+)\]\(skills\/([^/]+)\/SKILL\.md\)/gm)];
  for (const [, label, folder] of catalog) assert.equal(label, folder);
  assert.deepEqual(catalog.map(match => match[2]).sort(), skills.toSorted());
  const guide = read('AGENTS.md');
  for (const skill of skills) assert.ok(guide.includes(`(skills/${skill}/SKILL.md)`), skill);
});

test('README navigation and skill examples resolve', () => {
  const headings = new Set([...readme.matchAll(/^#{2,6} (.+)$/gm)]
    .map(([, title]) => title.toLowerCase().replaceAll(' ', '-')));
  const anchors = [...readme.matchAll(/(?:\]\(|href=")#([\w-]+)/g)];
  assert.ok(anchors.length > 0);
  for (const [, anchor] of anchors) assert.ok(headings.has(anchor), `Unknown section #${anchor}`);

  const selectors = [...readme.matchAll(/--skill (threejs-[\w-]+)/g)];
  assert.ok(selectors.length > 0);
  for (const [, name] of [...selectors, ...readme.matchAll(/\$(threejs-[\w-]+)/g)]) {
    assert.ok(skills.includes(name), `Unknown skill ${name}`);
  }
});

test('Mergestorm README links identify the campaign and each placement', () => {
  const placements = new Set();
  const links = [...readme.matchAll(/(?:\]\(|href=")(https:\/\/mergestorm\.ai[^)"\s]*)/g)]
    .map(([, target]) => new URL(target.replaceAll('&amp;', '&')));
  assert.ok(links.some(link => link.pathname === '/threejs-skills'));
  assert.ok(links.some(link => link.pathname === '/open-source'));
  for (const { searchParams: params, href } of links) {
    assert.equal(params.get('utm_source'), 'github', href);
    assert.equal(params.get('utm_medium'), 'readme', href);
    assert.equal(params.get('utm_campaign'), 'threejs_skills', href);
    const placement = params.get('utm_content');
    assert.ok(placement && !placements.has(placement), href);
    placements.add(placement);
  }
});

test('the Claude Code marketplace serves this repository as one plugin', () => {
  assert.equal(marketplace.plugins.length, 1);
  assert.equal(marketplace.plugins[0].name, plugin.name);
  assert.equal(marketplace.plugins[0].source, './');
  assert.equal(marketplace.plugins[0].description, plugin.description);
  assert.equal(plugin.version, undefined);
  assert.ok(readme.includes(`/plugin install ${plugin.name}@${marketplace.name}`));
});

test('local README links and images exist', () => {
  const targets = [...readme.matchAll(/(?:\]\(|src="|srcset=")([^)"#\s]+)/g)].map(match => match[1]).filter(target => !/^https?:/.test(target));
  assert.ok(targets.length > 10);
  for (const target of targets) assert.ok(existsSync(new URL(target, root)), `${target} does not exist`);
});
