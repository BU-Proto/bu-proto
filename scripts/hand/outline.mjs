// The hand's moving parts as data for the painter (src/lib/pixelHand.ts HAND_SHAPE), from the
// outlines trace.py traced over the reference.
//
// trace.py keeps its outlines in the reference's own px: each moving part's, with the seam where it
// grows out of the palm. The painter wants them in the picture's dots, the frame HAND_BONES is in,
// so this reads them out of trace.py, turns them into dots with the same grid, and prints them to
// paste into pixelHand.ts. It needs nothing but Node.
//
// From the repository's root:
//   node scripts/hand/outline.mjs

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const trace = readFileSync(fileURLToPath(new URL('./trace.py', import.meta.url)), 'utf8')

/** A Python literal of trace.py's, by its name: its tuples and lists read as arrays. */
function literal(name) {
  const start = trace.indexOf(`\n${name} = `) + name.length + 4
  let depth = 0
  let end = start
  for (; end < trace.length; end++) {
    const c = trace[end]
    if (c === '[' || c === '(') depth++
    else if (c === ']' || c === ')') {
      depth--
      if (depth === 0) {
        end++
        break
      }
    }
  }
  const text = trace
    .slice(start, end)
    .replace(/#.*$/gm, '')
    .replace(/\(/g, '[')
    .replace(/\)/g, ']')
    .replace(/None/g, 'null')
    .replace(/'/g, '"')
    .replace(/,\s*\]/g, ']')
  return JSON.parse(text)
}

const [sx, sy, px, py] = literal('GRID')
const BONES = literal('BONES')

/**
 * Where a finger runs on under the ball, which the reference doesn't show: from where it goes
 * under the ball's edge to its knuckle, as round as it is there, a little thinner at the knuckle.
 * Only the index finger, which lies across the ball's lower left in front of it; the others go under
 * it no further than the reference shows.
 */
const UNDER = { index: { from: [217.6, 231.1], to: [300, 262], radius: [16, 13.5] } }

const dots = (points) => points.map(([x, y]) => [Math.round(((x - px) / sx) * 10) / 10, Math.round(((y - py) / sy) * 10) / 10])
const list = (points) => `[${dots(points).map(([x, y]) => `[${x}, ${y}]`).join(', ')}]`
const under = (name) => {
  const u = UNDER[name]
  if (!u) return 'null'
  const [[fx, fy], [tx, ty]] = dots([u.from, u.to])
  const r = (v) => Math.round((v / ((sx + sy) / 2)) * 10) / 10
  return `{ from: [${fx}, ${fy}], to: [${tx}, ${ty}], radius: [${r(u.radius[0])}, ${r(u.radius[1])}] }`
}

console.log('export const HAND_SHAPE = {')
console.log('  parts: [')
for (const [name, outline, , , seam] of BONES)
  console.log(`    { name: '${name}', outline: ${list(outline)}, seam: ${seam ? list(seam) : 'null'}, under: ${under(name)} },`)
console.log('  ],')
console.log('} as const')
