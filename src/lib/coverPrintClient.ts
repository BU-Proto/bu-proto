// The page's side of the cover prints (coverPrint.worker.ts): one worker for all of them, each
// print asked for once per picture and size, and kept, so a cover that comes back on screen, or a
// page that is opened again, is drawn at once from what was printed before.

import type { PrintMessage, PrintReply } from './coverPrint.worker.ts'
import { printDpr, printGrainPx } from './coverPrint.ts'

/** What a print is made from: a picture's readable address, or a picture drawn on the page for the plate's size in device px. */
export type PrintSource = { url: string } | { draw: (width: number, height: number) => Promise<ImageBitmap | null> }

/** A print asked for: what it is of (`name`, the same for every size), the source, and the frame in CSS px. */
export type PrintRequest = { name: string; source: PrintSource; width: number; height: number }

/**
 * How many bytes of prints are kept, four to a px: enough for a page of covers and the last page's
 * (a landing tile is about 3 MB on a 2x screen, a win's full-screen opener about 20 MB).
 */
const KEPT_BYTES = 48 * 1024 * 1024

const kept = new Map<string, ImageBitmap | null>()
let keptBytes = 0
const asked = new Map<string, Promise<ImageBitmap | null>>()
const waiting = new Map<number, (print: ImageBitmap | null) => void>()
let lastId = 0
let worker: Worker | null | undefined

/** The plate's size in device px and its key, for the screen as it is now. */
export function plateOf(request: Omit<PrintRequest, 'source'>) {
  const dpr = printDpr(window.devicePixelRatio)
  const width = Math.round(request.width * dpr)
  const height = Math.round(request.height * dpr)
  return { width, height, grainPx: printGrainPx(dpr), key: `${request.name}|${width}x${height}` }
}

function workerOf() {
  if (worker !== undefined) return worker
  try {
    if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') throw new Error('No canvas off the page here.')
    worker = new Worker(new URL('./coverPrint.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (event: MessageEvent<PrintReply>) => {
      waiting.get(event.data.id)?.(event.data.print)
      waiting.delete(event.data.id)
    }
    // A worker that fails to start answers nothing: every print waiting on it is given up, and so is printing.
    worker.onerror = () => {
      for (const done of waiting.values()) done(null)
      waiting.clear()
      worker?.terminate()
      worker = null
    }
  } catch {
    worker = null
  }
  return worker
}

/** A whole number for a picture's name, the same every time: where on the field its print's cells are read from. */
function seedOf(name: string) {
  let hash = 0
  for (let i = 0; i < name.length; i++) hash = (Math.imul(hash, 31) + name.charCodeAt(i)) >>> 0
  return hash
}

const bytesOf = (print: ImageBitmap | null | undefined) => (print ? print.width * print.height * 4 : 0)

/** Keeps a print, letting the ones kept longest go once they come to more than KEPT_BYTES. */
function keep(key: string, print: ImageBitmap | null) {
  keptBytes -= bytesOf(kept.get(key))
  kept.delete(key)
  kept.set(key, print)
  keptBytes += bytesOf(print)
  for (const [oldest, bitmap] of kept) {
    if (keptBytes <= KEPT_BYTES || oldest === key) break
    kept.delete(oldest)
    keptBytes -= bytesOf(bitmap)
    bitmap?.close()
  }
}

/** The print of this picture at this size if it was made before (null if it could not be), or undefined. */
export function keptPrint(key: string): ImageBitmap | null | undefined {
  return kept.get(key)
}

/** The print of a picture for its frame, made once; null when it can't be (the page shows the plain picture). */
export function requestPrint(request: PrintRequest): Promise<ImageBitmap | null> {
  const { width, height, grainPx, key } = plateOf(request)
  const done = kept.get(key)
  if (done !== undefined) return Promise.resolve(done)
  const pending = asked.get(key)
  if (pending) return pending
  const print = (async () => {
    const thread = workerOf()
    if (!thread || width < 1 || height < 1) return null
    const source = 'url' in request.source ? { url: new URL(request.source.url, location.href).href } : await request.source.draw(width, height).then((bitmap) => bitmap && { bitmap })
    if (!source) return null
    const id = ++lastId
    const message: PrintMessage = { id, source, width, height, grainPx, seed: seedOf(request.name) }
    return new Promise<ImageBitmap | null>((resolve) => {
      waiting.set(id, resolve)
      thread.postMessage(message, 'bitmap' in source ? [source.bitmap] : [])
    })
  })().catch(() => null)
  asked.set(key, print)
  void print.then((bitmap) => {
    asked.delete(key)
    keep(key, bitmap)
  })
  return print
}
