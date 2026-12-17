// Works out the landing's reassembly off the page's own thread (reassemble.ts): the planet's cells
// for a screen, ahead of the scroll, and then, as the scroll starts, the particles for the field's
// cells as they were read. The particles go back moved, not copied.

import { assembleFrom, assemblyArrays, targetsFor, type AssembleScreen, type AssembleTarget, type Targets } from './reassemble.ts'

export type AssembleMessage =
  | { kind: 'targets'; key: string; screen: AssembleScreen; target: AssembleTarget }
  | { kind: 'match'; id: number; key: string; pixels: Uint8Array; pixelWidth: number; pixelHeight: number }

let kept: { key: string; targets: Targets } | null = null

self.onmessage = (event: MessageEvent<AssembleMessage>) => {
  const message = event.data
  if (message.kind === 'targets') {
    if (kept?.key !== message.key) kept = { key: message.key, targets: targetsFor(message.screen, message.target) }
    return
  }
  if (!kept || kept.key !== message.key) {
    self.postMessage({ id: message.id, assembly: null })
    return
  }
  const assembly = assembleFrom(kept.targets, message.pixels, message.pixelWidth, message.pixelHeight)
  self.postMessage({ id: message.id, assembly }, { transfer: assemblyArrays(assembly).map((data) => data.buffer as ArrayBuffer) })
}
