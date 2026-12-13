// Remakes src/lib/landMask.ts, the globe's land, from Natural Earth's 1:110m land (public domain)
// as the world-atlas package ships it. The three packages are only needed to run this:
//
//   npm install --no-save world-atlas@2 topojson-client@3 d3-geo@3
//   node scripts/land-mask.mjs
//
// The land is projected flat through d3's equirectangular projection, which cuts rings at the
// antimeridian and closes Antarctica round the pole, then filled even-odd at 8 × 8 samples a
// degree. A degree cell is land when at least half its samples are.

import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { geoEquirectangular, geoPath } from 'd3-geo'
import { feature } from 'topojson-client'

const require = createRequire(import.meta.url)
const topo = JSON.parse(readFileSync(require.resolve('world-atlas/land-110m.json'), 'utf8'))
const land = feature(topo, topo.objects.land)

// Each ring in degrees: x from 180°W, y up from the equator.
const rings = []
let ring = null
const context = {
  moveTo(x, y) {
    ring = [[x - 180, 90 - y]]
    rings.push(ring)
  },
  lineTo(x, y) {
    ring.push([x - 180, 90 - y])
  },
  closePath() {
    ring.push(ring[0])
  },
  arc() {},
}
geoPath(geoEquirectangular().scale(180 / Math.PI).translate([180, 90]), context)(land)

const S = 8
const W = 360 * S
const H = 180 * S
const hit = new Uint8Array(W * H)
for (let y = 0; y < H; y++) {
  const lat = 90 - (y + 0.5) / S
  const xs = []
  for (const r of rings)
    for (let i = 0; i < r.length - 1; i++) {
      const [x1, y1] = r[i]
      const [x2, y2] = r[i + 1]
      if (y1 > lat !== y2 > lat) xs.push(x1 + ((lat - y1) / (y2 - y1)) * (x2 - x1))
    }
  xs.sort((a, b) => a - b)
  for (let k = 0; k + 1 < xs.length; k += 2) {
    const a = Math.max(0, Math.ceil((xs[k] + 180) * S - 0.5))
    const b = Math.min(W - 1, Math.floor((xs[k + 1] + 180) * S - 0.5))
    for (let x = a; x <= b; x++) hit[y * W + x] = 1
  }
}

const bits = new Uint8Array((360 * 180) / 8)
for (let row = 0; row < 180; row++)
  for (let col = 0; col < 360; col++) {
    let n = 0
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) n += hit[(row * S + j) * W + col * S + i]
    if (n * 2 >= S * S) {
      const k = row * 360 + col
      bits[k >> 3] |= 1 << (k & 7)
    }
  }

const out = new URL('../src/lib/landMask.ts', import.meta.url)
const source = readFileSync(out, 'utf8')
writeFileSync(out, source.replace(/const MASK =\n  '[^']*'/, `const MASK =\n  '${Buffer.from(bits).toString('base64')}'`))
console.log('wrote', out.pathname)
