import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { PlaneGeometry, ShaderLib, Texture, Vector3 } from 'three'
import type { WebGLProgramParametersWithUniforms, WebGLRenderer } from 'three'
import {
  bendNormals,
  coverageAt,
  createFoliage,
  createWind,
  leafMips,
  leafTexture,
  measureLeaves,
} from '../skills/threejs-vegetation/assets/foliage.ts'
import { band, plant, sample } from '../skills/threejs-vegetation/assets/scatter.ts'
import type { Layer, Plant, Terrain } from '../skills/threejs-vegetation/assets/scatter.ts'

const skill = fileURLToPath(new URL('../skills/threejs-vegetation/', import.meta.url))

const terrain: Terrain = {
  size: 128,
  seed: 3,
  height: (x, z) => Math.sin(x / 20) + z * 0.02,
  forest: (_x, z) => (z < 0 ? 1 : 0),
  clear: (x) => (Math.abs(x) < 1.5 ? 1 : 0),
  bare: (x) => (x > 50 ? 1 : 0),
}
const layers: Layer[] = [
  {
    name: 'trees',
    spacing: 7,
    species: [{ id: 'oak', density: 0.8, depth: [0, 6, 900, 1000], crown: 5, trunk: 0.6 }],
  },
  {
    name: 'shrubs',
    spacing: 2.6,
    clearance: 1.2,
    species: [{ id: 'hazel', density: 0.6, depth: [-9, -3, 5, 14], trunk: 0.5 }],
  },
]
const grass: Layer = {
  name: 'grass',
  spacing: 0.6,
  clearance: 0,
  species: [
    { id: 'wood', density: 0.2, canopy: [0.4, 0.7, 2, 3] },
    { id: 'meadow', density: 1, canopy: [-1, -0.5, 0.2, 0.6], fill: true },
  ],
}
const wood = plant(terrain, layers)
const of = (id: string): Plant[] => wood.plants.filter((p) => p.id === id)

test('planting repeats for a seed and changes with another', () => {
  assert.deepEqual(plant(terrain, layers).plants, wood.plants)
  assert.notDeepEqual(plant({ ...terrain, seed: 4 }, layers).plants, wood.plants)
})

test('trees fill the wood and shrubs gather at its edge', () => {
  const trees = of('oak')
  assert.ok(trees.length > 60, `${trees.length} trees`)
  assert.ok(trees.every((p) => p.z < 4))
  const shrubs = of('hazel')
  assert.ok(shrubs.filter((p) => Math.abs(p.z) < 10).length > shrubs.length * 0.7)
  assert.ok(sample(wood.canopy, 25, -35) > 0.5)
  assert.ok(sample(wood.canopy, 25, 35) < 0.01)
})

test('nothing grows on paths, bare ground or steep slopes', () => {
  const all = [...wood.plants, ...wood.sow(grass, { x0: -10, z0: 20, x1: 64, z1: 30 })]
  assert.ok(all.every((p) => Math.abs(p.x) > 0.8 && p.x < 51))
  const steep = plant({ ...terrain, height: (x) => x * 1.5 }, layers)
  assert.equal(steep.plants.length, 0)
})

test('grass follows the canopy and chunks join without seams', () => {
  const open = wood.sow(grass, { x0: 10, z0: 30, x1: 30, z1: 50 })
  const shade = wood.sow(grass, { x0: 10, z0: -50, x1: 30, z1: -30 })
  assert.ok(open.length > 600, `${open.length}`)
  assert.ok(shade.length < open.length * 0.5)
  const halves = [
    ...wood.sow(grass, { x0: 10, z0: 30, x1: 20, z1: 50 }),
    ...wood.sow(grass, { x0: 20, z0: 30, x1: 30, z1: 50 }),
  ]
  assert.equal(halves.length, open.length)
})

test('clumping gathers one species into patches', () => {
  const pair = (clump: number): number => {
    const p = plant(terrain, [
      {
        name: 'pair',
        spacing: 2,
        species: ['a', 'b'].map((id) => ({ id, density: 0.7, clump, clumpSize: 20 })),
      },
    ]).plants
    let same = 0
    for (const a of p.slice(0, 300)) {
      let best = a
      let d = Infinity
      for (const b of p) {
        const e = Math.hypot(a.x - b.x, a.z - b.z)
        if (e > 0 && e < d) [best, d] = [b, e]
      }
      if (best.id === a.id) same++
    }
    return same
  }
  assert.ok(pair(0.9) > pair(0) + 40)
  assert.equal(band(5, [0, 2, 8, 10]), 1)
  assert.equal(band(11, [0, 2, 8, 10]), 0)
})

