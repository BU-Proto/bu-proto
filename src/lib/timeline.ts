// The sums behind the events page's timeline (components/EventTimeline): which events are still to
// come and which are over, how they fall into months, which one is a repeat of the night before it
// and can be shown small, and the one word of state each event carries beside its name.

import type { ProtoEvent } from '../../shared/api.ts'

/** What the timeline reads off an event. */
export type TimelineEvent = Pick<ProtoEvent, 'id' | 'kind' | 'title' | 'date' | 'text' | 'photo' | 'gallery' | 'inviteOnly'>

/** One month on the timeline: its first day as an ISO date ("2027-01-01"), and its events in order. */
export interface TimelineMonth<T> {
  month: string
  events: T[]
}

/** The words of state beside an event's name, by key; the content file gives each its label. */
export type TimelineTag = 'today' | 'next' | 'inviteOnly' | 'thisWeek' | 'photos'

const DAY_MS = 86_400_000

/** Whole days from `today` to `date`, both ISO days: 0 the same day, negative once it's past. */
export const daysBetween = (today: string, date: string) =>
  Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY_MS)

/** How close an event has to be to count as this week: today and the six days after it. */
const THIS_WEEK_DAYS = 6

/** A fireside: filed as one, or a panel from before the kind existed, named so in its title. */
export const isFireside = (event: Pick<ProtoEvent, 'kind' | 'title'>) =>
  event.kind === 'Fireside' || (event.kind === 'Panel' && /fireside/i.test(event.title))

/** Runs of events into months, in the order they come: each month once, where it starts. */
function byMonth<T extends TimelineEvent>(events: readonly T[]): TimelineMonth<T>[] {
  const months: TimelineMonth<T>[] = []
  for (const event of events) {
    const month = `${event.date.slice(0, 7)}-01`
    const last = months.at(-1)
    if (last?.month === month) last.events.push(event)
    else months.push({ month, events: [event] })
  }
  return months
}

/**
 * The timeline's two parts. What's coming, soonest first, in months; then what's over, newest
 * first, in months: both read away from today. An event tonight is still coming.
 */
export function splitTimeline<T extends TimelineEvent>(events: readonly T[], today: string) {
  const upcoming = events
    .filter((event) => event.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)
  const past = events
    .filter((event) => event.date < today)
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
  return { upcoming: byMonth(upcoming), past: byMonth(past), next: upcoming[0] ?? null }
}

/**
 * A repeat is the same kind of night as the one before it on the timeline, with the same words and
 * no photos of its own: the fifth build night of the term says nothing the first didn't. The
 * timeline shows a repeat as just its date, name and time, so a weekly run reads as a run.
 */
export function isRepeat(event: TimelineEvent, before: TimelineEvent | undefined): boolean {
  if (!before || before.kind !== event.kind) return false
  if (event.photo || (event.gallery ?? []).length > 0) return false
  return (event.text ?? '').trim() === (before.text ?? '').trim()
}

/**
 * The one word of state beside an event's name, or none. In order: it's tonight, it's the next
 * one, it's invite only, it's this week. Over, it says only that it has photos to look at.
 */
export function timelineTag(event: TimelineEvent, today: string, nextId: number | null): TimelineTag | null {
  const days = daysBetween(today, event.date)
  if (days < 0) return (event.gallery ?? []).length > 0 ? 'photos' : null
  if (days === 0) return 'today'
  if (event.id === nextId) return 'next'
  if (event.inviteOnly) return 'inviteOnly'
  if (days <= THIS_WEEK_DAYS) return 'thisWeek'
  return null
}

/**
 * How far down the screen the timeline is read from, as a fraction of its height, with the page
 * `left` pixels short of its end out of a screen `height` tall. Mid-page it's `at`; over the
 * page's last stretch it slides on down to the foot of the screen, so the last events light too
 * even when the page can't scroll them up to the usual line. Smooth both ways, so it never jumps.
 */
export function readLine(at: number, left: number, height: number, stretch: number): number {
  const into = Math.min(1, Math.max(0, 1 - left / Math.max(1, height * stretch)))
  const eased = into * into * (3 - 2 * into)
  return at + (FOOT_OF_SCREEN - at) * eased
}

/** Where the read line ends up at the very end of the page: just above the screen's foot. */
const FOOT_OF_SCREEN = 0.96

/**
 * How many of the marks down the line are lit, their offsets down the rail in order: every one the
 * read line has reached. `from` is the last count, where a scroll's small step starts looking.
 */
export function litCount(offsets: readonly number[], line: number, from = 0): number {
  let count = Math.min(Math.max(0, from), offsets.length)
  while (count < offsets.length && offsets[count]! <= line) count++
  while (count > 0 && offsets[count - 1]! > line) count--
  return count
}
