import { createRequire } from 'node:module'
import { cpus } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import type * as Playwright from 'playwright-core'
import { heldBy, stopsIn } from './stops.ts'
import type { Stop } from './stops.ts'

interface Event {
  name: string
  ph: string
  ts: number
  dur?: number
  pid: number
  tid: number
  cat: string
  args?: { name?: string }
}

interface Landed {
  name: string
  bytes: number
  at: number
}

interface Seen {
  ready: number
  paint: number
  tasks: [number, number][]
}

const STILL_MS = 100
const QUIET = 0.2
const LOOKS = 30
const SWAPS = ['SkiaOutputSurfaceImplOnGpu::SwapBuffers', 'SkiaOutputSurfaceImplOnGpu::SwapBuffersInternal', 'Display::DrawAndSwap']
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    ready: { type: 'string' },
    mbit: { type: 'string', default: '50' },
    latency: { type: 'string', default: '100' },
    slower: { type: 'string', default: '1' },
    known: { type: 'boolean', default: false },
    size: { type: 'string', default: '1280x720' },
    patience: { type: 'string', default: '120' },
  },
})
const [url] = positionals
if (!url || !values.ready) {
  console.error(`node measure-loading.ts <url> --ready "<javascript that is true once the player can start>"
  [--mbit 50] [--latency 100] [--slower 4] [--known] [--size 1280x720]
  --slower  divides the speed of the page's processor
  --known   leaves the shaders as they are, like a later visit. Otherwise each one is new to the driver`)
  process.exit(1)
}

function spent(): { busy: number; all: number } {
  const times = cpus().map((c) => c.times)
  const all = times.reduce((sum, t) => sum + t.user + t.nice + t.sys + t.irq + t.idle, 0)
  return { busy: all - times.reduce((sum, t) => sum + t.idle, 0), all }
}

async function othersAtWork(): Promise<number> {
  let share = 1
  for (let i = 0; i < LOOKS && share > QUIET; i++) {
    const before = spent()
    await new Promise((next) => setTimeout(next, 1500))
    const after = spent()
    share = (after.busy - before.busy) / Math.max(1, after.all - before.all)
    if (i === 0 && share > QUIET) console.log(`Other programs use ${(share * 100).toFixed(0)}% of this computer. Waiting for a quiet moment.`)
  }
  return share
}

function browserFrom(...folders: string[]): typeof Playwright {
  for (const folder of folders)
    try {
      return createRequire(join(folder, 'here.js'))('playwright-core') as typeof Playwright
    } catch {
      continue
    }
  console.error('playwright-core is missing. Run this in the folder of your game: npm install --no-save playwright-core')
  process.exit(1)
}

function freshShaders(salt: number): void {
  const proto = WebGL2RenderingContext.prototype
  const plain = proto.shaderSource
  proto.shaderSource = function (shader, source) {
    const at = source.lastIndexOf('void main()')
    const open = at < 0 || source.includes('gl_Position') ? -1 : source.indexOf('{', at)
    const own = `${source.slice(0, open + 1)}if(gl_FragCoord.x<-${salt}.5)discard;${source.slice(open + 1)}`
    plain.call(this, shader, open > 0 ? own : source)
  }
}

function watch(ready: string): void {
  if (window.top !== window) return
  const tasks: [number, number][] = []
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) tasks.push([e.startTime, e.duration])
  }).observe({ type: 'longtask', buffered: true })
  const isReady = new Function(`try { return Boolean(${ready}) } catch { return false }`) as () => boolean
  const look = setInterval(() => {
    if (!isReady()) return
    clearInterval(look)
    const at = performance.now()
    performance.mark('loading-ready')
    const paint = performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0
    Object.assign(window, { loadingSeen: { ready: at, paint, tasks } satisfies Seen })
  }, 16)
}

