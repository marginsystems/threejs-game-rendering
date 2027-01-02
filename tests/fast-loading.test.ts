import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { after, test } from 'node:test'
import { Group, Mesh, Points, Sprite } from 'three'
import type { Texture, WebGLRenderer } from 'three'
import { cardDone, drawInGroups, paintedWords, release, sendPictures, shadersReady } from '../skills/threejs-fast-loading/assets/steady.ts'
import { checkProject, standOf } from '../skills/threejs-fast-loading/scripts/check-loading.ts'
import type { Finding } from '../skills/threejs-fast-loading/scripts/check-loading.ts'
import { heldBy, stopsIn } from '../skills/threejs-fast-loading/scripts/stops.ts'
import { cardBytes, readModel, sidesOf } from '../skills/threejs-fast-loading/scripts/pictures.ts'

const MB = 1048576

const bench = mkdtempSync(join(tmpdir(), 'fast-loading-'))
after(() => rmSync(bench, { recursive: true, force: true }))

function png(width: number, height: number, fill = 0): Buffer {
  const b = Buffer.alloc(8192, fill)
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b)
  b.writeUInt32BE(width, 16)
  b.writeUInt32BE(height, 20)
  return b
}

function webp(width: number, height: number): Buffer {
  const b = Buffer.alloc(64)
  b.write('RIFF', 0, 'latin1')
  b.write('WEBPVP8 ', 8, 'latin1')
  b.writeUInt16LE(width, 26)
  b.writeUInt16LE(height, 28)
  return b
}

function jpeg(width: number, height: number): Buffer {
  const b = Buffer.alloc(64)
  Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]).copy(b)
  Buffer.from([0xff, 0xc2, 0x00, 0x11, 0x08]).copy(b, 20)
  b.writeUInt16BE(height, 25)
  b.writeUInt16BE(width, 27)
  return b
}

function glb(...pictures: Buffer[]): Buffer {
  let at = 0
  const bufferViews = pictures.map((p) => {
    const view = { byteOffset: at, byteLength: p.length }
    at += p.length
    return view
  })
  const text = JSON.stringify({ bufferViews, images: pictures.map((_, i) => ({ bufferView: i, name: `skin ${i}` })) })
  const json = Buffer.from(text.padEnd(Math.ceil(text.length / 4) * 4))
  const head = Buffer.alloc(20)
  head.writeUInt32LE(0x46546c67, 0)
  head.writeUInt32LE(json.length, 12)
  return Buffer.concat([head, json, Buffer.alloc(8), ...pictures])
}

function project(files: Record<string, string | Buffer>): string {
  const root = mkdtempSync(join(bench, 'project-'))
  for (const [path, data] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), data)
  }
  return root
}

const found = (files: Record<string, string | Buffer>): Finding[] => checkProject(project(files)).findings
const rules = (files: Record<string, string | Buffer>): string[] => [...new Set(found(files).map((f) => f.rule))].sort()

const CAREFUL = `
const renderer = new WebGLRenderer()
await renderer.compileAsync(scene, camera)
for (const t of textures) { renderer.initTexture(t); t.image.close() }
const [a, b] = await Promise.all([new GLTFLoader().loadAsync('a.glb'), loadSound()])
lamp.intensity = 0
bar.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], 20000)
`

test('sizes are read from the head of each kind of picture', () => {
  assert.deepEqual(sidesOf(png(4096, 2048)), { width: 4096, height: 2048 })
  assert.deepEqual(sidesOf(webp(3072, 1024)), { width: 3072, height: 1024 })
  assert.deepEqual(sidesOf(jpeg(640, 480)), { width: 640, height: 480 })
  assert.equal(sidesOf(Buffer.alloc(64)), null)
  assert.equal(Math.round(cardBytes({ width: 4096, height: 4096 }) / MB), 85)
  assert.equal(Math.round(cardBytes({ width: 4096, height: 4096, packed: true }) / MB), 21)
  assert.deepEqual(readModel(glb(png(512, 256)))?.pictures.map((p) => p.sides), [{ width: 512, height: 256 }])
})

test('a careful game has nothing to answer for', () => {
  assert.deepEqual(rules({ 'src/main.ts': CAREFUL, 'public/wall.webp': webp(1024, 1024), 'src/style.css': '#loading .bar { animation: grow 20s linear } @keyframes grow { to { transform: scaleX(1) } }' }), [])
})

