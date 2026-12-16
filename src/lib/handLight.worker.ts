// Reads the hand's picture and its outlines into the light the hand is painted by (handLight's
// prepareHandLight), off the page's own thread: it takes the best part of a second, and the page
// asks for it while the reader is scrolling. The arrays come back moved, not copied.

import { prepareHandLight } from './handLight.ts'
import type { Art } from './pixelHand.ts'

self.onmessage = (event: MessageEvent<{ art: Art; moves: boolean }>) => {
  const { art, moves } = event.data
  const light = prepareHandLight(art, moves)
  const transfer = [...new Set(Object.values(light).flatMap((value) => (ArrayBuffer.isView(value) ? [value.buffer as ArrayBuffer] : [])))]
  self.postMessage(light, { transfer })
}
