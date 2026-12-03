// Content dates are plain ISO days (yyyy-mm-dd). Everything here works in UTC so a date never
// slips a day in a browser west of Greenwich.

const DAY_MS = 86_400_000

const monthDay = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const month = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' })
const monthYear = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' })
const monthLong = new Intl.DateTimeFormat('en-US', { month: 'long', timeZone: 'UTC' })
const weekdayLong = new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' })

const parse = (iso: string) => new Date(`${iso}T00:00:00Z`)

/** Today in the visitor's time zone, as a UTC midnight. */
function today(): number {
  const now = new Date()
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
}

/** "Nov 12" */
export const formatDay = (iso: string) => monthDay.format(parse(iso))

/** "Jan 30–31", or "Feb 28–Mar 1" across months. */
export function formatRange(start: string, end: string): string {
  if (start === end) return formatDay(start)
  const a = parse(start)
  const b = parse(end)
  const sameMonth = a.getUTCMonth() === b.getUTCMonth() && a.getUTCFullYear() === b.getUTCFullYear()
  return sameMonth ? `${monthDay.format(a)}–${b.getUTCDate()}` : `${monthDay.format(a)}–${monthDay.format(b)}`
}

/** Parts for a calendar tile: { month: "Nov", day: 12, weekday: "Thu" }, plus the long names. */
export function dateParts(iso: string) {
  const date = parse(iso)
  return {
    month: month.format(date),
    day: date.getUTCDate(),
    weekday: weekday.format(date),
    monthLong: monthLong.format(date),
    weekdayLong: weekdayLong.format(date),
  }
}

/** "November 2026", for grouping a list by month. */
export const formatMonth = (iso: string) => monthYear.format(parse(iso))

/** Whole days from today until the date: 0 today, negative once it's past. */
export const daysUntil = (iso: string) => Math.round((parse(iso).getTime() - today()) / DAY_MS)

/** The ISO day `days` from today (negative for before it). */
export const isoInDays = (days: number) => new Date(today() + days * DAY_MS).toISOString().slice(0, 10)

/** The first of each month from `start`'s month through `end`'s, as ISO days with a short name: "Jan". */
export function monthsBetween(start: string, end: string): { iso: string; label: string }[] {
  const from = parse(start)
  const to = parse(end)
  const months: { iso: string; label: string }[] = []
  for (let year = from.getUTCFullYear(), index = from.getUTCMonth(); year < to.getUTCFullYear() || (year === to.getUTCFullYear() && index <= to.getUTCMonth()); index++) {
    if (index > 11) {
      index = 0
      year++
    }
    const iso = `${year}-${String(index + 1).padStart(2, '0')}-01`
    months.push({ iso, label: month.format(parse(iso)) })
    if (months.length > 36) break
  }
  return months
}

/**
 * When a night starts, in the visitor's own clock: its day, at the first time its time line gives
 * ("6:00–7:30 PM" is 6 PM), or the start of the day when it gives none.
 */
export function startsAt(date: string, time: string): number {
  const [year = 1970, monthIndex = 1, day = 1] = date.split('-').map(Number)
  const match = time.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i)
  let hours = 0
  let minutes = 0
  if (match) {
    hours = Number(match[1])
    minutes = Number(match[2] ?? 0)
    const meridiem = (match[3] ?? time.match(/\b(am|pm)\b/i)?.[1] ?? '').toLowerCase()
    if (meridiem === 'pm' && hours < 12) hours += 12
    if (meridiem === 'am' && hours === 12) hours = 0
  }
  return new Date(year, monthIndex - 1, day, hours, minutes).getTime()
}