test('large pictures are found in files and inside models, and the largest count as problems', () => {
  const findings = found({ 'src/main.ts': CAREFUL, 'public/sky.webp': webp(4096, 2048), 'public/gun.glb': glb(webp(3072, 3072), webp(512, 512)) })
  assert.deepEqual(
    findings.map((f) => [f.rule, f.level, f.where]).sort(),
    [
      ['large-picture', 'look', 'public/gun.glb > skin 0'],
      ['large-picture', 'problem', 'public/sky.webp'],
    ],
  )
})

test('a picture inside two models is counted once, with what it costs', () => {
  const same = png(1024, 1024, 7)
  const twice = found({ 'src/main.ts': CAREFUL, 'public/a.glb': glb(same), 'public/b.glb': glb(same, png(1024, 1024, 8)) })
  assert.equal(twice.length, 1)
  assert.equal(twice[0].where, 'public/a.glb, public/b.glb')
  assert.match(twice[0].what, /5\.3 MB on the card for nothing/)
})

test('habits that freeze a loading screen are found in the source', () => {
  const careless = `
const renderer = new WebGLRenderer()
const city = await loader.loadAsync('city.glb')
const hero = await loader.loadAsync('hero.glb')
const gun = await loader.loadAsync('gun.glb')
const loader = new GLTFLoader()
headlight.visible = false
`
  assert.deepEqual(rules({ 'src/main.ts': careless, 'src/loading-bar.ts': 'bar.style.width = `${done}%`\n' }), [
    'bar-moved-by-script',
    'decoded-copies-kept',
    'light-switched-off',
    'one-after-another',
    'pictures-at-first-draw',
    'shaders-at-first-frame',
  ])
  const shader = { 'src/main.ts': `${CAREFUL}\nconst V = 'flat varying vec3 vInfo;'` }
  assert.deepEqual(rules(shader), ['flat-varying'])
  assert.deepEqual(rules({ ...shader, 'src/gl.ts': "gl.getExtension('WEBGL_provoking_vertex')" }), [])
})

test('a bar that grows by width is a problem, directly and through keyframes', () => {
  const css = (body: string): string[] => rules({ 'src/main.ts': CAREFUL, 'src/style.css': body })
  assert.deepEqual(css('#loading .bar i { transition: width .3s }'), ['bar-needs-the-page'])
  assert.deepEqual(css('.boot { animation: fill 2s } @keyframes fill { from { left: 0 } to { left: 50% } }'), ['bar-needs-the-page'])
  assert.deepEqual(css('.reload-button { transition: width .3s }'), [])
  assert.deepEqual(css('.boot-loader { transition: opacity 1s, transform 1s, filter 1s }'), [])
  assert.deepEqual(css('.boot { animation: fill 2s } @keyframes fill { to { transform: none } } @keyframes other { to { left: 0 } }'), [])
})

test('tests and shaders do not count, and the settings of a project do', () => {
  assert.deepEqual(rules({ 'src/main.ts': CAREFUL, 'src/a.test.ts': 'sunLight.visible = false', 'src/sun-glsl.ts': 'light.visible = true' }), [])
  const allow = JSON.stringify({ allow: { 'large-picture': ['public/sky.webp'] }, budget: { totalMB: 0.001 } })
  assert.deepEqual(rules({ 'src/main.ts': CAREFUL, 'public/sky.webp': webp(8192, 4096), 'public/a.bin': Buffer.alloc(4096), 'loading-check.json': allow }), ['total-size'])
})

const images = new WeakMap<object, object>()
const picture = (source: object, log: string[], name: string): Texture => {
  const image = images.get(source) ?? { close: () => log.push(`closed ${name}`) }
  images.set(source, image)
  return { source, image, name } as unknown as Texture
}

test('pictures go out in slices, and a decoded copy is let go with its last reader', async () => {
  const log: string[] = []
  let now = 0
  const shared = {}
  const textures = [picture(shared, log, 'wall'), picture({}, log, 'door'), picture(shared, log, 'wall again')]
  const renderer = { initTexture: (t: Texture) => void ((now += 8), log.push(`sent ${t.name}`)) }
  const shares: number[] = []
  await sendPictures(renderer, textures, {
    slice: 12,
    clock: () => now,
    wait: async () => void log.push('pause'),
    sent: (s) => shares.push(Number(s.toFixed(2))),
  })
  assert.deepEqual(log, ['sent wall', 'sent door', 'closed door', 'pause', 'sent wall again', 'closed wall'])
  assert.deepEqual(shares, [0.67, 1])
  assert.equal(release({ image: null } as unknown as Texture, []), false)
})

