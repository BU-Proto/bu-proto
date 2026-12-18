// npm test: the shore round Boston as lib/bostonCoast keeps it: the harbor's islands and the
// peninsulas round the bay are land, the bay and the harbor's roads are sea, and the city's own
// ground has the same sea as the metro round it.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cityModel, GROUND, groundAt, MAP, seaAt } from './bostonMap.ts'
import { toPlane } from './pixelCity.ts'

const at = (lat: number, lon: number) => toPlane([lon, lat])

test('the islands and the peninsulas round the bay are land', () => {
  const land: Record<string, [number, number]> = {
    'Nahant': [42.425, -70.925],
    'the Nahant causeway': [42.437, -70.935],
    'Deer Island': [42.352, -70.958],
    'Long Island': [42.321, -70.965],
    'Spectacle Island': [42.326, -70.987],
    'Winthrop': [42.375, -70.98],
    'Logan': [42.365, -71.012],
    'Hull': [42.302, -70.907],
    'Marblehead': [42.5, -70.86],
    'downtown': [42.358, -71.06],
  }
  for (const [name, [lat, lon]] of Object.entries(land)) assert.equal(seaAt(...at(lat, lon)), false, `${name} on land`)
})

test('the bay and the harbor between the islands are sea', () => {
  const sea: Record<string, [number, number]> = {
    'Massachusetts Bay east of Boston': [42.35, -70.8],
    'Broad Sound': [42.39, -70.93],
    'President Roads': [42.336, -70.975],
    'Quincy Bay': [42.285, -70.99],
    'the inner harbor': [42.356, -71.035],
    'Lynn Harbor': [42.45, -70.95],
  }
  for (const [name, [lat, lon]] of Object.entries(sea)) assert.equal(seaAt(...at(lat, lon)), true, `${name} at sea`)
})

test("the city's ground has the metro's sea", () => {
  // East of the river's mouth and the channel, where the only water is the sea, the city's water
  // is the shore's sea a texel at a time, but for a few texels a building's corner stands over.
  const city = cityModel()
  let count = 0
  let differ = 0
  const size = Math.round((2 * MAP.half) / MAP.texel)
  for (let j = 0; j < size; j += 5)
    for (let i = 0; i < size; i += 5) {
      // The middle of a texel, as the ground is laid down.
      const e = -MAP.half + (i + 0.5) * MAP.texel
      const n = MAP.half - (j + 0.5) * MAP.texel
      if (e < 4.5) continue
      count++
      const wet = groundAt(city, e, n) === GROUND.water
      if (wet !== seaAt(e, n)) differ++
    }
  assert.ok(differ / count < 0.005, `${differ} of ${count} differ`)
})
