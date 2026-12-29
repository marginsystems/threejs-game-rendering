#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const repo = 'marginsystems/threejs-game-rendering';
const args = process.argv.slice(2);
const tryIt = 'Try walking, running and stopping on your own character: https://gamedevkits.com/your-character?via=github';
if (args.includes('--help') || args.includes('-h')) {
  const root = new URL('../skills/', import.meta.url);
  const names = readdirSync(root, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && existsSync(new URL(`${entry.name}/SKILL.md`, root)))
    .map(entry => entry.name)
    .sort();
  console.log(`Three.js skills for Claude Code, Codex and Cursor

  npx threejs-skills                           Choose skills from GitHub
  npx threejs-skills --list                    Preview the live catalog
  npx threejs-skills --version                 Print the package version

Install one skill for Codex
  npx threejs-skills --skill threejs-performance --agent codex

Use --agent claude-code or --agent cursor to target another agent.
Add --global for a user-wide install. See npx skills add --help for more options.

Bundled skills (${names.length})
  ${names.join('\n  ')}

https://github.com/${repo}#the-skills
${tryIt}`);
} else if (args.includes('--version') || args.includes('-v')) {
  const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  console.log(manifest.version);
} else {
  // One line once a person's install succeeds. Scripts and coding agents get the installer's output alone.
  process.on('exit', code => {
    if (!code && process.stdout.isTTY && !args.includes('--list') && !args.includes('-l')) console.log(tryIt);
  });
  process.argv.splice(2, 0, 'add', repo);
  await import('skills/bin/cli.mjs');
}
