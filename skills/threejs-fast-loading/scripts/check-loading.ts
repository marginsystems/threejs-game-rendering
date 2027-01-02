import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { basename, extname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { cardBytes, readModel, sidesOf } from './pictures.ts'

type Level = 'problem' | 'look'

export interface Finding {
  rule: string
  level: Level
  where: string
  what: string
  fix: string
}

interface Settings {
  assets: string[]
  source: string[]
  budget: { totalMB?: number; cardMB?: number }
  allow: Record<string, string[]>
}

interface Asset {
  path: string
  bytes: number
}

interface Text {
  path: string
  text: string
}

interface Habit {
  rule: string
  level: Level
  sign: RegExp
  unless?: RegExp
  never?: RegExp
  vague?: RegExp
  what: string
  fix: string
}

const MB = 1048576
const LARGE_SIDE = 2048
const HUGE_SIDE = 4096
const CARD_MB = 1024
const PAGE_KB = 200
const PHOTO_MB = 1
const MODEL_MB = 5
const TWIN_MB = 1
const PICTURES = new Set(['.png', '.jpg', '.jpeg', '.webp', '.avif', '.ktx2', '.hdr'])
const PLAIN = new Set(['.wav', '.bmp', '.tga', '.tif', '.tiff', '.aiff'])
const CODE = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.mts', '.cts', '.cjs', '.vue', '.svelte'])
const SHEETS = new Set(['.css', '.scss'])
const PAGES = new Set(['.html', '.vue', '.svelte'])
const SKIP = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', '.next', 'out'])
const TEST = /(\.|\/)(test|spec)s?[./]|(^|\/)(tests?|lab|__tests__)\//
const LOADING = /(?<!re|up|down|off|pay|[A-Za-z]Re|Up|Down)load|splash|\bboot|progress|spinner/i
const COSTLY = /\b(width|height|left|right|top|bottom|margin|padding|box-shadow|background-position)\b/

const HABITS: Habit[] = [
  {
    rule: 'shaders-at-first-frame',
    level: 'problem',
    sign: /new (THREE\.)?WebGLRenderer\(/,
    unless: /\.compile(Async)?\(/,
    what: 'Nothing calls compile. Every shader is built in the first frame that draws it, one after another, and the page stands still.',
    fix: 'Call renderer.compile as soon as the objects exist, with the real render target bound, and draw each material once behind the cover.',
  },
  {
    rule: 'drawn-before-ready',
    level: 'look',
    sign: /\.compile\(/,
    unless: /compileAsync\(|KHR_parallel_shader_compile|COMPLETION_STATUS/,
    what: 'Shaders are asked for, but nothing looks whether they are built. The first draw then waits for its shader and every one asked for before it.',
    fix: 'Wait for compileAsync, or for shadersReady in assets/steady.ts, before anything is drawn. This includes small pictures drawn once while loading.',
  },
  {
    rule: 'pictures-at-first-draw',
    level: 'problem',
    sign: /(TextureLoader|GLTFLoader|ImageBitmapLoader)\(/,
    unless: /\.initTexture\(|uploadTexture|texSubImage/,
    what: 'Nothing calls initTexture. Pictures go to the graphics card when something first draws with them, in play.',
    fix: 'Send them behind the cover in time slices with renderer.initTexture. See assets/steady.ts.',
  },
  {
    rule: 'decoded-copies-kept',
    level: 'problem',
    sign: /createImageBitmap\(|(GLTFLoader|ImageBitmapLoader)\(/,
    unless: /\.close\(\)/,
    what: 'Decoded pictures are never closed. Each stays in memory at width x height x 4 bytes next to the one on the card.',
    fix: 'Close the ImageBitmap after the upload, once no waiting texture shares its source, and reload the page when a lost context comes back.',
  },
  {
    rule: 'flat-varying',
    level: 'problem',
    sign: /\bflat\s+(varying|in|out)\b/,
    unless: /WEBGL_provoking_vertex/,
    what: 'A flat varying makes the browser write a new index buffer for every draw on a Mac and use a geometry shader on Windows.',
    fix: 'Switch to the first vertex convention with WEBGL_provoking_vertex, after checking that all corners of a triangle agree.',
  },
  {
    rule: 'light-switched-off',
    level: 'look',
    sign: /\b\w*([lL]ight|[lL]amp)\w*\.visible\s*=(?!=)/,
    never: /glsl|shader|chunk/i,
    what: 'Hiding a light changes the number of lights, and with it every lit shader is built again.',
    fix: 'Keep the light and set its intensity to 0.',
  },
  {
    rule: 'card-asked',
    level: 'look',
    sign: /\.(getError|readPixels|readRenderTargetPixels|toDataURL|toBlob|getImageData)\(/,
    what: 'Waits until the graphics card has done everything before it. While it loads, that can be seconds.',
    fix: 'Keep it out of loading and of every frame, or read through a buffer and a fence.',
  },
  {
    rule: 'several-pmrem',
    level: 'look',
    sign: /new (THREE\.)?PMREMGenerator\(/,
    what: 'Each PMREMGenerator builds its own blur shader and waits for it.',
    fix: 'Share one for the whole game and use it while the files are still arriving.',
  },
  {
    rule: 'bar-moved-by-script',
    level: 'look',
    sign: /(\b\w*([lL]oad(ing|er)?|[pP]rogress|[sS]plash|[bB]oot)([A-Z_]\w*)?|\b(bar|fill))\.style\.(width|left|transform)\s*=/,
    vague: /^(bar|fill)\./,
    what: 'A script gives the loading picture each step. While the page is busy no step comes, so it stands still once the last one has played out.',
    fix: 'Let each step last until the next one, with a slow tail in element.animate or a transition of a second or more. loadingBar in assets/steady.ts does it.',
  },
]

const DEFAULTS: Settings = {
  assets: ['public', 'static', 'assets'],
  source: ['src', 'index.html'],
  budget: {},
  allow: {},
}

const mb = (bytes: number): string => `${(bytes / MB).toFixed(1)} MB`

function walk(path: string, root: string, found: Asset[] = [], been = new Set<string>()): Asset[] {
  if (!existsSync(path)) return found
  const real = realpathSync(path)
  if (been.has(real)) return found
  been.add(real)
  const stat = statSync(path)
  if (stat.isFile()) {
    found.push({ path: relative(root, path).split(sep).join('/'), bytes: stat.size })
    return found
  }
  for (const entry of readdirSync(path, { withFileTypes: true }))
    if (!SKIP.has(entry.name) && !entry.name.startsWith('.')) walk(join(path, entry.name), root, found, been)
  return found
}

function aboutPicture(where: string, sides: ReturnType<typeof sidesOf>, findings: Finding[]): number {
  if (!sides) return 0
  const long = Math.max(sides.width, sides.height)
  const bytes = cardBytes(sides)
  if (long > LARGE_SIDE && !sides.packed)
    findings.push({
      rule: 'large-picture',
      level: long >= HUGE_SIDE ? 'problem' : 'look',
      where,
      what: `${sides.width} x ${sides.height} takes ${mb(bytes)} on the graphics card, and most of a start goes into downloading and decoding pictures.`,
      fix: 'Halve it unless the camera gets that close. If it has to stay, start with a half-size copy and send the full one in tiles after the first screen.',
    })
  return bytes
}

function dataOf(path: string): Buffer | null {
  try {
    return readFileSync(path)
  } catch {
    return null
  }
}

function modelIn(data: Buffer): ReturnType<typeof readModel> {
  try {
    return readModel(data)
  } catch {
    return null
  }
}

function checkAssets(root: string, assets: Asset[], settings: Settings): Finding[] {
  const findings: Finding[] = []
  const twins = new Map<string, { bytes: number; card: number; places: string[] }>()
  let card = 0
  for (const { path, bytes } of assets) {
    const kind = extname(path).toLowerCase()
    if (PLAIN.has(kind) && bytes > 0.25 * MB)
      findings.push({
        rule: 'plain-format',
        level: 'problem',
        where: path,
        what: `${mb(bytes)} in a format without compression.`,
        fix: kind === '.wav' || kind === '.aiff' ? 'Ship Opus, AAC or MP3.' : 'Ship WebP, AVIF or KTX2.',
      })
    if (kind === '.png' && bytes > PHOTO_MB * MB)
      findings.push({
        rule: 'heavy-png',
        level: 'look',
        where: path,
        what: `${mb(bytes)} as PNG.`,
        fix: 'Photos and painted textures are several times smaller as WebP or AVIF. Keep PNG for exact data.',
      })
    const data = PICTURES.has(kind) || kind === '.glb' ? dataOf(join(root, path)) : null
    if (PICTURES.has(kind) && data) card += aboutPicture(path, sidesOf(data), findings)
    if (kind !== '.glb') continue
    const model = data && modelIn(data)
    if (!model) {
      findings.push({
        rule: 'unreadable-model',
        level: 'problem',
        where: path,
        what: 'This file is not a complete GLB, so nothing in it was checked.',
        fix: 'Export it again. A file that Git LFS did not download looks like this too.',
      })
      continue
    }
    for (const picture of model.pictures) {
      const own = aboutPicture(`${path} > ${picture.name}`, picture.sides, findings)
      card += own
      const twin = twins.get(picture.hash) ?? { bytes: picture.bytes, card: own, places: [] }
      twin.places.push(path)
      twins.set(picture.hash, twin)
    }
    const pictures = model.pictures.reduce((sum, p) => sum + p.bytes, 0)
    if (bytes > MODEL_MB * MB)
      findings.push({
        rule: 'heavy-model',
        level: 'look',
        where: path,
        what: `${mb(bytes)}: ${mb(pictures)} of pictures and ${mb(model.geometry)} of geometry${model.packed ? '' : ' that is not packed'}.`,
        fix:
          pictures > model.geometry
            ? 'Put half-size pictures inside and load the full ones after the first screen.'
            : 'Quantize the geometry or pack it with meshopt. Check first whether the host already sends .glb with gzip or brotli.',
      })
  }
  const shared = new Map<string, { count: number; bytes: number; card: number }>()
  for (const { bytes, card: own, places } of twins.values()) {
    if (places.length < 2) continue
    const key = [...new Set(places)].join(', ')
    const sum = shared.get(key) ?? { count: 0, bytes: 0, card: 0 }
    const spare = places.length - 1
    shared.set(key, { count: sum.count + 1, bytes: sum.bytes + bytes * spare, card: sum.card + own * spare })
  }
  for (const [where, sum] of shared)
    if (sum.card > TWIN_MB * MB)
      findings.push({
        rule: 'picture-twice',
        level: 'problem',
        where,
        what: `${sum.count === 1 ? 'The same picture is' : `The same ${sum.count} pictures are`} in there more than once: ${mb(sum.bytes)} to download and ${mb(sum.card)} on the card for nothing.`,
        fix: 'Keep it as one file, or share one texture Source between the models after loading.',
      })
  const most = settings.budget.cardMB ?? CARD_MB
  if (card > most * MB)
    findings.push({
      rule: 'card-memory',
      level: 'problem',
      where: 'all pictures together',
      what: `${mb(card)} on the graphics card if everything is loaded, more than ${most} MB. Computers with 8 GB begin to swap, which looks like stutter.`,
      fix: 'Halve what is never seen up close, compress to KTX2, or load by area.',
    })
  const total = assets.reduce((sum, a) => sum + a.bytes, 0)
  if (settings.budget.totalMB !== undefined && total > settings.budget.totalMB * MB)
    findings.push({
      rule: 'total-size',
      level: 'problem',
      where: 'all files together',
      what: `${mb(total)}, and ${settings.budget.totalMB} MB are allowed.`,
      fix: 'See the largest files below.',
    })
  return findings
}

const lineOf = (text: string, at: number): number => text.slice(0, at).split('\n').length

function checkSource(texts: Text[]): Finding[] {
  const findings: Finding[] = []
  const all = texts.map((t) => t.text).join('\n')
  for (const { rule, level, sign, unless, never, vague, what, fix } of HABITS) {
    if (unless?.test(all)) continue
    const hits = texts.flatMap(({ path, text }) => {
      if (never?.test(path)) return []
      return [...text.matchAll(new RegExp(sign, 'g'))]
        .filter((m) => !vague?.test(m[0]) || LOADING.test(basename(path)))
        .map((m) => `${path}:${lineOf(text, m.index)}`)
    })
    if (rule === 'several-pmrem' && hits.length < 2) continue
    if (hits.length > 0)
      findings.push({ rule, level, where: hits.slice(0, 4).join(', ') + (hits.length > 4 ? ` and ${hits.length - 4} more` : ''), what, fix })
  }
  for (const { path, text } of texts) {
    if (CODE.has(extname(path)) && text.length > PAGE_KB * 1024)
      findings.push({
        rule: 'data-in-the-script',
        level: 'problem',
        where: path,
        what: `${(text.length / 1024).toFixed(0)} KB of source go into the script that has to run before anything shows.`,
        fix: 'Move data into a file of its own and fetch it, or load the module with import().',
      })
    for (const m of text.matchAll(/(?:^|\n)((?:[ \t]*(?:const|let) [^\n]*= await [^\n]*(?:load|fetch)[^\n]*\n){3,})/gi))
      findings.push({
        rule: 'one-after-another',
        level: 'problem',
        where: `${path}:${lineOf(text, m.index + 1)}`,
        what: `${m[1].trim().split('\n').length} files are asked for one after another. Each waits for the one before.`,
        fix: 'Start them together and await Promise.all.',
      })
  }
  return findings
}

function rulesOf(css: string): { selector: string; body: string; at: number }[] {
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
    selector: m[1].trim(),
    body: m[2],
    at: m.index + m[1].length - m[1].trimStart().length,
  }))
}

function stylesOf({ path, text }: Text): Text {
  let end = 0
  let css = ''
  for (const m of text.matchAll(/(<style[^>]*>)([\s\S]*?)<\/style>/gi)) {
    const from = m.index + m[1].length
    css += text.slice(end, from).replace(/[^\n]/g, '') + m[2]
    end = from + m[2].length
  }
  return { path, text: css }
}

function checkStyles(texts: Text[]): Finding[] {
  const findings: Finding[] = []
  for (const { path, text } of texts) {
    const frames = new Map<string, string>()
    for (const m of text.matchAll(/@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*)/g)) frames.set(m[1], m[2])
    for (const { selector, body, at } of rulesOf(text)) {
      if (!LOADING.test(selector)) continue
      const moved = [...body.matchAll(/(?:transition|animation)(?:-property|-name)?\s*:\s*([^;}]+)/g)].map((m) => m[1]).join(' ')
      const named = [...frames].filter(([name]) => new RegExp(`\\b${name}\\b`).test(moved)).map(([, steps]) => steps)
      const bad = COSTLY.exec(moved)?.[0] ?? named.map((steps) => COSTLY.exec(steps.replace(/[\d.]+%|from|to/g, ''))?.[0]).find(Boolean)
      if (bad)
        findings.push({
          rule: 'bar-needs-the-page',
          level: 'problem',
          where: `${path}:${lineOf(text, at)} ${selector.split('\n').at(-1)?.trim() ?? ''}`,
          what: `The loading picture animates ${bad}. The page has to lay out or paint every step, so it freezes whenever the page is busy.`,
          fix: 'Animate only transform and opacity. A bar grows with scaleX from transform-origin left.',
        })
    }
  }
  return findings
}

function readSettings(root: string): Settings {
  const path = join(root, 'loading-check.json')
  if (!existsSync(path)) return DEFAULTS
  return { ...DEFAULTS, ...(JSON.parse(readFileSync(path, 'utf8')) as Partial<Settings>) }
}

export function checkProject(root: string): { findings: Finding[]; assets: Asset[] } {
  const settings = readSettings(root)
  const within = (folders: string[]): Asset[] => {
    const been = new Set<string>()
    return folders.flatMap((folder) => walk(join(root, folder), root, [], been))
  }
  const assets = within(settings.assets)
  const files = within(settings.source).filter((f) => !TEST.test(f.path))
  const read = (kinds: Set<string>): Text[] =>
    files.filter((f) => kinds.has(extname(f.path))).map((f) => ({ path: f.path, text: readFileSync(join(root, f.path), 'utf8') }))
  const allowed = ({ rule, where }: Finding): boolean => settings.allow[rule]?.some((a) => where.includes(a)) ?? false
  const styles = [...read(SHEETS), ...read(PAGES).map(stylesOf)]
  const findings = [...checkAssets(root, assets, settings), ...checkSource(read(CODE)), ...checkStyles(styles)]
  return { findings: findings.filter((f) => !allowed(f)), assets }
}

function git(root: string, ...words: string[]): string | null {
  const { status, stdout } = spawnSync('git', ['-C', root, ...words], { encoding: 'utf8' })
  return status === 0 ? stdout.trim() : null
}

export function standOf(root: string): string | null {
  const at = git(root, 'log', '-1', '--format=%h from %cs')
  if (!at) return null
  for (const branch of ['origin/HEAD', 'origin/main', 'origin/master']) {
    const behind = git(root, 'rev-list', '--count', `HEAD..${branch}`)
    if (behind === null) continue
    return Number(behind) > 0
      ? `Read at ${at}. That is ${behind} commits behind ${branch}, so some of this may be fixed there already.`
      : `Read at ${at}.`
  }
  return `Read at ${at}.`
}

function print(root: string): number {
  const stand = standOf(root)
  if (stand) console.log(stand)
  const { findings, assets } = checkProject(root)
  const names = [...new Set(findings.map((f) => f.rule))]
  const order = (rule: string): number => (findings.some((f) => f.rule === rule && f.level === 'problem') ? 0 : 1)
  for (const rule of names.sort((a, b) => order(a) - order(b))) {
    const own = findings.filter((f) => f.rule === rule)
    console.log(`\n${own.some((f) => f.level === 'problem') ? 'PROBLEM' : 'LOOK   '} ${rule} (${own.length})`)
    for (const f of own.slice(0, 6)) console.log(`  ${f.where}\n    ${f.what}`)
    if (own.length > 6) console.log(`  and ${own.length - 6} more`)
    console.log(`  Fix: ${own[0].fix}`)
  }
  const total = assets.reduce((sum, a) => sum + a.bytes, 0)
  console.log(`\n${assets.length} asset files, ${mb(total)}. The largest:`)
  for (const a of [...assets].sort((x, y) => y.bytes - x.bytes).slice(0, 8)) console.log(`  ${mb(a.bytes).padStart(9)}  ${a.path}`)
  const problems = findings.filter((f) => f.level === 'problem').length
  console.log(`\n${problems} problems, ${findings.length - problems} to look at. This reads files only. Measure a first visit before and after a fix.`)
  return problems
}

const problemsIn = (findings: Finding[]): number => findings.filter((f) => f.level === 'problem').length

function listed(root: string): number {
  const { findings } = checkProject(root)
  console.log(JSON.stringify(findings, null, 2))
  return problemsIn(findings)
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const root = resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) ?? '.')
  const problems = process.argv.includes('--json') ? listed(root) : print(root)
  if (problems > 0 && process.argv.includes('--strict')) process.exitCode = 1
}
