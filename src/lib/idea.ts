// The idea a reader types on the landing ("What do you want to build?"), and what the page needs
// to know to carry it: how it's tidied, how it's said after "Come build", how it travels to the
// join form, and how large it can be set in the room it has. Text only, kept in the page's memory.

/** The most characters an idea can be: a line's worth, which the sum can hold at any width. */
export const IDEA_MAX = 60

/** An idea as typed, on one line and no longer than it may be. A space still being typed is kept. */
export const tidyIdea = (text: string) => [...text.replace(/\s+/g, ' ').trimStart()].slice(0, IDEA_MAX).join('')

/** The idea as a thing to build, to follow "Come build": without "I want to make" before it or a full stop after. */
export const ideaAsThing = (idea: string) =>
  idea
    .trim()
    .replace(/^(?:i(?:['’]d| would)? (?:want|like) to |i wanna |to )?(?:build|make|create)\s+(?=\S)/i, '')
    .replace(/[\s.!,;:]+$/, '')

/** What the landing's ways to /join carry in the router's link state: never the address, never storage. */
export interface IdeaState {
  idea: string
}

/** The link state for an idea, or none without one. */
export const ideaState = (idea: string): IdeaState | undefined => (idea.trim() ? { idea: idea.trim() } : undefined)

/** The idea a link's state carries, if it does: the state is whatever the browser kept, so it's checked. */
export function ideaFrom(state: unknown): string {
  if (typeof state !== 'object' || state === null || !('idea' in state)) return ''
  return typeof state.idea === 'string' ? tidyIdea(state.idea).trim() : ''
}

/** The smallest an idea is set, as a share of a line of the sum, and how finely its size steps down to it. */
const SMALLEST = 0.5
const STEP = 0.02

/** How many lines words of these widths break into in `room`, a word longer than the room broken across it. */
export function linesOf(words: readonly number[], space: number, room: number): number {
  let lines = 1
  let at = 0
  for (const word of words) {
    if (at > 0 && at + space + word > room) {
      lines++
      at = 0
    }
    at += (at > 0 ? space : 0) + word
    while (at > room) {
      lines++
      at -= room
    }
  }
  return lines
}

/**
 * How large to set an idea, as a share of a line of the sum: the largest at which its lines,
 * broken as the browser breaks them, stand no taller than `rows` of the sum's lines. `measure`
 * gives a text's width in ems, `room` is the width it has, in ems of a line of the sum.
 */
export function fitIdea(text: string, measure: (text: string) => number, room: number, rows: number): number {
  const words = text.trim().split(/\s+/).map(measure)
  const space = measure(' ')
  for (let scale = 1; scale > SMALLEST; scale -= STEP) {
    if (linesOf(words, space, room / scale) * scale <= rows) return Math.round(scale * 100) / 100
  }
  return SMALLEST
}
