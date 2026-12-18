// A check of the print layer (src/dither-field/printLayer.ts) in a real browser, before a release:
// the GPU and the CPU print the same cells, pixel for pixel, and a layer whose GPU context is lost
// goes on printing on the CPU, then on the GPU again once the context comes back. And the field's
// own renderer sets up on the GPU: a shader that no longer compiles drops it to the CPU's few
// frames a second without a word but a console warning.
//
// It drives a Chrome that is already running with its DevTools port open, in a tab of its own that
// it closes after, against the dev server (npm run dev), which serves the layer's source as is.
//
//   chrome --headless=new --remote-debugging-port=9222 &
//   npm run dev
//   node scripts/print-smoke.mjs
//
// Settings, all optional: SITE (the dev server, http://localhost:5173), CDP (Chrome's DevTools,
// http://127.0.0.1:9222). It prints what it found and ends with exit code 1 if anything is off.

const SITE = (process.env.SITE ?? 'http://localhost:5173').replace(/\/$/, '')
const CDP = (process.env.CDP ?? 'http://127.0.0.1:9222').replace(/\/$/, '')
const LIMIT_MS = 90_000

const timer = setTimeout(() => {
  console.error('print-smoke: no answer in time')
  process.exit(2)
}, LIMIT_MS)

const tab = await (await fetch(`${CDP}/json/new?about:blank`, { method: 'PUT' })).json()
const socket = new WebSocket(tab.webSocketDebuggerUrl)
await new Promise((resolve, reject) => {
  socket.addEventListener('open', resolve)
  socket.addEventListener('error', reject)
})
let id = 0
const waiting = new Map()
const problems = []
socket.addEventListener('message', (event) => {
  const message = JSON.parse(event.data)
  if (message.id && waiting.has(message.id)) {
    waiting.get(message.id)(message)
    waiting.delete(message.id)
  } else if (message.method === 'Runtime.exceptionThrown') problems.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text)
})
const send = (method, params = {}) =>
  new Promise((resolve) => {
    waiting.set(++id, resolve)
    socket.send(JSON.stringify({ id, method, params }))
  })

