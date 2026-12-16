// The page's side of painting the landing's held screen (heroPaint.ts): a job sent to the worker,
// one at a time, and what it painted handed back to be printed, so the page's own thread never
// waits on the painting. The worker makes the globe's maps and sends the page a copy, so the page
// can paint a frame itself, should it need to, without making its own. Where a worker can't be had, or
// fails, `offThread` is false and the page paints everything itself, as it did before there was one.

import { adoptGlobe, type GlobeMade } from './globeLight.ts'
import { arraysOf, type HeroJob, type HeroPainted, type HeroSize } from './heroPaint.ts'
import type { HeroMessage } from './heroPaint.worker.ts'

type Reply = { id: number; painted?: HeroPainted; made?: GlobeMade | null }

export class HeroPaintClient {
  private worker: Worker | null = null
  private next = 0
  /** The job out with the worker, and what to do with what it paints. */
  private pending: { id: number; then: (painted: HeroPainted) => void } | null = null
  /** Arrays printed and given back, to go to the worker with the next job. */
  private spares: Float32Array[] = []
  private madeThere = false
  private readonly onChange: () => void

  /** `onChange` is called whenever a job comes back, the maps are made, or the worker fails, so the page draws. */
  constructor(onChange: () => void) {
    this.onChange = onChange
    if (typeof Worker === 'undefined') return
    try {
      const worker = new Worker(new URL('./heroPaint.worker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = (event: MessageEvent<Reply>) => this.receive(event.data)
      worker.onerror = () => this.fallBack()
      this.worker = worker
    } catch {
      this.worker = null
    }
  }

  /** Whether the painting is done on another thread. */
  get offThread(): boolean {
    return this.worker !== null
  }

  /** Whether the worker has made the globe's maps, so the planet it paints is painted. */
  get ready(): boolean {
    return this.madeThere
  }

  /** Whether a job can be sent now: none is out. */
  get idle(): boolean {
    return this.pending === null
  }

  setSize(size: HeroSize): void {
    this.send({ kind: 'size', size })
  }

  /** Sends `job` to be painted, and calls `then` with what it painted when it comes back. One at a time: check `idle` first. */
  paint(job: HeroJob, then: (painted: HeroPainted) => void): void {
    if (this.pending || !this.worker) return
    const id = ++this.next
    this.pending = { id, then }
    const spares = this.spares
    this.spares = []
    this.send({ kind: 'job', id, job, spares }, spares.map((data) => data.buffer as ArrayBuffer))
  }

  /** Gives a painted job's arrays back, once printed and no longer read, to be painted into again. */
  recycle(painted: HeroPainted | null): void {
    if (!painted || !this.worker) return
    for (const data of arraysOf(painted)) if (data.length > 0 && !this.spares.includes(data)) this.spares.push(data)
  }

  /** Drops the job out, if any: what it paints comes back unprinted, and is given back. */
  forget(): void {
    if (this.pending) this.pending.then = (painted) => this.recycle(painted)
  }

  destroy(): void {
    this.worker?.terminate()
    this.worker = null
    this.pending = null
    this.spares = []
  }

  private send(message: HeroMessage, transfer: Transferable[] = []): void {
    this.worker?.postMessage(message, transfer)
  }

  private receive(reply: Reply): void {
    if (reply.id < 0) {
      if (reply.made) adoptGlobe(reply.made)
      this.madeThere = true
      this.onChange()
      return
    }
    const pending = this.pending
    if (!pending || pending.id !== reply.id || !reply.painted) return
    this.pending = null
    pending.then(reply.painted)
    this.onChange()
  }

  /** The worker failed: the page paints from here on, and makes the maps itself if they aren't made. */
  private fallBack(): void {
    this.destroy()
    this.onChange()
  }
}
