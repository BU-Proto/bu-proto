// Where things are, for the globe on the landing. A hackathon's location is matched here by its
// text ("Providence, RI"); one that isn't listed, a venue name or "Online" simply isn't drawn, so
// add a line when a trip goes somewhere new. Longitude first, then latitude, in degrees.

export type LonLat = readonly [lon: number, lat: number]

/** Proto's home, where the globe opens. */
export const HOME_PLACE = { name: 'Boston', alt: 'Home', at: [-71.0589, 42.3601] as LonLat } as const

export const PLACES: Readonly<Record<string, LonLat>> = {
  'boston, ma': [-71.0589, 42.3601],
  'cambridge, ma': [-71.1097, 42.3736],
  'amherst, ma': [-72.5199, 42.3732],
  'worcester, ma': [-71.8023, 42.2626],
  'providence, ri': [-71.4128, 41.824],
  'new haven, ct': [-72.9279, 41.3083],
  'hanover, nh': [-72.2896, 43.7022],
  'burlington, vt': [-73.2121, 44.4759],
  'orono, me': [-68.6719, 44.8831],
  'new york, ny': [-74.006, 40.7128],
  'ithaca, ny': [-76.5019, 42.444],
  'troy, ny': [-73.6918, 42.7284],
  'rochester, ny': [-77.6088, 43.1566],
  'princeton, nj': [-74.6672, 40.3573],
  'new brunswick, nj': [-74.4518, 40.4862],
  'philadelphia, pa': [-75.1652, 39.9526],
  'pittsburgh, pa': [-79.9959, 40.4406],
  'college park, md': [-76.9369, 38.9807],
  'baltimore, md': [-76.6122, 39.2904],
  'washington, dc': [-77.0369, 38.9072],
  'charlottesville, va': [-78.4767, 38.0293],
  'blacksburg, va': [-80.4139, 37.2296],
  'durham, nc': [-78.8986, 35.994],
  'chapel hill, nc': [-79.0558, 35.9132],
  'atlanta, ga': [-84.388, 33.749],
  'gainesville, fl': [-82.3248, 29.6516],
  'miami, fl': [-80.1918, 25.7617],
  'nashville, tn': [-86.7816, 36.1627],
  'columbus, oh': [-82.9988, 39.9612],
  'ann arbor, mi': [-83.743, 42.2808],
  'west lafayette, in': [-86.9081, 40.4259],
  'chicago, il': [-87.6298, 41.8781],
  'evanston, il': [-87.6877, 42.0451],
  'urbana, il': [-88.2073, 40.1106],
  'champaign, il': [-88.2434, 40.1164],
  'madison, wi': [-89.4012, 43.0731],
  'minneapolis, mn': [-93.265, 44.9778],
  'st. louis, mo': [-90.1994, 38.627],
  'austin, tx': [-97.7431, 30.2672],
  'houston, tx': [-95.3698, 29.7604],
  'dallas, tx': [-96.797, 32.7767],
  'boulder, co': [-105.2705, 40.015],
  'denver, co': [-104.9903, 39.7392],
  'salt lake city, ut': [-111.891, 40.7608],
  'tempe, az': [-111.94, 33.4255],
  'los angeles, ca': [-118.2437, 34.0522],
  'irvine, ca': [-117.8265, 33.6846],
  'san diego, ca': [-117.1611, 32.7157],
  'la jolla, ca': [-117.2713, 32.8328],
  'santa cruz, ca': [-122.0308, 36.9741],
  'stanford, ca': [-122.1697, 37.4275],
  'palo alto, ca': [-122.143, 37.4419],
  'san francisco, ca': [-122.4194, 37.7749],
  'berkeley, ca': [-122.273, 37.8715],
  'davis, ca': [-121.7405, 38.5449],
  'portland, or': [-122.6784, 45.5152],
  'seattle, wa': [-122.3321, 47.6062],
  'vancouver, bc': [-123.1207, 49.2827],
  'waterloo, on': [-80.5204, 43.4643],
  'toronto, on': [-79.3832, 43.6532],
  'kingston, on': [-76.486, 44.2312],
  'montreal, qc': [-73.5673, 45.5017],
  'london, uk': [-0.1276, 51.5072],
}

/** A location's place, if it's one we know: "Providence, RI", any case and spacing, a trailing ", USA" allowed. */
export function placeOf(location: string): LonLat | null {
  const key = location
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/,?\s*(usa|us|united states)$/, '')
    .trim()
  return PLACES[key] ?? null
}
