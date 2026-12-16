// Writes the art font: src/assets/fonts/proto-dither.ttf. Run it with `node scripts/dither-font.mjs`
// after changing the ramp (lib/glyphArt) or how its glyphs dither (lib/ditherGlyph); a test fails
// when the file and those fall out of step.
//
// The font holds only the fine ramp's characters, each drawn as its block of dither squares in a
// cell 600 units wide and 1000 high (the mono face's cell, so art set in either lines up). Any
// other character falls through to the next font in the stack.

import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { FINE_RAMP, litCells, SUB } from '../src/lib/ditherGlyph.ts'

const EM = 1000
const ADVANCE = 600
const ASCENT = 800
const DESCENT = 200
const UNIT = ADVANCE / SUB.cols

class Bytes {
  parts = []
  u8(v) { this.parts.push(Buffer.from([v & 0xff])); return this }
  u16(v) { const b = Buffer.alloc(2); b.writeUInt16BE(v & 0xffff); this.parts.push(b); return this }
  i16(v) { const b = Buffer.alloc(2); b.writeInt16BE(v); this.parts.push(b); return this }
  u32(v) { const b = Buffer.alloc(4); b.writeUInt32BE(v >>> 0); this.parts.push(b); return this }
  raw(buffer) { this.parts.push(buffer); return this }
  zero(n) { this.parts.push(Buffer.alloc(n)); return this }
  done() { return Buffer.concat(this.parts) }
}
const pad4 = (buffer) => (buffer.length % 4 ? Buffer.concat([buffer, Buffer.alloc(4 - (buffer.length % 4))]) : buffer)
function checksum(buffer) {
  const padded = pad4(buffer)
  let sum = 0
  for (let o = 0; o < padded.length; o += 4) sum = (sum + padded.readUInt32BE(o)) >>> 0
  return sum
}

/** One glyph's outline: a square per lit sub-cell, clockwise, y up from the baseline. */
function outline(cells) {
  if (!cells.length) return { data: Buffer.alloc(0), box: [0, 0, 0, 0], points: 0, contours: 0 }
  const squares = cells.map(([col, row]) => {
    const x0 = col * UNIT
    const y1 = ASCENT - row * UNIT
    return [x0, y1 - UNIT, x0 + UNIT, y1]
  })
  const box = [
    Math.min(...squares.map((s) => s[0])),
    Math.min(...squares.map((s) => s[1])),
    Math.max(...squares.map((s) => s[2])),
    Math.max(...squares.map((s) => s[3])),
  ]
  const out = new Bytes().i16(squares.length)
  for (const v of box) out.i16(v)
  squares.forEach((_, k) => out.u16(k * 4 + 3))
  out.u16(0)
  const points = squares.flatMap(([x0, y0, x1, y1]) => [
    [x0, y0],
    [x0, y1],
    [x1, y1],
    [x1, y0],
  ])
  for (let k = 0; k < points.length; k++) out.u8(0x01)
  let last = 0
  for (const [x] of points) {
    out.i16(x - last)
    last = x
  }
  last = 0
  for (const [, y] of points) {
    out.i16(y - last)
    last = y
  }
  return { data: pad4(out.done()), box, points: points.length, contours: squares.length }
}

