// A project's name set as a picture, for a win that has no cover yet: white type on the night with a
// soft light behind it, which the cover print (coverPrint.ts) then prints like any other cover, so
// it sits among the real covers as one more plate of the same artwork.

/** How the name is set on its plate. */
const NAME_PLATE = {
  /** The print's own face, as the tiles' titles are set (--font-print). */
  family: '"Helvetica Neue", Helvetica, Arial, sans-serif',
  weight: 500,
  /** The most of the plate's width and height the type may take. */
  across: 0.66,
  down: 0.5,
  /** Line height, as a share of the type's size. */
  leading: 1.02,
  /** The most lines a long name is set on: it takes however many of them set it largest. */
  mostLines: 3,
  /** The light behind the type: how bright at its heart, and how far it reaches across the plate. */
  glow: 0.2,
  glowReach: 0.62,
} as const

/**
 * A name set on `count` lines (as few as it has words, if fewer), split between words where the
 * longest line comes out shortest, so the lines are as even as they can be.
 */
export function nameLines(name: string, count: number): string[] {
  const words = name.split(' ').filter(Boolean)
  if (count <= 1 || words.length <= 1) return [words.join(' ')]
  let best: string[] = [words.join(' ')]
  let longest = Infinity
  for (let cut = 1; cut < words.length; cut++) {
    const first = words.slice(0, cut).join(' ')
    const rest = nameLines(words.slice(cut).join(' '), count - 1)
    const lines = [first, ...rest]
    const length = Math.max(...lines.map((line) => line.length))
    if (length < longest) {
      best = lines
      longest = length
    }
  }
  return best
}

/** The name on a plate `width` × `height` px, as a picture to print; null where a canvas can't be had. */
export async function namePlate(name: string, width: number, height: number): Promise<ImageBitmap | null> {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) return null
  context.fillStyle = '#000'
  context.fillRect(0, 0, width, height)
  const glow = context.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, width * NAME_PLATE.glowReach)
  glow.addColorStop(0, `rgb(255 255 255 / ${NAME_PLATE.glow})`)
  glow.addColorStop(1, 'rgb(255 255 255 / 0)')
  context.fillStyle = glow
  context.fillRect(0, 0, width, height)

  const font = (size: number) => `${NAME_PLATE.weight} ${size}px ${NAME_PLATE.family}`
  context.font = font(100)
  // However many lines set the name largest, as wide and as tall as the plate allows.
  const settings = Array.from({ length: NAME_PLATE.mostLines }, (_, index) => {
    const lines = nameLines(name, index + 1)
    const widest = Math.max(...lines.map((line) => context.measureText(line).width), 1)
    return { lines, size: Math.min((100 * width * NAME_PLATE.across) / widest, (height * NAME_PLATE.down) / (lines.length * NAME_PLATE.leading)) }
  })
  const { lines, size } = settings.reduce((best, setting) => (setting.size > best.size ? setting : best))
  context.font = font(size)
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillStyle = '#fff'
  lines.forEach((line, index) => context.fillText(line, width / 2, height / 2 + (index - (lines.length - 1) / 2) * size * NAME_PLATE.leading))
  return createImageBitmap(canvas)
}