test('a picture two textures hold in sources of their own stays open until both are sent', () => {
  let closed = 0
  const image = { close: () => closed++ }
  const [one, two] = [{ source: {}, image }, { source: {}, image }] as unknown as Texture[]
  assert.equal(release(one, [two]), false)
  assert.equal(release(two, []), true)
  assert.equal(closed, 1)
})

test('waiting for shaders asks the oldest first and gives up on a browser that cannot say', async () => {
  const left = [2, 0]
  const asked: number[] = []
  const gl = {
    getExtension: (): object | null => ({}),
    getProgramParameter: (i: number) => (asked.push(i), left[i]-- <= 0),
  }
  const renderer = { getContext: () => gl, info: { programs: [{ program: 0 }, { program: 1 }] } } as unknown as WebGLRenderer
  const quick = { clock: () => 0, wait: async () => undefined }
  assert.equal(await shadersReady(renderer, quick), true)
  assert.deepEqual(asked, [0, 0, 0, 1])
  gl.getExtension = () => null
  assert.equal(await shadersReady(renderer, quick), false)
})

test('the first screen waits for the card, looks without blocking and cleans up', async () => {
  let left = 2
  let marks = 0
  const gl = {
    UNSIGNALED: 1,
    fenceSync: (): object | null => (marks++, {}),
    flush: () => undefined,
    getSyncParameter: () => (left-- > 0 ? 1 : 2),
    deleteSync: () => marks--,
  }
  const renderer = { getContext: () => gl } as unknown as WebGLRenderer
  const pauses: number[] = []
  const wait = async (ms: number): Promise<void> => void pauses.push(ms)
  assert.equal(await cardDone(renderer, { clock: () => 0, wait }), true)
  assert.equal(pauses.length, 3)
  let now = 0
  left = Infinity
  assert.equal(await cardDone(renderer, { clock: () => (now += 3000), wait }), false)
  assert.equal(marks, 0)
})

test('shaders that are asked for and never waited for are worth a look', () => {
  const hasty = CAREFUL.replace('await renderer.compileAsync(', 'renderer.compile(')
  assert.deepEqual(rules({ 'src/main.ts': hasty }), ['drawn-before-ready'])
  assert.deepEqual(rules({ 'src/main.ts': hasty, 'src/ready.ts': "gl.getExtension('KHR_parallel_shader_compile')" }), [])
})

test('the command reports through a link, and fails a build only when asked to', () => {
  const root = project({ 'src/main.ts': CAREFUL, 'public/sky.webp': webp(8192, 4096) })
  const link = join(mkdtempSync(join(bench, 'link-')), 'skill')
  symlinkSync(resolve(import.meta.dirname, '../skills/threejs-fast-loading'), link, 'junction')
  const run = (...more: string[]): { status: number | null; stdout: string } =>
    spawnSync(process.execPath, [join(link, 'scripts/check-loading.ts'), root, ...more], { encoding: 'utf8' })
  assert.match(run().stdout, /8192 x 4096/)
  assert.equal(run().status, 0)
  assert.equal(run('--strict').status, 1)
  const json = run('--json', '--strict')
  assert.equal(json.status, 1)
  assert.equal((JSON.parse(json.stdout) as Finding[])[0].rule, 'large-picture')
})

test('styles inside a component and a page count, with the right line', () => {
  const component = "<script>\nconst a = { transition: 'width 1s' }\n</script>\n<style scoped>\n.loading i { transition: width 1s }\n</style>\n"
  for (const name of ['Load.vue', 'Load.svelte', 'load.html']) {
    const [finding, ...more] = found({ 'src/main.ts': CAREFUL, [`src/${name}`]: component })
    assert.equal(finding.where, `src/${name}:5 .loading i`)
    assert.equal(more.length, 0)
  }
})

test('a folder that links to itself is read once', () => {
  const root = project({ 'src/main.ts': CAREFUL, 'public/sky.webp': webp(8192, 4096) })
  symlinkSync(join(root, 'public'), join(root, 'public/again'), 'junction')
  const { findings, assets } = checkProject(root)
  assert.equal(assets.length, 1)
  assert.equal(findings.length, 1)
})

