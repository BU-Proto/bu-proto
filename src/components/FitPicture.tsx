import { useState, type SyntheticEvent } from 'react'
import styles from './FitPicture.module.css'

/**
 * How far a picture's shape can be from its frame's and still fill it, cropped a little: a 3:2
 * photo in a 16:9 frame fills it. Past this it's shown whole instead (a square or tall flyer, a
 * phone screenshot), so nothing on it is cut off.
 */
const FILLS_WITHIN = 1.25

/**
 * A picture in a fixed frame (the frame is its parent: positioned, clipping). It fills the frame
 * when its shape is close to the frame's; otherwise it's shown whole, standing on a blurred copy
 * of itself that fills the rest, so a tall flyer in a wide card is never squeezed down to a strip.
 * Which one is decided once the picture's size is known.
 */
export function FitPicture({
  src,
  alt,
  loading = 'lazy',
  onError,
}: {
  src: string
  alt: string
  loading?: 'lazy' | 'eager'
  onError?: () => void
}) {
  const [whole, setWhole] = useState(false)

  const measure = (event: SyntheticEvent<HTMLImageElement>) => {
    const picture = event.currentTarget
    const frame = picture.clientWidth / picture.clientHeight
    const shape = picture.naturalWidth / picture.naturalHeight
    if (!(frame > 0) || !(shape > 0)) return
    setWhole(Math.max(shape / frame, frame / shape) > FILLS_WITHIN)
  }

  return (
    <>
      {whole && <img className={styles.backdrop} src={src} alt="" aria-hidden="true" draggable={false} />}
      <img
        className={styles.picture}
        data-picture
        data-whole={whole || undefined}
        src={src}
        alt={alt}
        loading={loading}
        decoding="async"
        draggable={false}
        onLoad={measure}
        onError={onError}
      />
    </>
  )
}
