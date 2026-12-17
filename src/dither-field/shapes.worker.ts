// Paints a moving shape (shapes.ts paintShape) off the page's own thread, a painting at a time, as
// the renderer asks for the one after next. The map comes back moved, not copied.

import { paintShape, type ShapeName } from './shapes.ts'

self.onmessage = (event: MessageEvent<{ key: string; name: ShapeName; time: number }>) => {
  const { key, name, time } = event.data
  const map = paintShape(name, time)
  self.postMessage({ key, map }, { transfer: [map.data.buffer as ArrayBuffer] })
}