test('a broken model is named and does not stop the rest', () => {
  const broken = glb(webp(64, 64))
  broken.fill(0x20, 20, 40)
  const findings = found({ 'src/main.ts': CAREFUL, 'public/a.glb': broken, 'public/sky.webp': webp(8192, 4096) })
  assert.deepEqual(findings.map((f) => [f.rule, f.where]).sort(), [
    ['large-picture', 'public/sky.webp'],
    ['unreadable-model', 'public/a.glb'],
  ])
})

test('folders inside each other count once, and tests at the root are left out', () => {
  const settings = JSON.stringify({ assets: ['public', 'public/models'], source: ['.'] })
  const root = project({ 'src/main.ts': CAREFUL, 'tests/helpers.ts': 'sunLight.visible = false', 'public/models/a.bin': Buffer.alloc(4096), 'loading-check.json': settings })
  const { findings, assets } = checkProject(root)
  assert.equal(assets.length, 1)
  assert.deepEqual(findings, [])
})

test('a bar is known by its name in any file, and other styles are left alone', () => {
  const of = (line: string): string[] => rules({ 'src/main.ts': `${CAREFUL}\n${line}` })
  assert.deepEqual(of('loadingBar.style.width = `${done}%`'), ['bar-moved-by-script'])
  assert.deepEqual(of('progress.style.width = `${done}%`'), ['bar-moved-by-script'])
  assert.deepEqual(of('ui.fill.style.transform = `scaleX(${health})`'), [])
  const fill = 'fill.style.transform = `scaleX(${done})`'
  assert.deepEqual(rules({ 'src/main.ts': CAREFUL, 'src/boss-health.ts': fill }), [])
  assert.deepEqual(rules({ 'src/main.ts': CAREFUL, 'src/load-progress.ts': fill }), ['bar-moved-by-script'])
  assert.deepEqual(of('crosshair.style.transform = `scale(${spread})`'), [])
  assert.deepEqual(of('sidebar.style.width = `${w}px`'), [])
})

test('the first picture is drawn in groups, each mesh once, and every layer comes back', async () => {
  let open = 0
  let most = 0
  let asked = 0
  const gl = {
    UNSIGNALED: 1,
    fenceSync: (): object => ((most = Math.max(most, ++open)), {}),
    flush: () => undefined,
    getSyncParameter: () => (++asked % 3 ? 1 : 2),
    deleteSync: () => open--,
  }
  const renderer = { getContext: () => gl } as unknown as WebGLRenderer
  const scene = new Group()
  const meshes = Array.from({ length: 50 }, (_, i) => {
    const mesh = i % 9 === 4 ? new Points() : i % 9 === 5 ? new Sprite() : new Mesh()
    mesh.layers.set(i % 3)
    scene.add(new Group().add(mesh))
    return mesh
  })
  const masks = (): number[] => meshes.map((m) => m.layers.mask)
  const before = masks()
  const shown: number[] = []
  const pace = { clock: () => 0, wait: async () => undefined }
  const all = await drawInGroups(renderer, scene, () => meshes.forEach((m, i) => void (m.layers.mask && shown.push(i))), pace)
  assert.equal(all, true)
  assert.deepEqual(shown, [...meshes.keys()])
  assert.deepEqual(masks(), before)
  assert.deepEqual([open, most], [0, 3])
  const lost = (): void => {
    throw Error('lost')
  }
  await assert.rejects(drawInGroups(renderer, scene, lost, pace), /lost/)
  assert.deepEqual(masks(), before)
})

test('a card that never answers does not hold the game, and the caller learns of it', async () => {
  const gl = { UNSIGNALED: 1, fenceSync: () => ({}), flush: () => undefined, getSyncParameter: () => 1, deleteSync: () => undefined }
  const scene = new Group()
  for (let i = 0; i < 90; i++) scene.add(new Mesh())
  let now = 0
  const pace = { clock: () => (now += 100), wait: async () => undefined }
  const all = await drawInGroups({ getContext: () => gl } as unknown as WebGLRenderer, scene, () => undefined, pace)
  assert.equal(all, false)
  assert.ok(scene.children.every((o) => o.layers.mask === 1))
})

