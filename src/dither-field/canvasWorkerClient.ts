// The CPU's field (canvasRenderer), drawn on a worker (canvasField.worker) into the page's own
// canvas, handed over to it: where WebGL2 isn't there, working out every cell took the page's
// thread for tens of milliseconds a frame and the scroll stuttered with it. The page goes on
// sending frames as before; while the worker is still drawing one, only the latest is kept, and it
// is sent the moment the worker is free, so the field is never more than a frame behind and the
// page is never held up by it.

import type { CanvasFieldFrame, CanvasFieldMessage, CanvasFieldReply } from './canvasField.worker'
import type { FieldFrame, FieldGeometry, FieldRenderer } from './renderer'

/** Whether the field can be drawn on a worker here: workers that take a canvas handed over from the page. */
export function canDrawOffThread(canvas: HTMLCanvasElement): boolean {
  return typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && 'transferControlToOffscreen' in canvas
}

export class CanvasWorkerFieldRenderer implements FieldRenderer {
  readonly kind = 'canvas2d'
  readonly canWarp = false
  readonly canPicture = false
  private readonly canvas: HTMLCanvasElement
  private readonly worker: Worker
  /** Whether the worker is drawing a frame, and the latest frame sent while it was. */
  private busy = false
  private next: FieldFrame | null = null
  /** Whether the cells have changed since they were last sent. */
  private cellsOwed = true

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    const offscreen = canvas.transferControlToOffscreen()
    this.worker = new Worker(new URL('./canvasField.worker.ts', import.meta.url), { type: 'module' })
    this.worker.onmessage = (event: MessageEvent<CanvasFieldReply>) => {
      if (event.data.kind === 'failed') {
        console.warn('[dither-field] The worker could not draw the field.')
        return
      }
      this.busy = false
      const next = this.next
      this.next = null
      if (next) this.send(next)
    }
    // A worker that has failed leaves the field as it was; it's never waited on.
    this.worker.onerror = (event) => {
      console.warn('[dither-field] The field worker failed.', event.message)
      this.busy = false
    }
    this.post({ kind: 'start', canvas: offscreen }, [offscreen])
  }

  setGeometry(geometry: FieldGeometry): void {
    // The worker sizes the drawing buffer; the page sizes the canvas on the screen.
    this.canvas.style.width = `${geometry.width}px`
    this.canvas.style.height = `${geometry.height}px`
    this.post({ kind: 'geometry', geometry })
    this.cellsOwed = true
  }

  draw(frame: FieldFrame): void {
    if (frame.cellsChanged) this.cellsOwed = true
    if (this.busy) {
      this.next = frame
      return
    }
    this.send(frame)
  }

  destroy(): void {
    this.worker.terminate()
  }

  private send(frame: FieldFrame): void {
    this.busy = true
    const owed = this.cellsOwed
    this.cellsOwed = false
    const sent: CanvasFieldFrame = {
      time: frame.time,
      cells: owed ? frame.cells.slice() : null,
      cellsChanged: owed,
      settings: frame.settings,
      reveal: frame.reveal,
      zone: frame.zone,
    }
    this.post({ kind: 'draw', frame: sent }, sent.cells ? [sent.cells.buffer] : [])
  }

  private post(message: CanvasFieldMessage, transfer: Transferable[] = []): void {
    this.worker.postMessage(message, transfer)
  }
}
