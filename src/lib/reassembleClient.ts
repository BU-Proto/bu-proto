// The landing's reassembly worked out off the page's thread where it can be (reassemble.worker.ts),
// and on it where it can't: the planet's cells for the screen ahead of the scroll (prepare), then
// the particles from the field's cells as read when the scroll starts (match).

import { assembleFrom, targetsFor, type AssembleScreen, type AssembleTarget, type Assembly, type Targets } from './reassemble.ts'

/** What the planet's cells are worked out for: the screen and the cover on it, as numbers. */
const keyOf = (screen: AssembleScreen, target: AssembleTarget) =>
  [screen.width, screen.height, screen.dpr, screen.grainPx, target.cx, target.cy, target.r, target.reach].map((v) => Math.round(v * 100)).join()

export class Assembler {
  private worker: Worker | null = null
  private key = ''
  /** Without a worker: what to work the planet's cells out from, and them once worked out. */
  private pending: { screen: AssembleScreen; target: AssembleTarget } | null = null
  private targets: Targets | null = null
  private asked = 0
  private waiting = new Map<number, (assembly: Assembly | null) => void>()

  constructor() {
    try {
      this.worker = new Worker(new URL('./reassemble.worker.ts', import.meta.url), { type: 'module' })
      this.worker.onmessage = (event: MessageEvent<{ id: number; assembly: Assembly | null }>) => {
        const done = this.waiting.get(event.data.id)
        this.waiting.delete(event.data.id)
        done?.(event.data.assembly)
      }
      this.worker.onerror = () => this.fallBack()
    } catch {
      this.worker = null
    }
  }

  /** Whether the planet's cells have been asked for, for this screen and cover. */
  has(screen: AssembleScreen, target: Omit<AssembleTarget, 'picture'>) {
    return this.key === keyOf(screen, { ...target, picture: null })
  }

  /** Work out the planet's cells for a screen and a cover, its picture copied as it is now. */
  prepare(screen: AssembleScreen, target: AssembleTarget) {
    const key = keyOf(screen, target)
    if (key === this.key) return
    this.key = key
    const picture = target.picture && { ...target.picture, data: target.picture.data.slice(0, target.picture.width * target.picture.height * 4) }
    const kept = { screen: { ...screen }, target: { ...target, picture } }
    if (this.worker) this.worker.postMessage({ kind: 'targets', key, ...kept })
    else {
      this.pending = kept
      this.targets = null
    }
  }

  /** The particles from the field's pixels as read, for the screen and cover last prepared; null if none was. */
  match(pixels: Uint8Array, pixelWidth: number, pixelHeight: number, done: (assembly: Assembly | null) => void) {
    if (this.worker) {
      const id = ++this.asked
      this.waiting.set(id, done)
      this.worker.postMessage({ kind: 'match', id, key: this.key, pixels, pixelWidth, pixelHeight }, [pixels.buffer])
      return
    }
    if (!this.targets && this.pending) this.targets = targetsFor(this.pending.screen, this.pending.target)
    done(this.targets ? assembleFrom(this.targets, pixels, pixelWidth, pixelHeight) : null)
  }

  /** The worker failed: what it was asked is done here instead. */
  private fallBack() {
    this.worker?.terminate()
    this.worker = null
    this.key = ''
    for (const done of this.waiting.values()) done(null)
    this.waiting.clear()
  }

  destroy() {
    this.worker?.terminate()
    this.worker = null
    this.waiting.clear()
  }
}
