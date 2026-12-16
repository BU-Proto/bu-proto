// The sums behind the events page's calendar (components/EventCalendar): a month as weeks of days,
// Monday first; the events on each day; how far the calendar goes either way; and where each key
// takes the focus. Days are plain ISO days (yyyy-mm-dd) worked in UTC, as in lib/dates, so a day
// never slips in a browser west of Greenwich.

import { startsAt } from './dates.ts'

const DAY_MS = 86_400_000

const parse = (day: string) => new Date(`${day}T00:00:00Z`)
const isoOf = (date: Date) => date.toISOString().slice(0, 10)
const pad = (n: number) => String(n).padStart(2, '0')

/** How many months the calendar runs past the last one with something coming up. */
export const MONTHS_AFTER_LAST = 1

/** The first of the month a day is in: "2027-01-26" is in "2027-01-01". */
export const monthOf = (day: string) => `${day.slice(0, 7)}-01`

/** The first of the month `n` months after `month`, or before it for a negative `n`. */
export function addMonths(month: string, n: number): string {
  const date = parse(month)
  const index = date.getUTCFullYear() * 12 + date.getUTCMonth() + n
  const year = Math.floor(index / 12)
  return `${year}-${pad(index - year * 12 + 1)}-01`
}

/** The day `n` days after `day`, or before it for a negative `n`. */
export const addDays = (day: string, n: number) => isoOf(new Date(parse(day).getTime() + n * DAY_MS))

/** How many days the month has: February has 29 in a leap year (every fourth, but a century only every fourth century). */
export function daysInMonth(month: string): number {
  const date = parse(month)
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate()
}

/** The month's last day. */
export const lastDayOf = (month: string) => `${month.slice(0, 8)}${pad(daysInMonth(month))}`

/** Where a day falls in a week that starts on Monday: Monday is 0 and Sunday 6. */
export const weekdayIndex = (day: string) => (parse(day).getUTCDay() + 6) % 7

/**
 * The month as its weeks, Monday first: rows of seven days, with null for the days before the 1st
 * and after the last, which belong to the months either side and are left empty.
 */
export function monthWeeks(month: string): (string | null)[][] {
  const days: (string | null)[] = Array.from({ length: weekdayIndex(month) }, () => null)
  for (let k = 0; k < daysInMonth(month); k++) days.push(addDays(month, k))
  while (days.length % 7) days.push(null)
  const weeks: (string | null)[][] = []
  for (let k = 0; k < days.length; k += 7) weeks.push(days.slice(k, k + 7))
  return weeks
}

interface Dated {
  id: number
  date: string
  time: string
}

/** Soonest first: by day, then by the time it starts, then in the order the list has them. */
export const bySoonest = (a: Dated, b: Dated) =>
  a.date.localeCompare(b.date) || startsAt(a.date, a.time) - startsAt(b.date, b.time) || a.id - b.id

/** The events on each day, keyed by the day, each day's in the order they start. */
export function eventsByDay<T extends Dated>(events: readonly T[]): Map<string, T[]> {
  const days = new Map<string, T[]>()
  for (const event of [...events].sort(bySoonest)) {
    const list = days.get(event.date)
    if (list) list.push(event)
    else days.set(event.date, [event])
  }
  return days
}

/** The months the calendar can show, as the first of each: `first` through `last`. */
export interface Bounds {
  first: string
  last: string
}

/**
 * From this month, which nothing goes back past, to a month after the last one with something
 * coming up, so the far end shows that nothing is planned after it yet.
 */
export function calendarBounds(today: string, events: readonly { date: string }[]): Bounds {
  const latest = events.reduce((last, event) => (event.date > last ? event.date : last), today)
  return { first: monthOf(today), last: addMonths(monthOf(latest), MONTHS_AFTER_LAST) }
}

/** The day held inside the calendar's months. */
export function clampDay(day: string, bounds: Bounds): string {
  if (day < bounds.first) return bounds.first
  const last = lastDayOf(bounds.last)
  return day > last ? last : day
}

/** The day with the same number in another month, or that month's last day if it's shorter. */
export function sameDayIn(month: string, day: string): string {
  return `${month.slice(0, 8)}${pad(Math.min(Number(day.slice(8, 10)), daysInMonth(month)))}`
}

/**
 * Where a key in the grid takes the focus from `day`, held inside the calendar's months, or null
 * for a key the grid doesn't use. The arrows go a day or a week, Home and End to the week's
 * Monday and Sunday (within the month, since the days either side are empty), and Page Up and
 * Page Down a month, to the same day or the nearest one that month has.
 */
export function dayForKey(day: string, key: string, bounds: Bounds): string | null {
  const month = monthOf(day)
  let to: string
  switch (key) {
    case 'ArrowLeft':
      to = addDays(day, -1)
      break
    case 'ArrowRight':
      to = addDays(day, 1)
      break
    case 'ArrowUp':
      to = addDays(day, -7)
      break
    case 'ArrowDown':
      to = addDays(day, 7)
      break
    case 'Home': {
      const monday = addDays(day, -weekdayIndex(day))
      to = monday < month ? month : monday
      break
    }
    case 'End': {
      const sunday = addDays(day, 6 - weekdayIndex(day))
      const last = lastDayOf(month)
      to = sunday > last ? last : sunday
      break
    }
    case 'PageUp':
      to = sameDayIn(addMonths(month, -1), day)
      break
    case 'PageDown':
      to = sameDayIn(addMonths(month, 1), day)
      break
    default:
      return null
  }
  return clampDay(to, bounds)
}

/**
 * Where the calendar opens: on the next event's day, in its month. With nothing coming up, on
 * today.
 */
export function openingDay(today: string, events: readonly Dated[]): string {
  const next = events.filter((event) => event.date >= today).sort(bySoonest)[0]
  return next?.date ?? today
}

/**
 * The day in a month the grid's focus rests on when the month comes up: the selected day if it's
 * in it, then today, then the month's first day with an event, then the 1st.
 */
export function restingDay(month: string, selected: string, today: string, eventDays: Iterable<string>): string {
  if (monthOf(selected) === month) return selected
  if (monthOf(today) === month) return today
  for (const day of [...eventDays].sort()) if (monthOf(day) === month) return day
  return month
}

/** The first event after `day` that hasn't happened yet, for a day with nothing on. */
export function nextAfter<T extends Dated>(events: readonly T[], day: string, today: string): T | undefined {
  const from = day < today ? addDays(today, -1) : day
  return events.filter((event) => event.date > from).sort(bySoonest)[0]
}
