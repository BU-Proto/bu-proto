import { useMemo, useRef, useState, type SyntheticEvent } from 'react'
import { readablePicture } from '../../shared/pictures'
import { fillsFrame } from '../lib/coverPrint'
import { nameLines, namePlate } from '../lib/namePlate'
import styles from './FitPicture.module.css'
import { usePrint } from './usePrint'

/**
 * A picture in a fixed frame (the frame is its parent: positioned, clipping), printed in the site's
 * own art: the picture's light set in the field's inks and grain (lib/coverPrint.ts), so every
 * cover on a page reads as part of the one artwork. The picture itself stays under its print, as
 * a real <img> with its alt text, and shows as it is if the print can't be made. Hovering the link
 * it is in, or focusing that link from the keyboard, lifts the print off to show the picture's
 * true colours (any element marked data-print-reveal does this for the pictures inside it).
 *
 * It fills the frame when its shape is close to the frame's; otherwise it's shown whole, standing
 * on a blurred copy of itself that fills the rest, so a tall flyer in a wide card is never
 * squeezed down to a strip. Which one is decided once the picture's size is known, and the print
 * lays it out the same way.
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
  const readable = printed ? readablePicture(src) : src
  const [direct, setDirect] = useState(!printed)
  const shown = direct ? src : readable
  const source = useMemo(() => (direct ? null : { url: readable }), [direct, readable])
  usePrint(frameRef, canvasRef, direct ? null : readable, source, loaded)

  const measure = (event: SyntheticEvent<HTMLImageElement>) => {
    const picture = event.currentTarget
    setLoaded(true)
    setWhole(!fillsFrame(picture.naturalWidth / picture.naturalHeight, picture.clientWidth / picture.clientHeight))
    onLoad?.(picture)
  }

  const fail = () => {
    if (!direct && readable !== src) setDirect(true)
    else onError?.()
  }

  return (
    <div ref={frameRef} className={styles.frame}>
      {whole && <img className={styles.backdrop} src={shown} alt="" aria-hidden="true" draggable={false} />}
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
export function PrintedName({ name }: { name: string }) {
  const frameRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const source = useMemo(() => ({ draw: (width: number, height: number) => namePlate(name, width, height) }), [name])
  usePrint(frameRef, canvasRef, `name:${name}`, source, true)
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
