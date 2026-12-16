import { FOG } from './settings'

/**
 * Elements the trail should step back from so the copy stays legible.
 * `data-fog-clear="box"` clears the element's whole box (pills, buttons);
 * any other value clears just the line boxes of its text.
 */
export const CLEAR_SELECTOR = '[data-fog-clear]'

/**
 * Where the marked elements land on the character grid (cols × rows cells of cellW × cellH px):
 * the cells each of their boxes covers, as i0, i1, j0, j1, in order, written into `into`. Boxes off
 * the grid are left out, so text that moves off the screen leaves the list as it was. If given,
 * `extent` is set to how far up and down the screen the boxes run, on it or off it.
 */
export function clearBoxes(
  elements: Iterable<Element>,
  cols: number,
  rows: number,
  cellW: number,
  cellH: number,
  into: number[] = [],
  extent?: { top: number; bottom: number },
): number[] {
  into.length = 0
  if (extent) {
    extent.top = Infinity
    extent.bottom = -Infinity
  }
  const pad = FOG.CLEAR_PAD
  const add = (rect: DOMRect) => {
    if (rect.width <= 1 || rect.height <= 1) return
    if (extent) {
      extent.top = Math.min(extent.top, rect.top - pad)
      extent.bottom = Math.max(extent.bottom, rect.bottom + pad)
    }
    const i0 = Math.max(0, Math.floor((rect.left - pad) / cellW))
    const i1 = Math.min(cols - 1, Math.floor((rect.right + pad) / cellW))
    const j0 = Math.max(0, Math.floor((rect.top - pad) / cellH))
    const j1 = Math.min(rows - 1, Math.floor((rect.bottom + pad) / cellH))
    if (i1 < i0 || j1 < j0) return
    into.push(i0, i1, j0, j1)
  }
  for (const element of elements) {
    if (getComputedStyle(element).visibility !== 'visible') continue
    if (element.getAttribute('data-fog-clear') === 'box') {
      add(element.getBoundingClientRect())
    } else {
      const range = document.createRange()
      range.selectNodeContents(element)
      for (const rect of range.getClientRects()) add(rect)
    }
  }
  return into
}

/** Whether two lists of boxes (clearBoxes) are the same. */
export function sameBoxes(a: readonly number[], b: readonly number[]): boolean {
  if (a.length !== b.length) return false
  for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) return false
  return true
}

/**
 * Rasterize boxes (clearBoxes) onto the character grid, then blur and boost the coverage so the
 * trail fades out smoothly as it approaches text: 0 = no effect, 1 = fully cleared.
 */
export function clearMask(boxes: readonly number[], cols: number, rows: number): Float32Array {
  const coverage = new Float32Array(cols * rows)
  for (let b = 0; b < boxes.length; b += 4) {
    const [i0, i1, j0, j1] = [boxes[b]!, boxes[b + 1]!, boxes[b + 2]!, boxes[b + 3]!]
    for (let j = j0; j <= j1; j++) coverage.fill(1, j * cols + i0, j * cols + i1 + 1)
  }
  const blurred = boxBlur(coverage, cols, rows, FOG.CLEAR_BLUR)
  for (let k = 0; k < blurred.length; k++) {
    blurred[k] = Math.min(1, blurred[k] * FOG.CLEAR_GAIN)
  }
  return blurred
}

/** The clear mask of the marked elements, measured and rasterized at once (clearBoxes, clearMask). */
export function buildClearMask(
  elements: Iterable<Element>,
  cols: number,
  rows: number,
  cellW: number,
  cellH: number,
): Float32Array {
  return clearMask(clearBoxes(elements, cols, rows, cellW, cellH), cols, rows)
}

/** Separable box blur with clamped edges. */
function boxBlur(src: Float32Array, width: number, height: number, radius: number): Float32Array {
  const tmp = new Float32Array(src.length)
  const out = new Float32Array(src.length)
  const norm = 1 / (2 * radius + 1)
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      let sum = 0
      for (let o = -radius; o <= radius; o++) {
        const ii = i + o
        if (ii >= 0 && ii < width) sum += src[j * width + ii]
      }
      tmp[j * width + i] = sum * norm
    }
  }
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      let sum = 0
      for (let o = -radius; o <= radius; o++) {
        const jj = j + o
        if (jj >= 0 && jj < height) sum += tmp[jj * width + i]
      }
      out[j * width + i] = sum * norm
    }
  }
  return out
}
