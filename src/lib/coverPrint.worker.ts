// Prints covers off the page's own thread (coverPrint.ts): fetches the picture (from the browser's
// cache, where the page's own <img> has just put it), lays it out in its frame as FitPicture does,
// draws it small, a pixel about a cell, and prints that into the cells. The print goes back to the
// page as a bitmap, moved, not copied.

import { COVER_FIT, placePicture, printCover } from './coverPrint.ts'

export type PrintMessage = {
  id: number
  /** The picture's address, readable by this site (shared/pictures.ts readablePicture), or the picture itself. */
  source: { url: string } | { bitmap: ImageBitmap }
  /** The plate in device px, and a cell's side in them. */
  width: number
  height: number
  grainPx: number
  /** Where on the field the plate's cells are read from (printCover), one place for each picture. */
  seed: number
}
export type PrintReply = { id: number; print: ImageBitmap | null }

/** How many px across the backdrop is drawn at before it is laid over the plate: so few that it comes out soft, as FitPicture's blur. */
const BACKDROP_ACROSS = 16

async function load(url: string) {
  const response = await fetch(url, { cache: 'force-cache' })
  if (!response.ok) throw new Error(`The picture answered ${response.status}.`)
  return createImageBitmap(await response.blob())
}

/** The picture laid out on a plate `across` × `down`, a pixel about a cell: its pixels, RGBA. */
function plate(picture: ImageBitmap, across: number, down: number) {
  const canvas = new OffscreenCanvas(across, down)
  const context = canvas.getContext('2d', { alpha: false, willReadFrequently: true })
  if (!context) throw new Error('No 2D canvas here.')
  context.imageSmoothingQuality = 'high'
  context.fillStyle = '#000'
  context.fillRect(0, 0, across, down)
  const { picture: box, backdrop } = placePicture(picture.width, picture.height, across, down)
  if (backdrop) {
    const scale = BACKDROP_ACROSS / across
    const small = new OffscreenCanvas(BACKDROP_ACROSS, Math.max(1, Math.round(down * scale)))
    small.getContext('2d')?.drawImage(picture, backdrop.x * scale, backdrop.y * scale, backdrop.width * scale, backdrop.height * scale)
    context.drawImage(small, 0, 0, across, down)
    context.globalAlpha = 1 - COVER_FIT.backdropLight
    context.fillRect(0, 0, across, down)
    context.globalAlpha = 1
  }
  context.drawImage(picture, box.x, box.y, box.width, box.height)
  return context.getImageData(0, 0, across, down).data
}

self.onmessage = async (event: MessageEvent<PrintMessage>) => {
  const { id, source, width, height, grainPx, seed } = event.data
  try {
    const picture = 'url' in source ? await load(source.url) : source.bitmap
    const across = Math.ceil(width / grainPx)
    const down = Math.ceil(height / grainPx)
    const pixels = plate(picture, across, down)
    picture.close()
    const printed = printCover(pixels, across, down, width, height, grainPx, seed)
    const print = await createImageBitmap(new ImageData(printed, width, height))
    self.postMessage({ id, print } satisfies PrintReply, { transfer: [print] })
  } catch {
    self.postMessage({ id, print: null } satisfies PrintReply)
  }
}
