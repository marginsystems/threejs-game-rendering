#!/usr/bin/env node
process.argv.splice(2, 0, 'add', 'marginsystems/threejs-game-rendering');
await import('skills/bin/cli.mjs');
