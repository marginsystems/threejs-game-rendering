export type Probe = (x: number, z: number) => number
export type Band = readonly [from: number, full: number, until: number, gone: number]

export interface Terrain {
  size: number
  height: Probe
  forest: Probe
  clear?: Probe
  bare?: Probe
  seed?: number
  cells?: number
}

export interface Species {
  id: string
  density: number
  depth?: Band
  moisture?: Band
  canopy?: Band
  verge?: Band
  maxSlope?: number
  clump?: number
  clumpSize?: number
  scale?: readonly [number, number]
  fill?: boolean
  crown?: number
  trunk?: number
}

export interface Layer {
  name: string
  spacing: number
  species: readonly Species[]
  clearance?: number
  margin?: number
}

export interface Plant {
  id: string
  layer: string
  x: number
  y: number
  z: number
  scale: number
  yaw: number
  normal: readonly [number, number, number]
  phase: number
}

export interface Site {
  slope: number
  moisture: number
  depth: number
  verge: number
  canopy: number
}

export interface Area {
  x0: number
  z0: number
  x1: number
  z1: number
}

export interface Field {
  cells: number
  size: number
  data: Float32Array
}

export interface Planting {
  plants: Plant[]
  canopy: Field
  at(x: number, z: number): Site
  sow(layer: Layer, area: Area): Plant[]
}

const clamp = (x: number, low = 0, high = 1): number => (x < low ? low : x > high ? high : x)
const mix = (a: number, b: number, t: number): number => a + (b - a) * t

function smooth(low: number, high: number, x: number): number {
  const t = clamp((x - low) / (high - low))
  return t * t * (3 - 2 * t)
}

function hash(a: number, b = 0, c = 0): number {
  let h = Math.imul(c | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(a | 0, 0x27d4eb2d)
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

function saltOf(text: string): number {
  let h = 17
  for (let i = 0; i < text.length; i++) h = (Math.imul(h, 31) + text.charCodeAt(i)) | 0
  return h
}

function noise(x: number, y: number, seed: number): number {
  const i = Math.floor(x)
  const j = Math.floor(y)
  const u = smooth(0, 1, x - i)
  const v = smooth(0, 1, y - j)
  return mix(mix(hash(i, j, seed), hash(i + 1, j, seed), u), mix(hash(i, j + 1, seed), hash(i + 1, j + 1, seed), u), v)
}

const drift = (x: number, y: number, seed: number): number =>
  (noise(x, y, seed) * 2 + noise(x * 2.03 + 17.3, y * 2.03 - 9.1, seed + 1)) / 3

export const band = (x: number, b: Band | undefined): number =>
  b ? smooth(b[0], b[1], x) * (1 - smooth(b[2], b[3], x)) : 1

const field = (cells: number, size: number): Field => ({ cells, size, data: new Float32Array(cells * cells) })
const center = (f: Field, i: number): number => ((i + 0.5) / f.cells - 0.5) * f.size

export function sample(f: Field, x: number, z: number): number {
  const u = clamp((x / f.size + 0.5) * f.cells - 0.5, 0, f.cells - 1.001)
  const v = clamp((z / f.size + 0.5) * f.cells - 0.5, 0, f.cells - 1.001)
  const i = Math.floor(u)
  const j = Math.floor(v)
  const k = j * f.cells + i
  const d = f.data
  return mix(mix(d[k], d[k + 1], u - i), mix(d[k + f.cells], d[k + f.cells + 1], u - i), v - j)
}

function fill(f: Field, fn: (x: number, z: number, k: number) => number): Field {
  for (let j = 0; j < f.cells; j++)
    for (let i = 0; i < f.cells; i++) f.data[j * f.cells + i] = fn(center(f, i), center(f, j), j * f.cells + i)
  return f
}

function blur(f: Field, metres: number): Field {
  const n = f.cells
  const r = Math.max(1, Math.round((metres * n) / f.size / 1.7))
  const out = field(n, f.size)
  out.data.set(f.data)
  const tmp = new Float32Array(n * n)
  const pass = (src: Float32Array, dst: Float32Array, step: number, line: number): void => {
    for (let l = 0; l < n; l++) {
      const at = (i: number): number => src[l * line + clamp(i, 0, n - 1) * step]
      let sum = 0
      for (let i = -r; i <= r; i++) sum += at(i)
      for (let i = 0; i < n; i++) {
        dst[l * line + i * step] = sum / (2 * r + 1)
        sum += at(i + r + 1) - at(i - r)
      }
    }
  }
  for (let k = 0; k < 3; k++) {
    pass(out.data, tmp, 1, n)
    pass(tmp, out.data, n, 1)
  }
  return out
}

function distance(f: Field, inside: boolean): Float32Array {
  const n = f.cells
  const d = Float32Array.from(f.data, (v) => (v > 0.5 === inside ? 0 : 1e9))
  const relax = (k: number, i: number, j: number, w: number): void => {
    if (i >= 0 && j >= 0 && i < n && j < n) d[k] = Math.min(d[k], d[j * n + i] + w)
  }
  for (const s of [1, -1])
    for (let b = 0; b < n; b++)
      for (let a = 0; a < n; a++) {
        const i = s > 0 ? a : n - 1 - a
        const j = s > 0 ? b : n - 1 - b
        const k = j * n + i
        relax(k, i - s, j, 1)
        relax(k, i, j - s, 1)
        relax(k, i - 1, j - s, Math.SQRT2)
        relax(k, i + 1, j - s, Math.SQRT2)
      }
  return d.map((v) => Math.min(1e4, (v * f.size) / n))
}

function signed(f: Field): Field {
  const outside = distance(f, true)
  const inside = distance(f, false)
  return { ...f, data: inside.map((v, k) => v - outside[k]) }
}

const SIDE = 16
let pattern: Float32Array | null = null

function points(): Float32Array {
  if (pattern) return pattern
  const count = SIDE * SIDE
  const xs = new Float32Array(count)
  const zs = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / SIDE)
    xs[i] = ((i % SIDE) + 0.5 + (row % 2) * 0.5 + (hash(i, 1, 5) - 0.5) * 0.5) / SIDE
    zs[i] = (row + 0.5 + (hash(i, 2, 5) - 0.5) * 0.5) / SIDE
  }
  const gap = (a: number, b: number): number => {
    const dx = Math.abs(xs[a] - xs[b])
    const dz = Math.abs(zs[a] - zs[b])
    return Math.min(dx, 1 - dx) ** 2 + Math.min(dz, 1 - dz) ** 2
  }
  const out = new Float32Array(count * 3)
  const near = new Float32Array(count).fill(Infinity)
  let pick = 0
  for (let rank = 0; rank < count; rank++) {
    out.set([xs[pick] % 1, zs[pick], (rank + 0.5) / count], rank * 3)
    near[pick] = -1
    let best = 0
    let far = -1
    for (let i = 0; i < count; i++) {
      if (near[i] < 0) continue
      near[i] = Math.min(near[i], gap(pick, i))
      if (near[i] > far) [best, far] = [i, near[i]]
    }
    pick = best
  }
  pattern = out
  return out
}