test('a stop is split where the game becomes ready, and a picture that never came is told apart', () => {
  const span = { from: 0, ready: 1000, to: 4000 }
  assert.deepEqual(stopsIn([50, 100, 150, 700, 1400, 1450], span, 100), {
    during: [
      { at: 150, ms: 550 },
      { at: 700, ms: 300 },
    ],
    after: [{ at: 1000, ms: 400 }],
    end: 2550,
  })
  const smooth = Array.from({ length: 250 }, (_, i) => i * 16)
  assert.deepEqual(stopsIn(smooth, span, 100), { during: [], after: [], end: 16 })
})

test('a stop names who was busy, and does not blame anyone without work', () => {
  const stop = { at: 1000, ms: 500 }
  const long = [{ from: 900, ms: 550 }]
  assert.equal(heldBy(stop, long, []), 'the page busy')
  assert.equal(heldBy(stop, [], long), 'the graphics process busy')
  assert.equal(heldBy(stop, long, long), 'the graphics process and the page busy')
  const short = [
    { from: 1300, ms: 120 },
    { from: 1000, ms: 120 },
  ]
  assert.equal(heldBy(stop, short, []), 'the page busy')
  const nested = [
    { from: 1000, ms: 120 },
    { from: 1010, ms: 100 },
  ]
  assert.equal(heldBy(stop, nested, []), 'nobody busy for long, so perhaps nothing moved')
  assert.equal(heldBy(stop, [{ from: 0, ms: 900 }], []), 'nobody busy for long, so perhaps nothing moved')
})

test('words are on the page from the start, only fade, and one at a time is read out', (t) => {
  interface Part {
    offsetWidth: number
    textContent: string
    style: Record<string, string>
    hidden: string
    setAttribute(name: string, value: string): void
  }
  const made: Part[] = []
  const begun: string[] = []
  const part = (): Part => ({
    get offsetWidth() {
      begun.push(`${this.textContent} ${this.style.opacity}`)
      return 0
    },
    textContent: '',
    style: {},
    hidden: '',
    setAttribute(_, value) {
      this.hidden = value
    },
  })
  const before = globalThis.document
  Object.assign(globalThis, { document: { createElement: part } })
  t.after(() => Object.assign(globalThis, { document: before }))
  const named = new Map<string, string>()
  const host = { style: {}, append: (p: Part) => made.push(p), setAttribute: (k: string, v: string) => named.set(k, v) }
  const say = paintedWords(host as unknown as HTMLElement, ['Town', 'People', 'Town'])
  assert.equal(named.get('role'), 'status')
  assert.deepEqual(made.map((p) => p.textContent), ['Town', 'People'])
  assert.ok(made.every((p) => Number(p.style.opacity) > 0 && Number(p.style.opacity) * 255 < 0.6))
  for (const text of ['Town', 'Town', 'People', 'Failed']) {
    say(text)
    assert.deepEqual(made.filter((p) => p.style.opacity === '1').map((p) => p.textContent), [text])
    assert.deepEqual(made.filter((p) => p.hidden === 'false').map((p) => p.textContent), [text])
  }
  assert.equal(made.length, 3)
  assert.deepEqual(begun, ['Town 0.002', 'People 0.002', 'Failed 0.002'])
})

test('the report says which commit it read and how far that is behind', () => {
  const root = project({ 'src/main.ts': CAREFUL })
  assert.equal(standOf(root), null)
  const git = (...words: string[]): string => {
    const own = ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false']
    const { status, stdout, stderr } = spawnSync('git', ['-C', root, ...own, ...words], { encoding: 'utf8' })
    assert.equal(status, 0, stderr)
    return stdout.trim()
  }
  git('init', '-q')
  git('add', '.')
  git('commit', '-q', '-m', 'one')
  const old = git('rev-parse', '--short', 'HEAD')
  assert.match(standOf(root) ?? '', new RegExp(`^Read at ${old} from [0-9-]{10}\\.$`))
  git('commit', '-q', '--allow-empty', '-m', 'two')
  git('commit', '-q', '--allow-empty', '-m', 'three')
  git('update-ref', 'refs/remotes/origin/main', 'HEAD')
  assert.doesNotMatch(standOf(root) ?? '', /behind/)
  git('reset', '-q', '--hard', old)
  assert.match(standOf(root) ?? '', /2 commits behind origin\/main/)
})
