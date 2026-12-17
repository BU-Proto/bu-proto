// The print layer: its cells fall on the field's, cover inks the share it says, light reads by
// dither.ts's own rule, and the same light always gives the same cells.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bayerRank, cellHash, cellInk, INK_NAMES, INKS, latticeOf, SKY, type InkName } from './dither.ts'
import { CellPicture, CLEAR, createLightImage, createPrintLayer, imageCells, ORDERED_CLEAR, ORDERED_COVER, PRINT_SEED, printCellAt, printCells, printCellUnder, printGeometry, printPixels, printTransform, type LightImage, type PrintGeometry } from './printLayer.ts'

/** A light image over the whole canvas, every sample the same light and cover. */
function flat(geometry: PrintGeometry, light: readonly [number, number, number], cover: number, scale = 3): LightImage {
  const image = createLightImage({ x: 0, y: 0, width: geometry.width, height: geometry.height }, scale)
  for (let k = 0; k < image.width * image.height; k++) image.data.set([light[0], light[1], light[2], cover], k * 4)
  return image
}

/** A light image that changes everywhere: smooth swells of each light, and a cover running 0 to 1 across. */
function swells(geometry: PrintGeometry, scale = 3): LightImage {
  const image = createLightImage({ x: 0, y: 0, width: geometry.width, height: geometry.height }, scale)
  for (let j = 0; j < image.height; j++)
    for (let i = 0; i < image.width; i++) {
      const k = (j * image.width + i) * 4
      image.data[k] = 0.5 + 0.5 * Math.sin(i * 0.11 + j * 0.05)
      image.data[k + 1] = 0.5 + 0.5 * Math.sin(i * 0.07 - j * 0.13 + 1)
      image.data[k + 2] = 0.5 + 0.5 * Math.cos(i * 0.03 + j * 0.09)
      image.data[k + 3] = Math.min(1, Math.max(0, i / (image.width - 1) - 0.1) * 1.25)
    }
  return image
}

/** The cells in the window that reach the canvas, with their inks. */
function* reaching(geometry: PrintGeometry, cells: Uint8Array) {
  for (let j = 0; j < geometry.down; j++)
    for (let i = geometry.spans[j * 2]!; i < geometry.spans[j * 2 + 1]!; i++)
      yield { col: geometry.col0 + i, row: geometry.row0 + j, ink: cells[j * geometry.across + i]! }
}

const named = (ink: number) => (ink === CLEAR ? 'clear' : INK_NAMES[ink]!)
const tally = (geometry: PrintGeometry, cells: Uint8Array) => {
  const counts = new Map<string, number>()
  for (const { ink } of reaching(geometry, cells)) counts.set(named(ink), (counts.get(named(ink)) ?? 0) + 1)
  return counts
}

test('a canvas px is in the cell the field puts it in, wherever the canvas is', () => {
  for (const [dpr, originX, originY] of [
    [2, 0, 0],
    [2, 123.5, 456],
    [1, -40, 17],
    [3, 310.333, 88.667],
    [1.25, 12.8, 900],
  ] as const) {
    const geometry = printGeometry(260, 180, dpr, originX, originY)
    const fieldDpr = Math.min(2, dpr)
    assert.equal(geometry.grainPx, Math.max(2, Math.round(1.5 * fieldDpr)))
    const lattice = latticeOf(geometry.grainPx)
    for (let n = 0; n < 2000; n++) {
      const x = Math.floor(cellHash(n, 1, 99) * geometry.pixelWidth) + 0.5
      const y = Math.floor(cellHash(n, 2, 99) * geometry.pixelHeight) + 0.5
      // The same point of the screen, on the field's own device px.
      const fx = (geometry.originX + x / dpr) * fieldDpr
      const fy = (geometry.originY + y / dpr) * fieldDpr
      assert.deepEqual(printCellAt(geometry, x, y), lattice.cellAt(fx, fy), `dpr ${dpr}, origin ${originX}, ${originY}, px ${x}, ${y}`)
    }
  }
})