function score(s: Species, site: Site, x: number, z: number, salt: number): number {
  const limit = s.maxSlope ?? 38
  let f =
    band(site.depth, s.depth) *
    band(site.moisture, s.moisture) *
    band(site.canopy, s.canopy) *
    band(site.verge, s.verge) *
    (1 - smooth(limit - 10, limit, site.slope))
  if (f <= 0.001) return 0
  if (s.clump) {
    const size = s.clumpSize ?? 10
    const cut = mix(0.15, 0.62, s.clump)
    f *= smooth(cut - 0.08, cut + 0.08, drift(x / size, z / size, salt)) * mix(1, 1.8, s.clump)
  }
  return Math.min(1, f * s.density)
}

function choose(species: readonly Species[], w: number[], roll: number): number {
  let empty = 1
  let sum = 0
  species.forEach((s, i) => {
    if (s.fill) return
    empty *= 1 - w[i]
    sum += w[i] * w[i]
  })
  const taken = 1 - empty
  let t = roll
  let left = empty
  for (let i = 0; i < species.length; i++) {
    const share = species[i].fill ? w[i] * left : sum > 0 ? (w[i] * w[i] * taken) / sum : 0
    if (species[i].fill) left -= share
    t -= share
    if (t < 0) return i
  }
  return -1
}