await send('Runtime.enable')
await send('Page.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 900, height: 700, deviceScaleFactor: 2, mobile: false })
// A page of the dev server's that runs nothing of its own: the layer's source, shown as text.
await send('Page.navigate', { url: `${SITE}/src/dither-field/printLayer.ts` })
await new Promise((resolve) => setTimeout(resolve, 1500))

// What runs in the page: the same frames printed by a layer on the GPU and one on the CPU, read
// back and compared.
const inPage = async () => {
  const print = await import('/src/dither-field/printLayer.ts')
  const dither = await import('/src/dither-field/dither.ts')
  const inks = new Set(dither.INKS.map(([r, g, b]) => (r << 16) | (g << 8) | b))
  const results = { webgl2: !!document.createElement('canvas').getContext('webgl2'), checks: [] }
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
  // An event, or after `ms` without it, false.
  const event = (target, name, ms) =>
    new Promise((resolve) => {
      const timer = setTimeout(() => resolve(false), ms)
      target.addEventListener(name, () => (clearTimeout(timer), resolve(true)), { once: true })
    })

  // Light for a canvas of `width` × `height` CSS px: a lit sphere, the warm and cool ramps, a cover
  // rising from none to all, and a band of the night ground; and single cells scattered over it.
  const scene = (width, height, turn) => {
    const sky = print.createLightImage({ x: 0, y: 0, width, height }, 3)
    for (let j = 0; j < sky.height; j++)
      for (let i = 0; i < sky.width; i++) {
        const k = (j * sky.width + i) * 4
        const x = i / sky.width
        const y = j / sky.height
        if (y < 0.2) sky.data.set([x, x * x, 0.2, 1], k)
        else if (y < 0.35) sky.data.set([0.1, 0.5 * x, x, 1], k)
        else if (y < 0.5) sky.data.set([1, 1, 1, x], k)
        else if (y > 0.85) sky.data.set([0, 0, 0, 1], k)
      }
    const r = Math.min(width, height) * 0.22
    const ball = print.createLightImage({ x: width * 0.55 - r, y: height * 0.62 - r, width: r * 2, height: r * 2 }, 1.5)
    for (let j = 0; j < ball.height; j++)
      for (let i = 0; i < ball.width; i++) {
        const dx = (i - ball.width / 2) / (ball.width / 2)
        const dy = (j - ball.height / 2) / (ball.height / 2)
        const d = dx * dx + dy * dy
        if (d >= 1) continue
        const lit = Math.max(0, -0.6 * dx - 0.5 * dy + 0.6 * Math.sqrt(1 - d)) * (0.8 + 0.2 * Math.sin(turn + i * 0.3))
        ball.data.set([lit * 0.9, lit * 0.8, 0.2 + lit, d > 0.9 ? (1 - d) * 10 : 1], (j * ball.width + i) * 4)
      }
    const geometry = print.printGeometry(width, height, 1)
    const list = new Int32Array(600 * 3)
    let count = 0
    for (let n = 0; n < 600; n++) {
      const at = print.printCellUnder(geometry, dither.cellHash(n, 1, 7) * width, dither.cellHash(n, 2, 7) * height)
      list[count * 3] = at[0]
      list[count * 3 + 1] = at[1]
      list[count * 3 + 2] = n % 9 === 0 ? print.CLEAR : (n * 5) % dither.INKS.length
      count++
    }
    return { images: [sky, ball], list, count }
  }

  const canvasOf = (width, height, dpr) => {
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    document.body.append(canvas)
    return canvas.getContext('2d', { willReadFrequently: true })
  }
  const frame = (layer, target, { images, list, count }, time) => {
    layer.begin({ time })
    for (const image of images) layer.print(image)
    layer.cells(list, count)
    layer.end(target)
  }
  // How many px differ between two canvases, and how many are neither clear nor an ink.
  const compare = (a, b) => {
    const pa = a.getImageData(0, 0, a.canvas.width, a.canvas.height).data
    const pb = b.getImageData(0, 0, b.canvas.width, b.canvas.height).data
    let differ = 0
    let offInk = 0
    let inked = 0
    for (let o = 0; o < pa.length; o += 4) {
      if (pa[o] !== pb[o] || pa[o + 1] !== pb[o + 1] || pa[o + 2] !== pb[o + 2] || pa[o + 3] !== pb[o + 3]) differ++
      for (const p of [pa, pb]) {
        if (p[o + 3] === 0) continue
        if (p[o + 3] !== 255 || !inks.has((p[o] << 16) | (p[o + 1] << 8) | p[o + 2])) offInk++
      }
      if (pa[o + 3]) inked++
    }
    return { differ, offInk, inked, px: pa.length / 4 }
  }
  const check = (name, a, b, extra = {}) => {
    const found = compare(a, b)
    // The cells match; where a px of the canvas falls exactly on the line between two cells, the
    // browser may draw the GPU's picture and the CPU's from either side of it. A few px in a million,
    // each alone, never a whole cell.
    const ok = found.inked > 1000 && found.offInk === 0 && found.differ <= found.px * 2e-5
    results.checks.push({ name, ok, ...found, ...extra })
  }

  for (const [width, height, dpr, x, y] of [
    [700, 460, 2, 0, 0],
    [700, 460, 2, 33.5, 180],
    [640, 400, 1, 12, 7],
    [520, 380, 3, 101, 77],
  ]) {
    const light = scene(width, height, 0)
    const gpu = print.createPrintLayer()
    const cpu = print.createPrintLayer({ renderer: 'canvas2d' })
    // A screen of 3 draws its canvases at 2, as the field does: the cells the field's.
    const drawn = Math.min(2, dpr)
    for (const layer of [gpu, cpu]) layer.resize(width, height, drawn, x, y)
    const a = canvasOf(width, height, drawn)
    const b = canvasOf(width, height, drawn)
    frame(gpu, a, light, 3.7)
    frame(cpu, b, light, 3.7)
    check(`a frame at dpr ${dpr}, origin ${x}, ${y}`, a, b, { gpu: gpu.kind, cpu: cpu.kind })
    // Moved down the screen, the light changed: printed afresh, nothing left of the last frame.
    const next = scene(width, height, 1.3)
    for (const layer of [gpu, cpu]) layer.resize(width, height, drawn, x + 3, y + 41)
    frame(gpu, a, next, 4.1)
    frame(cpu, b, next, 4.1)
    check(`moved, at dpr ${dpr}`, a, b, { gpu: gpu.kind, cpu: cpu.kind })
    gpu.destroy()
    cpu.destroy()
  }

  // Two layers' frames printed through each other on the one GPU context: each keeps its own.
  {
    const light = scene(600, 400, 0.5)
    const one = print.createPrintLayer()
    const two = print.createPrintLayer()
    const cpu = print.createPrintLayer({ renderer: 'canvas2d' })
    for (const layer of [one, two, cpu]) layer.resize(600, 400, 2, 0, 0)
    const a = canvasOf(600, 400, 2)
    const b = canvasOf(600, 400, 2)
    const c = canvasOf(600, 400, 2)
    one.begin({ time: 2 })
    one.print(light.images[0])
    two.begin({ time: 2 })
    two.print(light.images[1])
    two.cells(light.list, light.count)
    two.end(b)
    one.print(light.images[1])
    one.cells(light.list, light.count)
    one.end(a)
    frame(cpu, c, light, 2)
    check('two layers through each other', a, c, { gpu: one.kind })
    for (const layer of [one, two, cpu]) layer.destroy()
  }

  // The GPU's context lost, and given back.
  {
    const light = scene(700, 460, 2)
    const gpu = print.createPrintLayer()
    const cpu = print.createPrintLayer({ renderer: 'canvas2d' })
    for (const layer of [gpu, cpu]) layer.resize(700, 460, 2, 20, 30)
    const a = canvasOf(700, 460, 2)
    const b = canvasOf(700, 460, 2)
    frame(gpu, a, light, 1)
    frame(cpu, b, light, 1)
    check('before the context is lost', a, b, { gpu: gpu.kind })
    const shared = print.sharedPrinterCanvas()
    const lose = shared?.getContext('webgl2')?.getExtension('WEBGL_lose_context')
    if (!lose) results.checks.push({ name: 'the GPU context can be lost for the check', ok: false })
    else {
      const lost = event(shared, 'webglcontextlost', 3000)
      lose.loseContext()
      // Printed while it is going: the frame comes out on the CPU, the same.
      frame(gpu, a, light, 1)
      check('the frame the context is lost in', a, b, { gpu: gpu.kind })
      const wasLost = await lost
      frame(gpu, a, light, 1)
      check('while the context is lost', a, b, { gpu: gpu.kind, wasLost })
      results.checks.at(-1).ok &&= wasLost && gpu.kind === 'canvas2d'
      // Chrome gives a lost context back only a moment after it has told the page it is lost.
      await pause(100)
      const back = event(shared, 'webglcontextrestored', 5000)
      lose.restoreContext()
      const cameBack = await back
      frame(gpu, a, light, 1)
      check('once the context is back', a, b, { gpu: gpu.kind, cameBack })
      results.checks.at(-1).ok &&= cameBack && gpu.kind === 'webgl2'
      // A frame of two images and single cells, all on the GPU again.
      const next = scene(700, 460, 2.5)
      frame(gpu, a, next, 1.5)
      frame(cpu, b, next, 1.5)
      check('the next frame after', a, b, { gpu: gpu.kind })
      results.checks.at(-1).ok &&= gpu.kind === 'webgl2'
    }
    gpu.destroy()
    cpu.destroy()
  }

  // How long a frame of the whole screen takes each way, for the record.
  {
    const width = innerWidth
    const height = innerHeight
    const light = scene(width, height, 0)
    for (const [name, layer] of [
      ['gpu', print.createPrintLayer()],
      ['cpu', print.createPrintLayer({ renderer: 'canvas2d' })],
    ]) {
      layer.resize(width, height, 2, 0, 0)
      const target = canvasOf(width, height, 2)
      for (let k = 0; k < 5; k++) frame(layer, target, light, k)
      const times = []
      for (let k = 0; k < 30; k++) {
        const start = performance.now()
        frame(layer, target, light, k / 10)
        target.getImageData(0, 0, 1, 1)
        times.push(performance.now() - start)
      }
      times.sort((p, q) => p - q)
      results[`${name}FrameMs`] = +times[15].toFixed(2)
      layer.destroy()
    }
  }
  // The field's renderer: on the GPU, or its shader failed to compile and it fell back.
  {
    const { createFieldRenderer } = await import('/src/dither-field/renderer.ts')
    const canvas = document.createElement('canvas')
    const field = createFieldRenderer(canvas, () => {})
    results.checks.push({ name: 'the field draws on the GPU', ok: field.kind === 'webgl2', kind: field.kind })
    field.destroy()
  }
  results.ok = results.webgl2 && results.checks.every((c) => c.ok)
  return results
}

const reply = await send('Runtime.evaluate', { expression: `(${inPage.toString()})()`, awaitPromise: true, returnByValue: true })
const results = reply.result?.result?.value
if (!results) console.error('print-smoke: the page threw', JSON.stringify(reply.result?.exceptionDetails ?? reply).slice(0, 800))
else {
  for (const c of results.checks) {
    const { name, ok, ...rest } = c
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} ${JSON.stringify(rest)}`)
  }
  console.log(`webgl2: ${results.webgl2}; a whole-screen frame: GPU ${results.gpuFrameMs} ms, CPU ${results.cpuFrameMs} ms`)
}
if (problems.length) console.error('print-smoke: errors in the page\n' + problems.slice(0, 10).join('\n'))
await fetch(`${CDP}/json/close/${tab.id}`)
clearTimeout(timer)
process.exit(results?.ok && !problems.length ? 0 : 1)