export function buildFont() {
  const top = FINE_RAMP.length - 1
  // Glyph 0 is .notdef (empty); then the ramp, a space first.
  const glyphs = [outline([]), ...[...FINE_RAMP].map((_, g) => outline(litCells(g, top)))]
  const codes = [...FINE_RAMP].map((char, g) => ({ code: char.codePointAt(0), glyph: g + 1 })).sort((a, b) => a.code - b.code)

  const glyf = Buffer.concat(glyphs.map((glyph) => glyph.data))
  const loca = new Bytes()
  let offset = 0
  for (const glyph of glyphs) {
    loca.u32(offset)
    offset += glyph.data.length
  }
  loca.u32(offset)

  const hmtx = new Bytes()
  for (const glyph of glyphs) hmtx.u16(ADVANCE).i16(glyph.box[0])

  const head = new Bytes()
    .u32(0x00010000).u32(0x00010000).u32(0).u32(0x5f0f3cf5)
    .u16(0x0003).u16(EM)
    .u32(0).u32(0xd8000000).u32(0).u32(0xd8000000)
    .i16(0).i16(-DESCENT).i16(ADVANCE).i16(ASCENT)
    .u16(0).u16(6).i16(2).i16(1).i16(0)
    .done()

  const hhea = new Bytes()
    .u32(0x00010000).i16(ASCENT).i16(-DESCENT).i16(0)
    .u16(ADVANCE).i16(0).i16(0).i16(ADVANCE)
    .i16(1).i16(0).i16(0)
    .zero(8).i16(0).u16(glyphs.length)
    .done()

  const maxp = new Bytes()
    .u32(0x00010000).u16(glyphs.length)
    .u16(Math.max(...glyphs.map((g) => g.points))).u16(Math.max(...glyphs.map((g) => g.contours)))
    .u16(0).u16(0).u16(2).zero(16)
    .done()

  const os2 = new Bytes()
    .u16(4).i16(ADVANCE).u16(400).u16(5).u16(0)
    .i16(650).i16(600).i16(0).i16(75).i16(650).i16(600).i16(0).i16(350).i16(50).i16(300)
    .i16(0)
    .raw(Buffer.from([2, 0, 5, 9, 0, 0, 0, 0, 0, 0]))
    .u32(1).u32(0).u32(0).u32(0)
    .raw(Buffer.from('PRTO', 'ascii'))
    .u16(0x00c0).u16(codes[0].code).u16(codes.at(-1).code)
    .i16(ASCENT).i16(-DESCENT).i16(0).u16(ASCENT).u16(DESCENT)
    .u32(1).u32(0)
    .i16(500).i16(700).u16(0).u16(32).u16(0)
    .done()

  // cmap, format 4: a segment for each character, then the closing one.
  const segments = [...codes.map(({ code, glyph }) => ({ start: code, end: code, delta: (glyph - code) & 0xffff })), { start: 0xffff, end: 0xffff, delta: 1 }]
  const count = segments.length
  const power = 2 ** Math.floor(Math.log2(count))
  const sub = new Bytes().u16(4).u16(16 + count * 8).u16(0).u16(count * 2).u16(power * 2).u16(Math.log2(power)).u16(count * 2 - power * 2)
  for (const s of segments) sub.u16(s.end)
  sub.u16(0)
  for (const s of segments) sub.u16(s.start)
  for (const s of segments) sub.u16(s.delta)
  for (let k = 0; k < count; k++) sub.u16(0)
  const cmap = new Bytes().u16(0).u16(1).u16(3).u16(1).u32(12).raw(sub.done()).done()

  const names = [
    [1, 'Proto Dither'],
    [2, 'Regular'],
    [3, 'Proto Dither Regular 1.0'],
    [4, 'Proto Dither'],
    [5, 'Version 1.0'],
    [6, 'ProtoDither-Regular'],
  ]
  const strings = names.map(([, text]) => Buffer.from(text, 'utf16le').swap16())
  const name = new Bytes().u16(0).u16(names.length).u16(6 + names.length * 12)
  let at = 0
  names.forEach(([id], k) => {
    name.u16(3).u16(1).u16(0x0409).u16(id).u16(strings[k].length).u16(at)
    at += strings[k].length
  })
  for (const text of strings) name.raw(text)

  const post = new Bytes().u32(0x00030000).u32(0).i16(-100).i16(50).u32(1).zero(16).done()

  const tables = [
    ['OS/2', os2],
    ['cmap', cmap],
    ['glyf', glyf],
    ['head', head],
    ['hhea', hhea],
    ['hmtx', hmtx.done()],
    ['loca', loca.done()],
    ['maxp', maxp],
    ['name', name.done()],
    ['post', post],
  ]
  const slots = 2 ** Math.floor(Math.log2(tables.length))
  const header = new Bytes().u32(0x00010000).u16(tables.length).u16(slots * 16).u16(Math.log2(slots)).u16(tables.length * 16 - slots * 16)
  let where = 12 + tables.length * 16
  let headAt = 0
  for (const [tag, data] of tables) {
    if (tag === 'head') headAt = where
    header.raw(Buffer.from(tag, 'ascii')).u32(checksum(data)).u32(where).u32(data.length)
    where += pad4(data).length
  }
  const font = Buffer.concat([header.done(), ...tables.map(([, data]) => pad4(data))])
  font.writeUInt32BE((0xb1b0afba - checksum(font)) >>> 0, headAt + 8)
  return font
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = fileURLToPath(new URL('../src/assets/fonts/proto-dither.ttf', import.meta.url))
  const font = buildFont()
  writeFileSync(file, font)
  console.log(`${file}: ${font.length} bytes`)
}