const [width, height] = values.size.split('x').map(Number)
const { chromium } = browserFrom(process.cwd(), import.meta.dirname)
const others = await othersAtWork()
const browser = await chromium.launch({ channel: 'chrome', headless: false, args: ['--mute-audio', `--window-size=${width + 20},${height + 140}`] })
try {
  const page = await browser.newPage({ viewport: { width, height } })
  const wire = await page.context().newCDPSession(page)
  await wire.send('Network.enable')
  const speed = Number(values.mbit) * 125000
  await wire.send('Network.emulateNetworkConditions', { offline: false, latency: Number(values.latency), downloadThroughput: speed, uploadThroughput: speed })
  if (Number(values.slower) > 1) await wire.send('Emulation.setCPUThrottlingRate', { rate: Number(values.slower) })
  if (!values.known) await page.addInitScript(freshShaders, 1000 + Math.floor(Math.random() * 9e6))
  await page.addInitScript(watch, values.ready)
  const names = new Map<string, string>()
  const landed: Landed[] = []
  wire.on('Network.requestWillBeSent', ({ requestId, request }) => names.set(requestId, request.url))
  wire.on('Network.loadingFinished', ({ requestId, encodedDataLength, timestamp }) =>
    landed.push({ name: names.get(requestId) ?? requestId, bytes: encodedDataLength, at: timestamp * 1e6 }),
  )
  const events: Event[] = []
  wire.on('Tracing.dataCollected', ({ value }) => events.push(...(value as unknown as Event[])))
  await wire.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { recordMode: 'recordAsMuchAsPossible', includedCategories: ['viz', 'gpu', 'blink.user_timing', '__metadata'] } })
  await page.goto(url, { waitUntil: 'commit' })
  await page.waitForFunction(() => 'loadingSeen' in window, undefined, { timeout: Number(values.patience) * 1000, polling: 100 })
  await page.waitForTimeout(3000)
  await page.evaluate(() => void performance.mark('loading-watched'))
  const over = new Promise<void>((done) => wire.once('Tracing.tracingComplete', () => done()))
  await wire.send('Tracing.end')
  await over
  const seen = await page.evaluate(() => (window as unknown as { loadingSeen: Seen }).loadingSeen)
  const mark = events.find((e) => e.name === 'loading-ready')
  const end = events.find((e) => e.name === 'loading-watched')
  if (!mark || !end) throw Error('The trace has no mark of the moment the game was ready')
  const at = (e: Event): number => (e.ts - mark.ts) / 1000 + seen.ready
  const swap = SWAPS.find((name) => events.filter((e) => e.name === name).length > 5)
  const shown = events.filter((e) => e.name === swap && /[XB]/.test(e.ph)).map(at)
  const graphics = events.find((e) => e.name === swap)?.pid
  const work = events.filter((e) => e.ph === 'X' && e.pid === graphics && (e.dur ?? 0) > 20000).map((e) => ({ from: at(e), ms: (e.dur ?? 0) / 1000 }))
  const tasks = seen.tasks.map(([from, ms]) => ({ from, ms }))
  const { during, after, end: last } = stopsIn(shown, { from: seen.paint, ready: seen.ready, to: at(end) }, STILL_MS)
  const sum = (list: { ms: number }[]): string => (list.reduce((a, s) => a + s.ms, 0) / 1000).toFixed(1)
  const busy = seen.tasks.filter(([from]) => from < seen.ready)
  const files = landed.filter((f) => f.at <= mark.ts && /^https?:/.test(f.name)).sort((a, b) => b.bytes - a.bytes)
  const total = files.reduce((sum, f) => sum + f.bytes, 0)
  console.log(`ready after ${(seen.ready / 1000).toFixed(1)} s, first picture after ${(seen.paint / 1000).toFixed(1)} s`)
  console.log(`${(total / 1e6).toFixed(1)} MB in ${files.length} files before that. The largest:`)
  const home = new URL(url).host
  for (const { name, bytes } of files.slice(0, 6)) {
    const { host, pathname } = new URL(name)
    console.log(`  ${(bytes / 1e6).toFixed(1).padStart(6)} MB  ${host === home ? '' : host}${pathname}`)
  }
  const told = (label: string, list: Stop[]): void => {
    console.log(`${label}: the picture stood still ${list.length} times for more than ${STILL_MS} ms, ${sum(list)} s in all`)
    for (const s of [...list].sort((a, b) => b.ms - a.ms).slice(0, 5))
      console.log(`  ${s.ms.toFixed(0).padStart(6)} ms at ${(s.at / 1000).toFixed(1)} s, ${heldBy(s, tasks, work)}`)
  }
  if (swap) {
    told('while loading', during)
    told('in the 3 s after', after)
    if (last > STILL_MS * 3) console.log(`no new picture in the last ${(last / 1000).toFixed(1)} s. That is fine if nothing moves on this screen, and a freeze if something should`)
  } else console.log('This browser names its frames differently, so stops of the picture are unknown')
  console.log(`the page deaf to input: ${busy.length} times, ${(busy.reduce((a, [, ms]) => a + ms, 0) / 1000).toFixed(1)} s in all, longest ${Math.max(0, ...busy.map(([, ms]) => ms)).toFixed(0)} ms`)
  if (others > QUIET) console.log(`Other programs used ${(others * 100).toFixed(0)}% of this computer when it began. Close them and measure again before you trust these times.`)
} finally {
  await browser.close()
}