test('the picture of one pixel a cell lands each cell on its own place on the lattice', () => {
  for (const [dpr, originX, originY] of [
    [2, 0, 0],
    [2, 61, 233.5],
    [3, 7, 9],
  ] as const) {
    const geometry = printGeometry(300, 200, dpr, originX, originY)
    const [a, b, c, d, e, f] = printTransform(geometry)
    const lattice = latticeOf(geometry.grainPx)
    const k = dpr / geometry.fieldDpr
    for (const [i, j] of [
      [0, 0],
      [5, 9],
      [geometry.across - 1, geometry.down - 1],
    ] as const) {
      const [mx, my] = lattice.middle(geometry.col0 + i, geometry.row0 + j)
      const x = a * (i + 0.5) + c * (j + 0.5) + e
      const y = b * (i + 0.5) + d * (j + 0.5) + f
      assert.ok(Math.abs(x - (mx * k - geometry.originX * dpr)) < 1e-6)
      assert.ok(Math.abs(y - (my * k - geometry.originY * dpr)) < 1e-6)
    }
    // A cell is the field's size on screen: 1.5 CSS px a side (2 at dpr 1, where 1.5 device px can't be).
    assert.ok(Math.abs(Math.hypot(a, b) / dpr - geometry.grainPx / geometry.fieldDpr) < 1e-9)
  }
})

test('every px of the canvas is in a cell the window holds and its row reaches', () => {
  for (const [dpr, originX, originY] of [
    [2, 0, 0],
    [2, 401.5, -12],
    [1, 3, 5],
    [3, 100, 100],
  ] as const) {
    const geometry = printGeometry(120, 90, dpr, originX, originY)
    assert.ok(geometry.col0 % 8 === 0 && geometry.row0 % 8 === 0)
    for (let y = 0; y < geometry.pixelHeight; y++)
      for (let x = 0; x < geometry.pixelWidth; x++) {
        const [col, row] = printCellAt(geometry, x + 0.5, y + 0.5)
        const i = col - geometry.col0
        const j = row - geometry.row0
        assert.ok(j >= 1 && j < geometry.down - 1, `row ${row} in the window`)
        assert.ok(i >= geometry.spans[j * 2]! && i < geometry.spans[j * 2 + 1]!, `col ${col} in row ${row}'s span`)
      }
  }
})

test('cover 0 inks nothing, 1 every cell, a half about half', () => {
  const geometry = printGeometry(400, 300, 2, 50, 70)
  const cells = new Uint8Array(geometry.across * geometry.down)
  const count = (cover: number) => {
    printCells(flat(geometry, [0.8, 0.3, 0.6], cover), geometry, cells)
    let inked = 0
    let all = 0
    for (const { ink } of reaching(geometry, cells)) {
      all++
      if (ink !== CLEAR) inked++
    }
    return inked / all
  }
  assert.equal(count(0), 0)
  assert.equal(count(1), 1)
  const half = count(0.5)
  assert.ok(half > 0.48 && half < 0.52, `a half cover inks ${half}`)
  const tenth = count(0.1)
  assert.ok(tenth > 0.09 && tenth < 0.11, `a tenth cover inks ${tenth}`)
  // Cells outside the window's reach, and the whole window round an empty image, are clear.
  printCells({ width: 0, height: 0, data: new Float32Array(0), x: 0, y: 0, scale: 3 }, geometry, cells)
  assert.ok(cells.every((ink) => ink === CLEAR))
})

test('printed as an ordered dither, a cover inks the cells of the matrix under it and leaves the rest as ground', () => {
  const geometry = printGeometry(400, 300, 2, 50, 70)
  const cells = new Uint8Array(geometry.across * geometry.down)
  const white = INK_NAMES.indexOf('white')
  const ground = INK_NAMES.indexOf('void')
  for (const cover of [0.1, 0.5, 0.9]) {
    printCells(flat(geometry, [1, 1, 1], cover), geometry, cells, { seed: ORDERED_COVER })
    for (const { col, row, ink } of reaching(geometry, cells)) {
      const on = bayerRank(col & 7, row & 7) + 0.5 < cover * 64
      assert.equal(ink, on ? white : ground, `cover ${cover} at ${col}, ${row}`)
    }
  }
  // No cover at all is still clear: the ground is only under the picture.
  printCells(flat(geometry, [1, 1, 1], 0), geometry, cells, { seed: ORDERED_COVER })
  assert.ok(cells.every((ink) => ink === CLEAR))
})

