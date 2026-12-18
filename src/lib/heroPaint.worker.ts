// Paints the landing's held screen off the page's own thread (heroPaint.ts): the globe's maps and
// the city made as soon as it starts and a copy of the maps sent to the page, then a frame's job at
// a time as the page sends them. The pictures go back moved, not copied, and the
// page sends them back with its next job to be painted into again.

import { globeMade } from './globeLight.ts'
import { arraysOf, HeroPainter, type HeroJob, type HeroSize } from './heroPaint.ts'

export type HeroMessage = { kind: 'size'; size: HeroSize } | { kind: 'job'; id: number; job: HeroJob; spares: Float32Array[] }

const painter = new HeroPainter()

self.onmessage = (event: MessageEvent<HeroMessage>) => {
  const message = event.data
  if (message.kind === 'size') {
    painter.setSize(message.size)
    return
  }
  for (const spare of message.spares) painter.spares.give(spare)
  const painted = painter.paint(message.job)
  const transfer = arraysOf(painted).map((data) => data.buffer as ArrayBuffer)
  if (painted.cityCells) transfer.push(painted.cityCells.data.buffer as ArrayBuffer)
  if (painted.storyCells) transfer.push(painted.storyCells.data.buffer as ArrayBuffer)
  if (painted.planetCells) transfer.push(painted.planetCells.data.buffer as ArrayBuffer)
  self.postMessage({ id: message.id, painted }, { transfer })
}

// The maps take a second or so: made now, while the reader is still on the first screen.
painter.prepare()
self.postMessage({ id: -1, made: globeMade() })
