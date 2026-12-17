import { useState, type CSSProperties } from 'react'
import { nameLines } from '../lib/namePlate'
import styles from './Picture.module.css'

/** The shape a picture is shown at: its own, unless it's very long or very tall. */
const shown = (shape: number) => Math.min(2.1, Math.max(0.75, shape))

/**
 * A plain picture, the way the site shows one: whole, unfiltered, in a frame of its own shape, or
 * filling a frame of `shape` (width over height) where a row needs them alike. When there is no
 * picture, or it doesn't load, the thing's `name` stands there on a flat ink instead. `rounded` is
 * for one picture beside text; pictures in a wall or at the screen's edge keep square corners.
 */
export function Picture({
  src,
  alt,
  name,
  shape,
  rounded = false,
  eager = false,
  className = '',
  whole = false,
  onShape,
}: {
  src: string | null | undefined
  alt: string
  name: string
  shape?: number
  rounded?: boolean
  /** For a picture on the first screen. */
  eager?: boolean
  className?: string
  /** Never trimmed, however long or tall: a diagram or a phone's screen, read to its edges. */
  whole?: boolean
  /** The shape it's shown at, once the picture is in: for a row that shares its width out by shape. */
  onShape?: (shape: number) => void
}) {
  // Remembered by address, so a frame whose picture changes tries the new one.
  const [gone, setGone] = useState<string | null>(null)
  const [made, setMade] = useState(1.5)
  const frame = `${styles.frame} ${className}`.trim()
  const ratio = shape ?? (whole ? made : shown(made))
  if (!src || gone === src) {
    const lines = nameLines(name, name.length <= 8 ? 1 : 2)
    const letters = Math.max(4, ...lines.map((line) => line.length))
    return (
      <div className={frame} data-named="" data-rounded={rounded || undefined} style={{ '--shape': shape ?? 1.5, '--letters': letters } as CSSProperties} aria-hidden="true">
        <p className={styles.name}>
          {lines.map((line, index) => (
            <span key={index}>{line}</span>
          ))}
        </p>
      </div>
    )
  }
  return (
    <div className={frame} data-rounded={rounded || undefined} style={{ '--shape': ratio } as CSSProperties}>
      <img
        src={src}
        alt={alt}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        // Some pictures are hotlinked: their servers aren't told which page they're on.
        referrerPolicy="no-referrer"
        draggable={false}
        onLoad={({ currentTarget }) => {
          const own = currentTarget.naturalWidth / currentTarget.naturalHeight
          setMade(own)
          onShape?.(shape ?? (whole ? own : shown(own)))
        }}
        onError={() => setGone(src)}
      />
    </div>
  )
}