test('picked by the matrix, a cover inks the cells of the matrix under it and leaves the rest clear', () => {
  const geometry = printGeometry(400, 300, 2, 50, 70)
  const cells = new Uint8Array(geometry.across * geometry.down)
  const white = INK_NAMES.indexOf('white')
  let before = new Set<string>()
  for (const cover of [0, 0.1, 0.5, 0.9, 1]) {
    printCells(flat(geometry, [1, 1, 1], cover), geometry, cells, { seed: ORDERED_CLEAR })
    const inked = new Set<string>()
    for (const { col, row, ink } of reaching(geometry, cells)) {
      const on = bayerRank(col & 7, row & 7) + 0.5 < cover * 64
      assert.equal(ink, on ? white : CLEAR, `cover ${cover} at ${col}, ${row}`)
      if (on) inked.add(`${col},${row}`)
    }
    // A cover that rises keeps the cells it had and takes more: an even dither coming in.
    for (const cell of before) assert.ok(inked.has(cell), `cover ${cover} keeps ${cell}`)
    before = inked
  }
})

test("an image inks only inside its part of the window, which holds every cell it covers", () => {
  for (const [dpr, originX, originY] of [
    [2, 0, 0],
    [2, 37.5, 410],
    [1, -20, 5],
    [3, 120, 64],
  ] as const) {
    const geometry = printGeometry(420, 300, dpr, originX, originY)
    const cells = new Uint8Array(geometry.across * geometry.down)
    for (const box of [
      { x: 40, y: 30, width: 90, height: 60 },
      { x: 300, y: 220, width: 200, height: 140 },
      { x: -50, y: -40, width: 80, height: 70 },
    ]) {
      const image = createLightImage(box, 2)
      for (let k = 0; k < image.width * image.height; k++) image.data.set([0.6, 0.4, 0.7, 1], k * 4)
      printCells(image, geometry, cells)
      const [left, top, right, bottom] = imageCells(image, geometry)
      let inked = 0
      for (let j = 0; j < geometry.down; j++)
        for (let i = 0; i < geometry.across; i++) {
          if (cells[j * geometry.across + i] === CLEAR) continue
          inked++
          assert.ok(i >= left! && i < right! && j >= top! && j < bottom!, `dpr ${dpr}: cell ${i}, ${j} outside its part`)
        }
      assert.ok(inked > 0, `dpr ${dpr}: the image inks something`)
    }
    // Off the window or empty, there is no part.
    const off = createLightImage({ x: 5000, y: 5000, width: 20, height: 20 }, 2)
    assert.deepEqual([...imageCells(off, geometry)], [0, 0, 0, 0])
    assert.deepEqual([...imageCells({ width: 0, height: 0, data: new Float32Array(0), x: 0, y: 0, scale: 3 }, geometry)], [0, 0, 0, 0])
  }
})

test('a cover that rises inks the cells it inked before, and more', () => {
  const geometry = printGeometry(200, 160, 2, 10, 10)
  const low = new Uint8Array(geometry.across * geometry.down)
  const high = new Uint8Array(geometry.across * geometry.down)
  printCells(flat(geometry, [1, 0, 0], 0.3), geometry, low)
  printCells(flat(geometry, [1, 0, 0], 0.6), geometry, high)
  for (let k = 0; k < low.length; k++) if (low[k] !== CLEAR) assert.notEqual(high[k], CLEAR)
})

test('full light in all three is white, cell for cell', () => {
  const geometry = printGeometry(300, 200, 2, 0, 0)
  const cells = printCells(flat(geometry, [1, 1, 1], 1), geometry, new Uint8Array(geometry.across * geometry.down))
  assert.deepEqual([...tally(geometry, cells).keys()], ['white'])
})

