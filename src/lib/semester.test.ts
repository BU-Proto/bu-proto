import assert from 'node:assert/strict'
import { test } from 'node:test'
import { RHYTHM, SEMESTER } from '../content/home.ts'
import { holdAt, horizonAt, lightAt, lightFor, namedAt, paintSemester, sunAt, travel, TRAVEL, VIEW, viewAt, weekAt, type SemesterWeeks } from './semester.ts'

const weeksOf = (what: string) => RHYTHM.find((beat) => beat.what === what)?.weeks ?? []
const semester: SemesterWeeks = { weeks: SEMESTER.weeks, trips: weeksOf('Hackathon trip'), firesides: weeksOf('Fireside'), demo: weeksOf('Demo night')[0] ?? 0 }

test('the content still has the beats the picture is drawn from', () => {
  assert.equal(semester.trips.length, 3)
  assert.ok(semester.firesides.length > 0)
  assert.equal(semester.demo, SEMESTER.weeks)
})

test('the light only ever goes forward down the hold, and a week can be gone back to', () => {
  let last = -1
  for (let hold = 0; hold <= 1; hold += 0.01) {
    const week = weekAt(hold)
    assert.ok(week > last)
    last = week
  }
  for (let week = 0; week <= 14; week++) assert.ok(Math.abs(weekAt(holdAt(week)) - week) < 1e-9)
})

test('every first-year beat is named in turn, each on a week it lands on', () => {
  const beats = RHYTHM.filter((beat) => !beat.later)
  const first = [1, 2, 4, 14]
  beats.forEach((beat, index) => {
    assert.equal(namedAt(first[index]!), index + 1)
    assert.ok(beat.weeks.includes(first[index]!), beat.what)
  })
  for (const trip of semester.trips) assert.equal(namedAt(trip), 3)
  assert.equal(namedAt(0), 0)
})

test('a flick glides to where it lands: never past it, never faster than the light goes', () => {
  const light = { week: 0, speed: 0 }
  let last = 0
  let seconds = 0
  while (light.week < 13.99) {
    travel(light, 14, 1 / 60)
    assert.ok(light.week >= last && light.week <= 14.001)
    assert.ok((light.week - last) * 60 <= TRAVEL.fastest + 1e-6)
    last = light.week
    seconds += 1 / 60
    assert.ok(seconds < 8)
  }
  assert.ok(seconds > 2.5)
})

test('a slow frame does not throw the light', () => {
  const light = { week: 0, speed: 0 }
  for (let k = 0; k < 60; k++) travel(light, 4, 0.25)
  assert.ok(Math.abs(light.week - 4) < 1e-3)
})

test('the shape is the rhythm: a wave a week, a crest a trip, and demo night over them all', () => {
  const up = (week: number) => -horizonAt(semester, week, week)
  assert.ok(up(1) > up(0.5) && up(1) > up(1.5))
  for (const trip of semester.trips) {
    assert.ok(up(trip) > up(trip - 2) + 0.06)
    assert.ok(up(trip) > up(trip + 2) || trip + 2 === semester.demo)
  }
  assert.ok(lightAt(6, 6) > lightAt(2, 6) && lightAt(2, 6) > lightAt(10, 6))
  assert.equal(sunAt(semester, 12), 0)
  assert.equal(sunAt(semester, 14), 1)
})

test('a wide screen shows the whole semester and a narrow one keeps the light on it', () => {
  assert.equal(viewAt(1, 1440).across, VIEW.last - VIEW.first)
  assert.equal(viewAt(1, 390, true).across, VIEW.last - VIEW.first)
  let from = -1
  for (let week = 0; week <= 14; week += 0.1) {
    const view = viewAt(week, 390)
    const at = (week - view.from) / view.across
    assert.ok(at > 0 && at < 0.75, `week ${week} at ${at}`)
    assert.ok(view.from >= from - 0.02, `the view goes back at week ${week}`)
    from = view.from
  }
})

test('the print goes out into the page at its head and its foot, and stays out of the words', () => {
  for (const [width, height] of [[1440, 810], [390, 844]] as const) {
    const light = lightFor(width, height)
    for (const week of [0, 1, 4, 14]) {
      paintSemester(light, { semester, week, view: viewAt(week, width), shape: width / height, seconds: 0 })
      const row = (share: number, till = 1) => {
        const j = Math.min(light.height - 1, Math.floor(share * light.height))
        let most = 0
        for (let i = 0; i < light.width * till; i++) for (let c = 0; c < 3; c++) most = Math.max(most, light.data[(j * light.width + i) * 4 + c]!)
        return most
      }
      assert.ok(row(0.999) < 12, `foot at week ${week}`)
      assert.ok(row(0.25, 0.4) < 24, `words at week ${week}`)
    }
  }
})
