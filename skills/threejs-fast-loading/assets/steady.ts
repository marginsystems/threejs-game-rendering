import { Line, Mesh, Points, Sprite } from 'three'
import type { Object3D, Texture, WebGLRenderer } from 'three'

const LINKED = 0x91b1
const LOOK_MS = 20
const PATIENCE_MS = 60000
const GLANCE_MS = 8
const A_GROUP = 12
const AHEAD = 3
const DRAWN_MS = 8000

type Wait = (ms: number) => Promise<void>

interface Pace {
  slice?: number
  pause?: number
  clock?: () => number
  wait?: Wait
  sent?: (share: number) => void
}

const resting: Wait = (ms) => new Promise((done) => setTimeout(done, ms))

const closable = (image: unknown): image is { close(): void } =>
  image instanceof Object && 'close' in image && typeof image.close === 'function'

export function release(sent: Texture, waiting: readonly Texture[]): boolean {
  const image: unknown = sent.image
  if (!closable(image) || waiting.some((t) => t.image === image)) return false
  image.close()
  return true
}

export async function sendPictures(
  renderer: Pick<WebGLRenderer, 'initTexture'>,
  textures: Iterable<Texture>,
  { slice = 12, pause = 16, clock = () => performance.now(), wait = resting, sent = () => undefined }: Pace = {},
): Promise<void> {
  const waiting = [...new Set(textures)]
  const all = waiting.length
  while (waiting.length > 0) {
    const began = clock()
    do {
      const texture = waiting.shift()
      if (!texture) break
      renderer.initTexture(texture)
      release(texture, waiting)
    } while (clock() - began < slice)
    sent(all === 0 ? 1 : 1 - waiting.length / all)
    if (waiting.length > 0) await wait(pause)
  }
}

export async function shadersReady(
  renderer: Pick<WebGLRenderer, 'getContext' | 'info'>,
  { clock = () => performance.now(), wait = resting }: Pick<Pace, 'clock' | 'wait'> = {},
): Promise<boolean> {
  const gl = renderer.getContext()
  if (!gl.getExtension('KHR_parallel_shader_compile')) return false
  const open = (renderer.info.programs ?? []).map(({ program }) => program as WebGLProgram)
  const began = clock()
  while (open.length > 0) {
    while (open.length > 0 && gl.getProgramParameter(open[0], LINKED) !== false) open.shift()
    if (open.length === 0) break
    if (clock() - began > PATIENCE_MS) return false
    await wait(LOOK_MS)
  }
  return true
}

export async function cardDone(
  renderer: Pick<WebGLRenderer, 'getContext'>,
  { clock = () => performance.now(), wait = resting }: Pick<Pace, 'clock' | 'wait'> = {},
): Promise<boolean> {
  const gl = renderer.getContext() as WebGL2RenderingContext
  const mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
  if (!mark) return false
  gl.flush()
  const began = clock()
  let done = false
  while (!done && clock() - began < DRAWN_MS) {
    await wait(GLANCE_MS)
    done = gl.getSyncParameter(mark, gl.SYNC_STATUS) !== gl.UNSIGNALED
  }
  gl.deleteSync(mark)
  return done
}

export async function drawInGroups(
  renderer: Pick<WebGLRenderer, 'getContext'>,
  root: Object3D,
  draw: () => void,
  { clock = () => performance.now(), wait = resting }: Pick<Pace, 'clock' | 'wait'> = {},
): Promise<boolean> {
  const gl = renderer.getContext() as WebGL2RenderingContext
  const held: [Object3D, number][] = []
  root.traverse((o) => {
    if (o instanceof Mesh || o instanceof Line || o instanceof Points || o instanceof Sprite)
      held.push([o as Object3D, o.layers.mask])
  })
  const marks: (WebGLSync | null)[] = []
  const busy = (mark: WebGLSync | null): boolean =>
    mark !== null && gl.getSyncParameter(mark, gl.SYNC_STATUS) === gl.UNSIGNALED
  const began = clock()
  let next = 0
  for (const [o] of held) o.layers.mask = 0
  try {
    for (; next < held.length && clock() - began < DRAWN_MS; next += A_GROUP) {
      const group = held.slice(next, next + A_GROUP)
      for (const [o, mask] of group) o.layers.mask = mask
      draw()
      for (const [o] of group) o.layers.mask = 0
      marks.push(gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0))
      gl.flush()
      do await wait(0)
      while (marks.length >= AHEAD && busy(marks[0]) && clock() - began < DRAWN_MS)
      if (marks.length >= AHEAD) gl.deleteSync(marks.shift() ?? null)
    }
  } finally {
    for (const [o, mask] of held) o.layers.mask = mask
    for (const mark of marks) gl.deleteSync(mark)
  }
  return next >= held.length
}

export function reloadAfterLoss(canvas: HTMLCanvasElement): void {
  canvas.addEventListener('webglcontextrestored', () => location.reload())
}

const UNSEEN = '0.002'

export function paintedWords(host: HTMLElement, texts: readonly string[], ms = 300): (next: string) => void {
  const lines = new Map<string, HTMLElement>()
  const add = (text: string): HTMLElement => {
    const line = document.createElement('span')
    line.textContent = text
    line.setAttribute('aria-hidden', 'true')
    Object.assign(line.style, { gridArea: '1 / 1', willChange: 'opacity', opacity: UNSEEN, transition: `opacity ${ms}ms` })
    lines.set(text, line)
    host.append(line)
    void line.offsetWidth
    return line
  }
  host.style.display = 'grid'
  host.setAttribute('role', 'status')
  for (const text of new Set(texts)) add(text)
  let now: HTMLElement | null = null
  return (next) => {
    const line = lines.get(next) ?? add(next)
    if (line === now) return
    if (now) {
      now.style.opacity = UNSEEN
      now.setAttribute('aria-hidden', 'true')
    }
    line.style.opacity = '1'
    line.setAttribute('aria-hidden', 'false')
    now = line
  }
}

interface Bar {
  to(share: number, next?: number): void
}

export function loadingBar(element: HTMLElement, seconds = 20): Bar {
  let at = 0
  let play: Animation | null = null
  const now = (): number => {
    const matrix = new DOMMatrixReadOnly(getComputedStyle(element).transform)
    return Number.isFinite(matrix.a) ? matrix.a : at
  }
  element.style.transformOrigin = 'left'
  element.style.transform = 'scaleX(0)'
  return {
    to(share, next = share) {
      const from = play ? now() : 0
      at = Math.max(from, Math.min(1, share))
      const until = Math.max(at, Math.min(1, next))
      const old = play
      play = element.animate(
        [
          { transform: `scaleX(${from})`, easing: 'ease-out' },
          { transform: `scaleX(${at})`, offset: Math.min(0.5, 0.5 / seconds), easing: 'linear' },
          { transform: `scaleX(${until})` },
        ],
        { duration: seconds * 1000, fill: 'both' },
      )
      old?.cancel()
    },
  }
}