test("a clear sample lends no light: an edge is as lit as what it's the edge of", () => {
  const geometry = printGeometry(240, 160, 2, 0, 0)
  const image = createLightImage({ x: 0, y: 0, width: 240, height: 160 }, 3)
  // White inside a ring, nothing (and no light) outside it.
  for (let j = 0; j < image.height; j++)
    for (let i = 0; i < image.width; i++)
      if (Math.hypot(i - image.width / 2, j - image.height / 2) < 20) image.data.set([1, 1, 1, 1], (j * image.width + i) * 4)
  const cells = printCells(image, geometry, new Uint8Array(geometry.across * geometry.down))
  const counts = tally(geometry, cells)
  assert.deepEqual([...counts.keys()].sort(), ['clear', 'white'])
})

test('no light under a full cover is the night ground: void, its dust and stars', () => {
  const geometry = printGeometry(1512, 945, 2, 0, 0)
  const cells = printCells(flat(geometry, [0, 0, 0], 1), geometry, new Uint8Array(geometry.across * geometry.down))
  const counts = tally(geometry, cells)
  const allowed = new Set<string>(['void', 'dust', 'pale'] satisfies InkName[])
  for (const name of counts.keys()) assert.ok(allowed.has(name), `${name} in the dark`)
  const total = [...counts.values()].reduce((a, b) => a + b, 0)
  const dust = (counts.get('dust') ?? 0) / total
  // Two ranks in 64, and a fifth and a tenth of the next two.
  assert.ok(Math.abs(dust - 2.3 / 64) < 0.003, `dust is ${dust}`)
  assert.ok((counts.get('pale') ?? 0) > SKY.stars * total * 0.4, 'a few stars')
})

/** The swells, cleared but for a few short streaks and a blob: a sparse image, as the weather and the route are. */
function sparse(geometry: PrintGeometry, scale = 3): LightImage {
  const image = swells(geometry, scale)
  for (let j = 0; j < image.height; j++)
    for (let i = 0; i < image.width; i++) {
      const streak = (i + 2 * j) % 37 < 2 && i % 23 < 9
      const blob = (i - image.width * 0.6) ** 2 + (j - image.height * 0.4) ** 2 < 36
      if (!streak && !blob) image.data[(j * image.width + i) * 4 + 3] = 0
    }
  return image
}

test('each cell is dither.ts cellInk of the light under its middle', () => {
  for (const [dpr, originX, originY, scale, make] of [
    [2, 33, 91, 3, swells],
    [1, 0, 0, 1.5, swells],
    [3, 17.333, 4, 2, swells],
    [2, 33, 91, 3, sparse],
    [2, 5, 7, 0.75, sparse],
    [3, 17.333, 4, 2, sparse],
  ] as const) {
    const geometry = printGeometry(320, 240, dpr, originX, originY)
    const image = make(geometry, scale)
    const cells = printCells(image, geometry, new Uint8Array(geometry.across * geometry.down), { seed: 5 })
    const lattice = latticeOf(geometry.grainPx)
    const at = (i: number, j: number, c: number) => {
      const x = Math.min(image.width - 1, Math.max(0, i))
      const y = Math.min(image.height - 1, Math.max(0, j))
      return image.data[(y * image.width + x) * 4 + c]!
    }
    let checked = 0
    for (const { col, row, ink } of reaching(geometry, cells)) {
      const [mx, my] = lattice.middle(col, row)
      const sx = (mx / geometry.fieldDpr - geometry.originX - image.x) / image.scale
      const sy = (my / geometry.fieldDpr - geometry.originY - image.y) / image.scale
      const cover = at(Math.floor(sx), Math.floor(sy), 3)
      const inked = cover > 0 && (cover >= 1 || cellHash(col, row, 5) < cover)
      if (!inked) {
        assert.equal(ink, CLEAR)
        continue
      }
      const bx = sx - 0.5
      const by = sy - 0.5
      const i = Math.floor(bx)
      const j = Math.floor(by)
      const fx = bx - i
      const fy = by - j
      // Each of the four samples round the middle by its nearness and its cover.
      const corners = [
        [i, j, (1 - fx) * (1 - fy)],
        [i + 1, j, fx * (1 - fy)],
        [i, j + 1, (1 - fx) * fy],
        [i + 1, j + 1, fx * fy],
      ] as const
      const weights = corners.map(([x, y, w]) => w * at(x, y, 3))
      const sum = weights.reduce((a, b) => a + b, 0)
      const light = [0, 1, 2].map((c) => corners.reduce((total, [x, y], n) => total + weights[n]! * at(x, y, c), 0) / sum)
      assert.equal(named(ink), named(cellInk(light[0]!, light[1]!, light[2]!, 0, col, row)), `cell ${col}, ${row}`)
      checked++
    }
    assert.ok(checked > (make === sparse ? 100 : 1000), `${checked} cells inked`)
  }
})

