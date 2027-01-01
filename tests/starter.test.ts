import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'
import { copyChecks, newGame } from '../skills/threejs-strict-typescript/scripts/new-game.ts'

const inFolder = (run: (folder: string) => void): void => {
  const folder = mkdtempSync(join(tmpdir(), 'starter-'))
  try {
    run(folder)
  } finally {
    rmSync(folder, { recursive: true })
  }
}

test('a new game is a full copy of the starter with its own name', () => {
  inFolder((folder) => {
    const game = join(folder, 'Night Run')
    newGame(game)
    assert.match(readFileSync(join(game, 'package.json'), 'utf8'), /"name": "night-run"/)
    for (const file of ['AGENTS.md', '.gitignore', '.github/workflows/check.yml', 'eslint.config.ts', 'src/main.ts'])
      assert.ok(existsSync(join(game, file)), file)
    assert.ok(!existsSync(join(game, 'gitignore')))
    assert.throws(() => newGame(game), /not empty/)
  })
})

test('the command works where the skill is installed as a link', () => {
  inFolder((folder) => {
    const skill = join(folder, 'installed-skill')
    symlinkSync(resolve('skills/threejs-strict-typescript'), skill)
    const game = join(folder, 'run')
    const run = spawnSync(process.execPath, [join(skill, 'scripts/new-game.ts'), game], { encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr)
    assert.ok(existsSync(join(game, 'package.json')), 'no game was made')
  })
})

test('the scripts can be imported by a program with any arguments', () => {
  for (const file of ['scripts/new-game.ts', 'starter/tools/check-sources.ts', 'starter/tools/check-build.ts']) {
    const path = JSON.stringify(resolve('skills/threejs-strict-typescript', file))
    const run = spawnSync(process.execPath, ['-e', `import(${path})`, 'no-such-file'], { encoding: 'utf8' })
    assert.equal(run.status, 0, run.stderr)
    assert.equal(run.stdout, '')
  }
})

test('the tests of the starter game pass', () => {
  inFolder((folder) => {
    const game = join(folder, 'run')
    newGame(game)
    symlinkSync(resolve('node_modules'), join(game, 'node_modules'))
    const run = spawnSync(process.execPath, ['--test', 'test/**/*.test.ts'], { cwd: game, encoding: 'utf8' })
    assert.equal(run.status, 0, run.stdout)
  })
})

test('an existing game gets the same checks and keeps its size budget', () => {
  inFolder((folder) => {
    assert.throws(() => copyChecks(folder), /no package\.json/)
    writeFileSync(join(folder, 'package.json'), '{}')
    copyChecks(folder)
    const budget = join(folder, 'tools/build-budget.json')
    writeFileSync(budget, '{ "megabytes": 90 }')
    for (const file of copyChecks(folder)) assert.ok(existsSync(join(folder, file)), file)
    writeFileSync(join(folder, 'tsconfig.json'), '{}')
    assert.throws(() => copyChecks(folder), /its own tsconfig\.json/)
    assert.equal(readFileSync(join(folder, 'tsconfig.json'), 'utf8'), '{}')
    copyChecks(folder, true)
    assert.match(readFileSync(join(folder, 'tsconfig.json'), 'utf8'), /"strict": true/)
    assert.match(readFileSync(budget, 'utf8'), /90/)
  })
})