function leaves(n: number): Uint8Array {
  const px = new Uint8Array(n * n * 4)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = Math.floor(x / 12)
      const j = Math.floor(y / 12)
      const cx = (i + 0.3 + ((i * 7 + j * 3) % 5) / 10) * 12
      const cy = (j + 0.3 + ((i * 5 + j * 11) % 5) / 10) * 12
      const on = Math.hypot(x - cx, (y - cy) * 1.6) < 3 + ((i * 13 + j * 17) % 4)
      if (on) px.set([110, 160, 60, 255], (y * n + x) * 4)
    }
  return px
}

test('leaf color is measured on covered texels and calibrated', () => {
  const s = measureLeaves(leaves(64))
  assert.ok(s.luminance > 0.25 && s.luminance < 0.35)
  assert.ok(Math.abs(s.luminance * s.gain - 0.08) < 1e-9)
  assert.equal(measureLeaves(new Uint8Array(16)).gain, 1)
})

test('mips keep coverage and carry color under clear texels', () => {
  const mips = leafMips(leaves(128), 128, 128)
  assert.equal(mips.length, 8)
  const base = coverageAt(mips[0].data)
  for (const m of mips.slice(1, 4)) assert.ok(Math.abs(coverageAt(m.data) - base) < 0.08)
  assert.ok(Math.abs(measureLeaves(mips[2].data).luminance - measureLeaves(mips[0].data).luminance) < 0.02)
  const clear = mips[0].data.findIndex((v, i) => i % 4 === 3 && v === 0)
  assert.ok(mips[0].data[clear - 2] > 100)
  assert.equal(leafTexture(leaves(16), 16, 16).mipmaps.length, 5)
})

test('normals bend outward from the crown or toward the sky', () => {
  const g = new PlaneGeometry(2, 2, 2, 2).translate(0, 0, 1)
  bendNormals(g, 1)
  const n = g.getAttribute('normal')
  assert.ok(n.getX(0) < -0.3 && n.getY(0) > 0.3)
  bendNormals(g, 1, 1)
  assert.ok(g.getAttribute('normal').getY(0) > 0.99)
})

test('the foliage shader patches every insertion point in Three.js', () => {
  const wind = createWind(1, 0)
  wind.update(0.5, new Vector3(1, 2, 3))
  wind.set(2)
  assert.equal(wind.uniforms.fTime.value, 0.5)
  assert.deepEqual(wind.uniforms.fWind.value.toArray(), [1, 0, 2])
  const f = createFoliage({ map: new Texture(), wind, height: 8, toSun: new Vector3(0, 1, 1) })
  const run = (m: typeof f.material | typeof f.depth, lib: { vertexShader: string; fragmentShader: string }) => {
    const p = { uniforms: {}, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader }
    m.onBeforeCompile(p as WebGLProgramParametersWithUniforms, {} as WebGLRenderer)
    return p
  }
  const lit = run(f.material, ShaderLib.physical)
  assert.match(lit.fragmentShader, /#define RE_Direct RE_Direct_Foliage/)
  assert.match(lit.fragmentShader, /fThrough=max/)
  assert.match(lit.vertexShader, /fDeep=\(directionalShadowMatrix/)
  assert.ok('fTime' in lit.uniforms)
  assert.match(run(f.depth, ShaderLib.depth).vertexShader, /fGust/)
  assert.throws(() => run(f.material, { vertexShader: '', fragmentShader: '' }), /missing/)
  f.dispose()
})

test('every relative link in the vegetation skill resolves', () => {
  const slug = (h: string): string =>
    h
      .toLowerCase()
      .replace(/[^\w\s-]/g, '')
      .replaceAll(' ', '-')
  for (const file of ['SKILL.md', ...readdirSync(join(skill, 'references')).map((f) => `references/${f}`)]) {
    const path = join(skill, file)
    for (const [, target] of readFileSync(path, 'utf8').matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^https?:/.test(target)) continue
      const [to, anchor] = target.split('#')
      const full = to ? join(dirname(path), to) : path
      assert.ok(full.startsWith(skill) && existsSync(full), `${file}: ${target}`)
      if (anchor) {
        const heads = [...readFileSync(full, 'utf8').matchAll(/^#+ (.+)$/gm)].map((m) => slug(m[1]))
        assert.ok(heads.includes(anchor), `${file}: ${target}`)
      }
    }
  }
})