test('the same light gives the same cells, and time only beats the stars', () => {
  const geometry = printGeometry(640, 400, 2, 200, 300)
  const image = swells(geometry)
  for (let k = 0; k < image.width * image.height; k++) if (k % 7 === 0) image.data.set([0, 0, 0, 1], k * 4)
  const a = printCells(image, geometry, new Uint8Array(geometry.across * geometry.down), { time: 0 })
  const b = printCells(image, geometry, new Uint8Array(geometry.across * geometry.down).fill(9), { time: 0 })
  assert.deepEqual(a, b)
  const night = flat(geometry, [0, 0, 0], 1)
  const still = printCells(night, geometry, new Uint8Array(geometry.across * geometry.down))
  const later = printCells(night, geometry, new Uint8Array(geometry.across * geometry.down), { time: 7.3 })
  let changed = 0
  for (let k = 0; k < still.length; k++)
    if (still[k] !== later[k]) {
      changed++
      assert.equal(named(still[k]!), 'pale')
      assert.equal(named(later[k]!), 'dust')
    }
  assert.ok(changed < 40)
})

test('the canvas shows inks of the print or nothing', () => {
  const geometry = printGeometry(90, 60, 2, 5, 5)
  const pixels = printPixels(swells(geometry), geometry, new Uint8ClampedArray(geometry.pixelWidth * geometry.pixelHeight * 4))
  const inks = new Set(INKS.map(([r, g, b]) => `${r},${g},${b},255`))
  let clear = 0
  for (let o = 0; o < pixels.length; o += 4) {
    const key = `${pixels[o]},${pixels[o + 1]},${pixels[o + 2]},${pixels[o + 3]}`
    if (key === '0,0,0,0') clear++
    else assert.ok(inks.has(key), key)
  }
  // The cover runs from none at the left to all at the right.
  assert.ok(clear > 0 && clear < pixels.length / 4)
})

/** Each ink as the RGBA word the CPU's picture holds it in. */
const wordOf = (ink: number) => (ink === CLEAR ? 0 : ((255 << 24) | (INKS[ink]![2] << 16) | (INKS[ink]![1] << 8) | INKS[ink]![0]) >>> 0)

/** A light image of a disc of one light, nothing round it. */
function disc(box: { x: number; y: number; width: number; height: number }, light: readonly [number, number, number], scale = 3): LightImage {
  const image = createLightImage(box, scale)
  const cx = image.width / 2
  const cy = image.height / 2
  const r = Math.min(cx, cy) - 1
  for (let j = 0; j < image.height; j++)
    for (let i = 0; i < image.width; i++)
      if (Math.hypot(i + 0.5 - cx, j + 0.5 - cy) < r) image.data.set([light[0], light[1], light[2], 1], (j * image.width + i) * 4)
  return image
}

