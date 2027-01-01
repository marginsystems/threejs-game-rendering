import assert from 'node:assert/strict'
import test from 'node:test'
import { ESLint } from 'eslint'

const LONG = '{ x: number; y: number; speed: number; lane: number }'
const eslint = new ESLint({ cwd: import.meta.dirname + '/..' })

const reports = async (code: string, rule: string): Promise<boolean> => {
  const [result] = await eslint.lintText(code, { filePath: import.meta.filename })
  assert.ok(result)
  assert.equal(result.fatalErrorCount, 0, JSON.stringify(result.messages))
  return result.messages.some((message) => message.ruleId === rule)
}

test('a long shape needs a name wherever it is written in place', async () => {
  for (const code of [
    `export let car: ${LONG}`,
    `export let cars: Map<string, ${LONG}>`,
    `export let cars: ${LONG}[]`,
    `export let car: ${LONG} | null`,
    `export let car: Readonly<${LONG}>`,
    `export const car = JSON.parse('{}') as ${LONG}`,
    `export const park = <T extends ${LONG}>(car: T): T => car`,
    `export type Cars = Record<string, ${LONG}>`,
    `export interface Race { leader: ${LONG} }`,
  ])
    assert.ok(await reports(code, 'no-restricted-syntax'), code)
})

test('a shape with a name or with few fields is fine', async () => {
  for (const code of [
    `export type Car = ${LONG}`,
    `export type Car = Readonly<${LONG}>`,
    `export type Seen = { kind: 'none' } | ${LONG}`,
    `export type Seen = { id: string } & ({ kind: 'none' } | ${LONG})`,
    'export interface Car { x: number; y: number; speed: number; lane: number }',
    'export let at: { x: number; y: number; z: number }[]',
  ])
    assert.ok(!(await reports(code, 'no-restricted-syntax')), code)
})

test('an import of types alone leaves nothing behind in the build', async () => {
  const rule = '@typescript-eslint/no-import-type-side-effects'
  assert.ok(await reports("import { type Scene } from 'three'\nexport let scene: Scene", rule))
  assert.ok(!(await reports("import type { Scene } from 'three'\nexport let scene: Scene", rule)))
})
