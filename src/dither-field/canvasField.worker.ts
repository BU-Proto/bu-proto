// The field drawn on the CPU (canvasRenderer) on a thread of its own, where WebGL2 isn't there to
// draw it. Working every cell out takes tens of milliseconds a frame; on the page's own thread that
// held up the scroll every time it ran, so here the page hands its canvas over (canvasWorkerClient)
// and this draws into it, a frame at a time, while the page scrolls on. It says when each frame is
// done, and the page sends the latest one it has then, so nothing ever queues up behind it.

import { CanvasFieldRenderer } from './canvasRenderer'
import type { FieldFrame, FieldGeometry } from './renderer'

/** A frame as it crosses to this thread: the cells only when they have changed since the last one sent. */
export type CanvasFieldFrame = Omit<FieldFrame, 'cells' | 'warp' | 'picture' | 'cut'> & { cells: Uint8Array | null }

export type CanvasFieldMessage =
  | { kind: 'start'; canvas: OffscreenCanvas }
  | { kind: 'geometry'; geometry: FieldGeometry }
  | { kind: 'draw'; frame: CanvasFieldFrame }
  | { kind: 'read'; id: number }

export type CanvasFieldReply = { kind: 'drawn' } | { kind: 'failed' } | { kind: 'read'; id: number; pixels: Uint8Array; geometry: FieldGeometry }

let renderer: CanvasFieldRenderer | null = null
/** The cells as last sent: a frame that didn't send them uses these. */
let cells: Uint8Array = new Uint8Array(0)

self.onmessage = (event: MessageEvent<CanvasFieldMessage>) => {
  const message = event.data
  if (message.kind === 'start') {
    const ctx = message.canvas.getContext('2d')
    if (!ctx) {
      self.postMessage({ kind: 'failed' } satisfies CanvasFieldReply)
      return
    }
    renderer = new CanvasFieldRenderer(message.canvas, ctx)
    return
  }
  if (!renderer) return
  if (message.kind === 'geometry') {
    renderer.setGeometry(message.geometry)
    return
  }
  if (message.kind === 'read') {
    const id = message.id
    renderer.read((pixels, geometry) => self.postMessage({ kind: 'read', id, pixels, geometry } satisfies CanvasFieldReply, { transfer: [pixels.buffer as ArrayBuffer] }))
    return
  }
  const { frame } = message
  if (frame.cells) cells = frame.cells
  renderer.draw({ ...frame, cells, warp: null })
  self.postMessage({ kind: 'drawn' } satisfies CanvasFieldReply)
}