test('a frame of several images lays each over the ones before, cell for cell, and sends only what it inked', () => {
  for (const [dpr, originX, originY] of [
    [2, 0, 0],
    [2, 81.5, 240],
    [1, -30, 12],
  ] as const) {
    const geometry = printGeometry(500, 360, dpr, originX, originY)
    const under = swells(geometry)
    const over = disc({ x: 120, y: 60, width: 220, height: 220 }, [1, 0.2, 0.1], 2)
    const a = printCells(under, geometry, new Uint8Array(geometry.across * geometry.down), { seed: 3 })
    const b = printCells(over, geometry, new Uint8Array(geometry.across * geometry.down), { seed: 3 })
    const picture = new CellPicture()
    picture.begin(geometry)
    picture.print(under, 3)
    picture.print(over, 3)
    assert.ok(picture.finish())
    const [left, top, right, bottom] = picture.box
    let inked = 0
    for (let j = 0; j < geometry.down; j++)
      for (let i = 0; i < geometry.across; i++) {
        const k = j * geometry.across + i
        const ink = b[k] !== CLEAR ? b[k]! : a[k]!
        assert.equal(picture.words[j * picture.stride + i], wordOf(ink), `dpr ${dpr}: cell ${i}, ${j}`)
        if (ink === CLEAR) continue
        inked++
        // Inside the part sent, never on its edge: a clear cell is spared all round.
        assert.ok(i > left! && j > top! && i < right! - 1 && j < bottom! - 1, `cell ${i}, ${j} is inside the box`)
      }
    assert.ok(inked > 1000)
  }
})

test('each frame starts clear: what the last frame inked and this one does not is gone', () => {
  const geometry = printGeometry(400, 300, 2, 10, 20)
  const picture = new CellPicture()
  picture.begin(geometry)
  picture.print(flat(geometry, [0.9, 0.9, 0.2], 1))
  picture.finish()
  picture.begin(geometry)
  const small = disc({ x: 150, y: 100, width: 60, height: 60 }, [0, 0.4, 1])
  picture.print(small)
  picture.finish()
  const alone = printCells(small, geometry, new Uint8Array(geometry.across * geometry.down))
  for (let j = 0; j < geometry.down; j++)
    for (let i = 0; i < geometry.across; i++) assert.equal(picture.words[j * picture.stride + i], wordOf(alone[j * geometry.across + i]!))
  // Nothing at all: nothing to send.
  picture.begin(geometry)
  assert.equal(picture.finish(), false)
  assert.ok(picture.words.every((word) => word === 0))
})

test('single cells take their own ink, over what is there, and CLEAR clears one', () => {
  const geometry = printGeometry(300, 200, 2, 40, 40)
  const picture = new CellPicture()
  picture.begin(geometry)
  picture.print(flat(geometry, [0, 0, 0], 1))
  const { col0, row0 } = geometry
  const red = INK_NAMES.indexOf('red')
  const white = INK_NAMES.indexOf('white')
  const list = Int32Array.from([col0 + 20, row0 + 30, red, col0 + 21, row0 + 30, white, col0 + 22, row0 + 30, CLEAR, col0 - 50, row0 + 30, red, col0 + 23, row0 + 99999, white])
  picture.cells(list, 5)
  picture.finish()
  const at = (i: number, j: number) => picture.words[j * picture.stride + i]
  assert.equal(at(20, 30), wordOf(red))
  assert.equal(at(21, 30), wordOf(white))
  assert.equal(at(22, 30), 0)
  // Only the count given is read.
  picture.begin(geometry)
  picture.cells(list, 1)
  assert.ok(picture.finish())
  assert.equal(at(20, 30), wordOf(red))
  assert.equal(at(21, 30), 0)
  // The cell, and a clear one round it.
  assert.deepEqual([...picture.box], [19, 29, 22, 32])
})