export function plant(terrain: Terrain, layers: readonly Layer[]): Planting {
  const { size, height } = terrain
  const seed = terrain.seed ?? 1
  const n = terrain.cells ?? clamp(Math.round(size), 32, 512)
  const make = (fn: (x: number, z: number, k: number) => number): Field => fill(field(n, size), fn)
  const gradient = (x: number, z: number, e: number): [number, number] => [
    (height(x + e, z) - height(x - e, z)) / (2 * e),
    (height(x, z + e) - height(x, z - e)) / (2 * e),
  ]
  const e = Math.max(1, size / n)
  const ground = make(height)
  const slope = make((x, z) => (Math.atan(Math.hypot(...gradient(x, z, e))) * 180) / Math.PI)
  const broad = blur(ground, 14)
  const moisture = make((x, z, k) =>
    clamp(0.5 + (broad.data[k] - ground.data[k]) * 0.6 + (drift(x / 40, z / 40, seed + 3) - 0.5) * 0.8),
  )
  const bare = make((x, z) => clamp(terrain.bare?.(x, z) ?? 0))
  const forest = make((x, z, k) => clamp(terrain.forest(x, z)) * (1 - smooth(28, 40, slope.data[k])))
  const depth = signed(forest)
  const verge = signed(make((x, z) => clamp(terrain.clear?.(x, z) ?? 0)))
  let canopy = field(n, size)

  const at = (x: number, z: number): Site => {
    const wobble = (drift(x / 7, z / 7, seed + 5) - 0.5) * 6
    return {
      slope: sample(slope, x, z),
      moisture: sample(moisture, x, z),
      depth: sample(depth, x, z) + wobble,
      verge: wobble * 0.12 - sample(verge, x, z),
      canopy: sample(canopy, x, z),
    }
  }

  const CELL = 4
  const trunks = new Map<number, number[]>()
  const key = (i: number, j: number): number => (i + 32768) * 65536 + j + 32768
  const crowded = (x: number, z: number, gap: number): boolean => {
    const reach = Math.ceil((gap + 2) / CELL)
    const ci = Math.floor(x / CELL)
    const cj = Math.floor(z / CELL)
    for (let i = -reach; i <= reach; i++)
      for (let j = -reach; j <= reach; j++) {
        const list = trunks.get(key(ci + i, cj + j)) ?? []
        for (let t = 0; t < list.length; t += 3)
          if (Math.hypot(list[t] - x, list[t + 1] - z) < gap + list[t + 2]) return true
      }
    return false
  }

  const shade = (x: number, z: number, r: number): void => {
    const cell = (v: number): number => clamp(Math.floor((v / size + 0.5) * n), 0, n - 1)
    for (let j = cell(z - r); j <= cell(z + r); j++)
      for (let i = cell(x - r); i <= cell(x + r); i++) {
        const d = Math.hypot(center(canopy, i) - x, center(canopy, j) - z) / r
        const k = j * n + i
        canopy.data[k] = Math.min(1, canopy.data[k] + 0.9 * (1 - smooth(0.4, 1, d)))
      }
  }

  const grow = (layer: Layer, area: Area, fixed: boolean): Plant[] => {
    const p = points()
    const salt = saltOf(layer.name) + seed
    const salts = layer.species.map((s) => saltOf(s.id) + seed)
    const tile = SIDE * layer.spacing
    const margin = layer.margin ?? (fixed ? layer.spacing * 0.5 : 0)
    const out: Plant[] = []
    const w: number[] = []
    for (let tj = Math.floor(area.z0 / tile) - 1; tj * tile < area.z1 + tile; tj++)
      for (let ti = Math.floor(area.x0 / tile) - 1; ti * tile < area.x1 + tile; ti++) {
        const shift = hash(ti, tj, salt)
        for (let q = 0; q < p.length; q += 3) {
          const roll = (k: number): number => hash(ti * 7919 + q, tj * 31 + k, salt)
          const x = (ti + p[q]) * tile + (roll(0) - 0.5) * layer.spacing * 0.4
          const z = (tj + p[q + 1]) * tile + (roll(1) - 0.5) * layer.spacing * 0.4
          if (x < area.x0 || x >= area.x1 || z < area.z0 || z >= area.z1) continue
          if (Math.abs(x) > size / 2 || Math.abs(z) > size / 2) continue
          const site = at(x, z)
          const open = (1 - sample(bare, x, z)) * smooth(margin - 0.4, margin + 0.4, site.verge)
          if (open <= 0.01) continue
          layer.species.forEach((s, i) => (w[i] = open * score(s, site, x, z, salts[i])))
          const s = layer.species[choose(layer.species, w, (p[q + 2] + shift) % 1)]
          if (!s || (layer.clearance !== undefined && crowded(x, z, layer.clearance))) continue
          const [low, high] = s.scale ?? [0.8, 1.2]
          const scale = mix(low, high, roll(2)) * (fixed ? 1 : mix(0.6, 1, smooth(-0.2, 1.5, site.verge)))
          const [gx, gz] = gradient(x, z, 0.5)
          const l = Math.hypot(gx, 1, gz)
          out.push({
            id: s.id,
            layer: layer.name,
            x,
            y: height(x, z),
            z,
            scale,
            yaw: roll(3) * Math.PI * 2,
            normal: [-gx / l, 1 / l, -gz / l],
            phase: roll(4),
          })
          if (!fixed) continue
          if (s.crown) shade(x, z, s.crown * scale * 1.5)
          if (s.trunk) {
            const k = key(Math.floor(x / CELL), Math.floor(z / CELL))
            const list = trunks.get(k) ?? []
            list.push(x, z, s.trunk * scale)
            trunks.set(k, list)
          }
        }
      }
    return out
  }

  const h = size / 2
  const plants: Plant[] = []
  for (const layer of layers) {
    for (const one of grow(layer, { x0: -h, z0: -h, x1: h, z1: h }, true)) plants.push(one)
    if (layer.species.some((s) => s.crown)) canopy = blur(canopy, 3)
  }
  return { plants, canopy, at, sow: (layer, area) => grow(layer, area, false) }
}
