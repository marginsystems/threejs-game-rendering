export interface Stop {
  at: number
  ms: number
}

interface Span {
  from: number
  ready: number
  to: number
}

interface Work {
  from: number
  ms: number
}

const MOST = 0.4

function covered({ at, ms }: Stop, list: readonly Work[]): number {
  let sum = 0
  let until = at
  for (const w of [...list].sort((a, b) => a.from - b.from)) {
    const from = Math.max(w.from, until)
    const to = Math.min(w.from + w.ms, at + ms)
    if (to <= from) continue
    sum += to - from
    until = to
  }
  return sum
}

export function heldBy(stop: Stop, page: readonly Work[], graphics: readonly Work[]): string {
  const busy = [
    covered(stop, graphics) > stop.ms * MOST && 'the graphics process',
    covered(stop, page) > stop.ms * MOST && 'the page',
  ].filter(Boolean)
  return busy.length > 0 ? `${busy.join(' and ')} busy` : 'nobody busy for long, so perhaps nothing moved'
}

export function stopsIn(shown: readonly number[], { from, ready, to }: Span, least: number): { during: Stop[]; after: Stop[]; end: number } {
  const during: Stop[] = []
  const after: Stop[] = []
  const moments = [from, ...shown.filter((t) => t > from && t < to).sort((a, b) => a - b)]
  for (let i = 1; i < moments.length; i++) {
    const [began, ended] = [moments[i - 1], moments[i]]
    if (ended - began <= least) continue
    if (began < ready) during.push({ at: began, ms: Math.min(ended, ready) - began })
    if (ended > ready) after.push({ at: Math.max(began, ready), ms: ended - Math.max(began, ready) })
  }
  const long = (s: Stop): boolean => s.ms > least
  return { during: during.filter(long), after: after.filter(long), end: to - moments[moments.length - 1] }
}