test('a canvas that moves keeps every cell the field would give it: the sky it has read moves with it', () => {
  const picture = new CellPicture()
  const night = (geometry: PrintGeometry) => flat(geometry, [0, 0, 0], 1, 6)
  let last = printGeometry(640, 480, 2, 0, 300)
  picture.begin(last)
  picture.print(night(last), PRINT_SEED, 0)
  picture.finish()
  // Up the screen a little at a time, as the page scrolls it away, once a long way, and back.
  let moved = 0
  for (const y of [296, 288.5, 260, 255, 120, -200, 90, 97.5, 400]) {
    const geometry = printGeometry(640, 480, 2, 0, y)
    if (geometry.col0 !== last.col0 || geometry.row0 !== last.row0) moved++
    last = geometry
    picture.begin(geometry)
    picture.print(night(geometry), PRINT_SEED, 0)
    picture.finish()
    const fresh = printCells(night(geometry), geometry, new Uint8Array(geometry.across * geometry.down))
    for (let j = 0; j < geometry.down; j++)
      for (let i = 0; i < geometry.across; i++)
        assert.equal(picture.words[j * picture.stride + i], wordOf(fresh[j * geometry.across + i]!), `at ${y}: cell ${i}, ${j}`)
  }
  assert.ok(moved >= 3, `the window moved ${moved} times`)
})

test("a point of the canvas is in the cell printCellUnder names, the field's own", () => {
  for (const [dpr, originX, originY] of [
    [2, 0, 0],
    [2, 17.5, 333],
    [1, 4, -9],
  ] as const) {
    const geometry = printGeometry(200, 120, dpr, originX, originY)
    const out = new Int32Array(2)
    for (let n = 0; n < 500; n++) {
      const x = cellHash(n, 3, 1) * 200
      const y = cellHash(n, 4, 1) * 120
      printCellUnder(geometry, x, y, out)
      assert.deepEqual([...out], printCellAt(geometry, x * dpr, y * dpr))
    }
  }
})

test("the field's own density sets the cells, not the screen's", () => {
  // A canvas drawn at 2 on a screen of 3, as the field is: the same cells as the field's.
  const asField = printGeometry(300, 200, 2, 10, 10, { fieldDpr: 2 })
  assert.equal(asField.grainPx, 3)
  assert.equal(printGeometry(300, 200, 2, 10, 10, { fieldDpr: 2, grainPx: 4 }).grainPx, 4)
  const layer = createPrintLayer()
  assert.equal(layer.resize(300, 200, 2, 10, 10), true)
  const first = layer.geometry
  assert.equal(layer.resize(300, 200, 2, 10, 10), false)
  assert.equal(layer.geometry, first)
  // A move gives a new geometry; the one before is left as it was until the next move.
  assert.equal(layer.resize(300, 200, 2, 10, 40), true)
  const second = layer.geometry
  assert.notEqual(second, first)
  assert.equal(first!.originY, 10)
  assert.equal(second!.originY, 40)
  // The field drawing at 1, its cells 2 px: the layer's cells follow it, though the canvas is at 2.
  layer.setField({ dpr: 1, grainPx: 2 })
  assert.equal(layer.resize(300, 200, 2, 10, 40), true)
  assert.equal(layer.geometry!.fieldDpr, 1)
  assert.equal(layer.geometry!.grainPx, 2)
  layer.destroy()
})

test('a layer prints a frame on the CPU where there is no GPU, and lays it on in one go', () => {
  const geometry = printGeometry(320, 240, 2, 0, 0)
  const layer = createPrintLayer({ renderer: 'canvas2d' })
  layer.resize(320, 240, 2, 0, 0)
  const calls: string[] = []
  const target = {
    canvas: { width: 640, height: 480 },
    save: () => calls.push('save'),
    restore: () => calls.push('restore'),
    setTransform: () => calls.push('transform'),
    clearRect: () => calls.push('clear'),
    drawImage: () => calls.push('draw'),
  } as unknown as CanvasRenderingContext2D
  layer.begin({ time: 0 })
  layer.print(swells(geometry))
  layer.print(disc({ x: 40, y: 40, width: 100, height: 100 }, [1, 1, 1]))
  layer.cells(Int32Array.from([geometry.col0 + 50, geometry.row0 + 50, 3]), 1)
  layer.end(target, { clear: false })
  assert.equal(layer.kind, 'canvas2d')
  // No document here, so nothing is drawn, but nothing else is asked of the canvas either.
  assert.ok(!calls.includes('clear'))
  layer.destroy()
})
