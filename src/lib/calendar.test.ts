// npm test: the events page's calendar lays a month out Monday first, knows its leap years, puts
// each event on its day in the order they start, stays inside its months and moves the focus the
// way a date grid's keys do.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  addMonths,
  calendarBounds,
  dayForKey,
  daysInMonth,
  eventsByDay,
  monthWeeks,
  nextAfter,
  openingDay,
  restingDay,
  weekdayIndex,
} from './calendar.ts'

const night = (id: number, date: string, time = '7:00–9:00 PM') => ({ id, date, time, title: `Night ${id}` })

test('weeks start on Monday, with the days of the months either side left empty', () => {
  // June 2026 starts on a Monday: no empty days in front, and five weeks.
  const june = monthWeeks('2026-06-01')
  assert.equal(june.length, 5)
  assert.equal(june[0][0], '2026-06-01')
  assert.deepEqual(june[4], ['2026-06-29', '2026-06-30', null, null, null, null, null])

  // January 2027 starts on a Friday: four empty days, then the 1st, and the 31st a Sunday.
  const january = monthWeeks('2027-01-01')
  assert.deepEqual(january[0], [null, null, null, null, '2027-01-01', '2027-01-02', '2027-01-03'])
  assert.equal(january.at(-1)?.[6], '2027-01-31')

  // A Sunday 1st sits in the last column: August 2027 runs to six weeks.
  const august = monthWeeks('2027-08-01')
  assert.equal(weekdayIndex('2027-08-01'), 6)
  assert.equal(august.length, 6)
  for (const week of [...june, ...january, ...august]) assert.equal(week.length, 7)
})

test('February has 29 days in a leap year, and a century is one only every fourth', () => {
  assert.equal(daysInMonth('2027-02-01'), 28)
  assert.equal(daysInMonth('2028-02-01'), 29)
  assert.equal(daysInMonth('2100-02-01'), 28)
  assert.equal(daysInMonth('2000-02-01'), 29)
  assert.equal(monthWeeks('2028-02-01').flat().filter(Boolean).length, 29)
  assert.equal(daysInMonth('2026-12-01'), 31)
  assert.equal(daysInMonth('2027-04-01'), 30)
})

test('months roll over the year either way', () => {
  assert.equal(addMonths('2026-12-01', 1), '2027-01-01')
  assert.equal(addMonths('2027-01-01', -1), '2026-12-01')
  assert.equal(addMonths('2026-11-01', 14), '2028-01-01')
})

test('each day holds its own events, in the order they start', () => {
  const days = eventsByDay([night(3, '2027-02-04', '8:00 PM'), night(1, '2027-01-26'), night(2, '2027-02-04', '6:30–8:30 PM')])
  assert.deepEqual([...days.keys()], ['2027-01-26', '2027-02-04'])
  assert.deepEqual(
    days.get('2027-02-04')?.map((event) => event.id),
    [2, 3],
  )
  assert.equal(days.get('2027-03-01'), undefined)
})

test('the calendar runs from this month to a month past the last one with something on', () => {
  const events = [night(1, '2026-12-03'), night(2, '2027-01-26'), night(3, '2027-04-22')]
  assert.deepEqual(calendarBounds('2026-12-16', events), { first: '2026-12-01', last: '2027-05-01' })
  // Nothing coming up: this month and the next.
  assert.deepEqual(calendarBounds('2026-12-16', [night(1, '2026-12-03')]), { first: '2026-12-01', last: '2027-01-01' })
})

test('the keys move a day, a week, to the week’s ends and a month, and stop at the calendar’s ends', () => {
  const bounds = { first: '2026-12-01', last: '2027-05-01' }
  assert.equal(dayForKey('2027-01-26', 'ArrowRight', bounds), '2027-01-27')
  assert.equal(dayForKey('2027-01-31', 'ArrowRight', bounds), '2027-02-01')
  assert.equal(dayForKey('2027-01-26', 'ArrowUp', bounds), '2027-01-19')
  assert.equal(dayForKey('2027-01-26', 'ArrowDown', bounds), '2027-02-02')
  // Tuesday the 26th: its week runs Monday the 25th to Sunday the 31st.
  assert.equal(dayForKey('2027-01-26', 'Home', bounds), '2027-01-25')
  assert.equal(dayForKey('2027-01-26', 'End', bounds), '2027-01-31')
  // The 1st is a Friday: Home stays in January rather than going back into December.
  assert.equal(dayForKey('2027-01-02', 'Home', bounds), '2027-01-01')
  assert.equal(dayForKey('2027-04-29', 'End', bounds), '2027-04-30')
  // A month on, to the same day, or the last one a shorter month has.
  assert.equal(dayForKey('2027-01-26', 'PageDown', bounds), '2027-02-26')
  assert.equal(dayForKey('2027-01-31', 'PageDown', bounds), '2027-02-28')
  assert.equal(dayForKey('2027-03-31', 'PageUp', bounds), '2027-02-28')
  // Never before this month, never past the last one.
  assert.equal(dayForKey('2026-12-01', 'ArrowLeft', bounds), '2026-12-01')
  assert.equal(dayForKey('2026-12-10', 'PageUp', bounds), '2026-12-01')
  assert.equal(dayForKey('2027-05-28', 'ArrowDown', bounds), '2027-05-31')
  assert.equal(dayForKey('2027-05-20', 'PageDown', bounds), '2027-05-31')
  assert.equal(dayForKey('2027-01-26', 'a', bounds), null)
})

test('it opens on the next event’s day, or today with nothing coming up', () => {
  const events = [night(1, '2026-12-03'), night(3, '2027-04-22'), night(2, '2027-01-26')]
  assert.equal(openingDay('2026-12-16', events), '2027-01-26')
  assert.equal(openingDay('2027-01-26', events), '2027-01-26')
  assert.equal(openingDay('2027-05-01', events), '2027-05-01')
})

test('a new month rests the focus on the selected day, today, its first event or the 1st', () => {
  const eventDays = ['2027-04-22', '2027-02-04']
  assert.equal(restingDay('2027-01-01', '2027-01-26', '2026-12-16', eventDays), '2027-01-26')
  assert.equal(restingDay('2026-12-01', '2027-01-26', '2026-12-16', eventDays), '2026-12-16')
  assert.equal(restingDay('2027-02-01', '2027-01-26', '2026-12-16', eventDays), '2027-02-04')
  assert.equal(restingDay('2027-03-01', '2027-01-26', '2026-12-16', eventDays), '2027-03-01')
})

test('an empty day points on to the next event that hasn’t happened yet', () => {
  const events = [night(1, '2026-12-03'), night(2, '2027-01-26'), night(3, '2027-02-04')]
  assert.equal(nextAfter(events, '2026-12-20', '2026-12-16')?.id, 2)
  assert.equal(nextAfter(events, '2027-01-26', '2026-12-16')?.id, 3)
  // A day already gone points to what's next from today, not to an event that's over.
  assert.equal(nextAfter(events, '2026-12-01', '2026-12-16')?.id, 2)
  assert.equal(nextAfter(events, '2027-02-04', '2026-12-16'), undefined)
})
