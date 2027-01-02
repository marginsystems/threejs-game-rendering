import { createHash } from 'node:crypto'

export interface Sides {
  width: number
  height: number
  packed?: boolean
}

export interface Inner {
  name: string
  bytes: number
  hash: string
  sides: Sides | null
}

export interface Model {
  pictures: Inner[]
  geometry: number
  packed: boolean
}

interface GlbView {
  byteOffset?: number
  byteLength: number
}

interface GlbDoc {
  bufferViews?: GlbView[]
  images?: { bufferView?: number; name?: string }[]
  extensionsUsed?: string[]
}

const GLB = 0x46546c67
const PACKERS = ['EXT_meshopt_compression', 'KHR_draco_mesh_compression']
const KTX = Buffer.from([0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb])

function webp(b: Buffer): Sides | null {
  const kind = b.toString('latin1', 12, 16)
  if (kind === 'VP8X') return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) }
  if (kind === 'VP8 ') return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff }
  if (kind !== 'VP8L') return null
  const bits = b.readUInt32LE(21)
  return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 }
}

function jpeg(b: Buffer): Sides | null {
  let at = 2
  while (at + 9 < b.length) {
    if (b[at] !== 0xff) return null
    const mark = b[at + 1]
    if (mark === 0xff) {
      at++
      continue
    }
    const frame = mark >= 0xc0 && mark <= 0xcf && mark !== 0xc4 && mark !== 0xc8 && mark !== 0xcc
    if (frame) return { width: b.readUInt16BE(at + 7), height: b.readUInt16BE(at + 5) }
    at += 2 + b.readUInt16BE(at + 2)
  }
  return null
}

function avif(b: Buffer): Sides | null {
  const at = b.indexOf('ispe', 0, 'latin1')
  return at > 0 && at + 16 <= b.length ? { width: b.readUInt32BE(at + 8), height: b.readUInt32BE(at + 12) } : null
}

function radiance(b: Buffer): Sides | null {
  const found = /-Y (\d+) \+X (\d+)/.exec(b.toString('latin1', 0, Math.min(b.length, 2048)))
  return found ? { width: Number(found[2]), height: Number(found[1]) } : null
}

export function sidesOf(b: Buffer): Sides | null {
  if (b.length < 30) return null
  if (b.readUInt32BE(0) === 0x89504e47) return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }
  if (b.readUInt16BE(0) === 0xffd8) return jpeg(b)
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return webp(b)
  if (b.toString('latin1', 4, 8) === 'ftyp') return avif(b)
  if (b.subarray(0, 8).equals(KTX)) return { width: b.readUInt32LE(20), height: b.readUInt32LE(24), packed: true }
  if (b.toString('latin1', 0, 2) === '#?') return radiance(b)
  return null
}

export function cardBytes({ width, height, packed }: Sides): number {
  return (width * height * (packed ? 1 : 4) * 4) / 3
}

export function readModel(b: Buffer): Model | null {
  if (b.length < 28 || b.readUInt32LE(0) !== GLB) return null
  const size = b.readUInt32LE(12)
  const doc = JSON.parse(b.toString('utf8', 20, 20 + size)) as GlbDoc
  const body = b.subarray(28 + size)
  const pictures = (doc.images ?? []).flatMap(({ bufferView, name }, i): Inner[] => {
    const view = bufferView === undefined ? undefined : doc.bufferViews?.[bufferView]
    if (!view) return []
    const from = view.byteOffset ?? 0
    const data = body.subarray(from, from + view.byteLength)
    const hash = createHash('sha256').update(data).digest('hex')
    return [{ name: name ?? `picture ${i}`, bytes: data.length, hash, sides: sidesOf(data) }]
  })
  return {
    pictures,
    geometry: body.length - pictures.reduce((sum, p) => sum + p.bytes, 0),
    packed: PACKERS.some((p) => doc.extensionsUsed?.includes(p)),
  }
}
