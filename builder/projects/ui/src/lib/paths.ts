import type { DrawItem } from '@lua-builder/core'

const f = (n: number) => n.toFixed(1)
export function arcPath(a: Extract<DrawItem, { t: 'arc' }>): string {
  const p = (w: number) => `${f(a.x + a.r * Math.cos(w))} ${f(a.y + a.r * Math.sin(w))}`
  return `M ${p(a.from)} A ${f(a.r)} ${f(a.r)} 0 ${a.to - a.from > Math.PI ? 1 : 0} 1 ${p(a.to)}`
}
export function linePath(l: Extract<DrawItem, { t: 'line' }>): string { return l.points.map(([x, y], k) => `${k ? 'L' : 'M'} ${f(x)} ${f(y)}`).join(' ') }
