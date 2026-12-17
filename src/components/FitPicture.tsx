import { useMemo, useRef, useState, type SyntheticEvent } from 'react'
import { readablePicture } from '../../shared/pictures'
import { COVER_FIT, fillsFrame } from '../lib/coverPrint'
import { nameLines, namePlate } from '../lib/namePlate'
import styles from './FitPicture.module.css'
import { usePrint } from './usePrint'

/**
 * A picture in a fixed frame (the frame is its parent: positioned, clipping), printed in the site's
 * own art: the picture's light set in the field's inks and grain (lib/coverPrint.ts), so every
 * cover on a page reads as part of the one artwork. The picture itself stays under its print, as
 * a real <img> with its alt text, and shows as it is if the print can't be made. Or, not printed,
 * it is simply the picture: the wins' covers are shown so.
 *
 * It fills the frame when its shape is close to the frame's; otherwise it's shown whole, standing
 * on a blurred copy of itself that fills the rest (printed), or centred on a mat of its own edge's
 * colour (not printed), so a tall flyer in a wide card is never squeezed down to a strip and a
 * screenshot's words are never cut. Which one is decided once the picture's size is known, and
 * the print lays it out the same way.
 */
export function FitPicture({
  src,
  alt,
  loading = 'lazy',
  printed = true,
  onLoad,
  onError,
}: {
  src: string
  alt: string
  /** Eager for a picture on the first screen, which is then fetched first too. */
  loading?: 'lazy' | 'eager'
  /** Printed in the site's inks (the default), or shown as it is: the wins' covers are shown as they are. */
  printed?: boolean
  /** Once the picture is in, with its own size known. */
  onLoad?: (picture: HTMLImageElement) => void
  onError?: () => void
}) {
  const frameRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [whole, setWhole] = useState(false)
  const [loaded, setLoaded] = useState(false)
  // A picture on Devpost's server is read through this site (shared/pictures.ts), so the print can
  // read it from the same download; if that fails, the picture is fetched from its own server and
  // shown plain.
  // Shown as it is, it is still read through this site, so its edge's colour can be read for its mat.
  const readable = readablePicture(src)
  const [direct, setDirect] = useState(false)
  const shown = direct ? src : readable
  const source = useMemo(() => (direct || !printed ? null : { url: readable }), [direct, printed, readable])
  usePrint(frameRef, canvasRef, direct || !printed ? null : readable, source, loaded)
  // Shown as it is and whole, the picture sits on a mat of its own edge's colour, not a blur of itself.
  const [mat, setMat] = useState<string | null>(null)

  const measure = (event: SyntheticEvent<HTMLImageElement>) => {
    const picture = event.currentTarget
    setLoaded(true)
    const within = printed ? COVER_FIT.fillsWithin : COVER_FIT.plainFillsWithin
    const fills = fillsFrame(picture.naturalWidth / picture.naturalHeight, picture.clientWidth / picture.clientHeight, within)
    setWhole(!fills)
    if (!printed && !fills) setMat(edgeColour(picture))
    onLoad?.(picture)
  }

  const fail = () => {
    if (!direct && readable !== src) setDirect(true)
    else onError?.()
  }

  return (
    <div ref={frameRef} className={styles.frame} style={mat ? { background: mat } : undefined}>
      {whole && printed && <img className={styles.backdrop} src={shown} alt="" aria-hidden="true" draggable={false} />}
      <img
        className={styles.picture}
        data-picture
        data-whole={whole || undefined}
        src={shown}
        alt={alt}
        loading={loading}
        fetchPriority={loading === 'eager' ? 'high' : undefined}
        decoding="async"
        draggable={false}
        onLoad={measure}
        onError={fail}
      />
      <canvas ref={canvasRef} className={styles.print} aria-hidden="true" />
    </div>
  )
}

/**
 * A project's name in place of a cover it doesn't have yet, printed as the covers are, so a win
 * without a photo is one more plate among the rest (lib/namePlate.ts). Hidden from screen
 * readers, which read the name in the tile's title. If the print can't be made, the name is set
 * as plain type in the frame instead.
 */
export function PrintedName({ name, printed = true }: { name: string; printed?: boolean }) {
  const frameRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const source = useMemo(() => ({ draw: (width: number, height: number) => namePlate(name, width, height) }), [name])
  usePrint(frameRef, canvasRef, printed ? `name:${name}` : null, source, true)
  return (
    <div ref={frameRef} className={styles.frame} aria-hidden="true">
      <span className={styles.name}>
        {nameLines(name, 2).map((line, index) => (
          <span key={index}>{line}</span>
        ))}
      </span>
      <canvas ref={canvasRef} className={styles.print} />
    </div>
  )
}

/** How many px a side the picture is drawn at to read its edge, and how many px in from the edge are read. */
const EDGE_READ = { size: 24, band: 2 } as const

/**
 * The average colour of a picture's outer band, for the mat it sits on when shown whole, so its
 * empty space reads as the picture's own ground. Null if the picture can't be read (one from
 * another server that doesn't allow it): the frame's own ground shows instead.
 */
function edgeColour(picture: HTMLImageElement): string | null {
  const { size, band } = EDGE_READ
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return null
  try {
    context.drawImage(picture, 0, 0, size, size)
    const { data } = context.getImageData(0, 0, size, size)
    const sum = [0, 0, 0]
    let count = 0
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        if (x >= band && x < size - band && y >= band && y < size - band) continue
        const at = (y * size + x) * 4
        sum[0]! += data[at]!
        sum[1]! += data[at + 1]!
        sum[2]! += data[at + 2]!
        count++
      }
    return `rgb(${sum.map((total) => Math.round(total / count)).join(' ')})`
  } catch {
    return null
  }
}
