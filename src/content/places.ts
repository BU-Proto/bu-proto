// Where things are, for the globe on the landing: home, and the cities its arcs run out to.
// Longitude first, then latitude, in degrees.

export type LonLat = readonly [lon: number, lat: number]

/** A city on the globe, and what its chip says: its name and its country. */
export type WorldPlace = { name: string; country: string; at: LonLat }

/** Proto's home, where the globe opens and every arc starts. */
export const HOME_PLACE = { name: 'Boston', alt: 'Home', at: [-71.0589, 42.3601] as LonLat } as const

/**
 * Where Proto's builders come from: the globe runs an arc out from Boston to each. These are a
 * spread across the world to stand in until we have members' real home cities; put those here,
 * a line each. The globe reaches them in the order its turn east from Boston brings them round,
 * whatever order they're listed in, and a chip says "City, Country", so keep both short.
 */
export const WORLD_PLACES: readonly WorldPlace[] = [
  { name: 'Bogotá', country: 'Colombia', at: [-74.0721, 4.711] },
  { name: 'São Paulo', country: 'Brazil', at: [-46.6333, -23.5505] },
  { name: 'London', country: 'UK', at: [-0.1276, 51.5072] },
  { name: 'Lagos', country: 'Nigeria', at: [3.3792, 6.5244] },
  { name: 'Nairobi', country: 'Kenya', at: [36.8219, -1.2921] },
  { name: 'Dubai', country: 'UAE', at: [55.2708, 25.2048] },
  { name: 'Mumbai', country: 'India', at: [72.8777, 19.076] },
  { name: 'Seoul', country: 'South Korea', at: [126.978, 37.5665] },
]

/** A campus in the city at the landing's end, and what its chip says: the school's full name. */
export type CityPlace = { name: string; at: LonLat }

/**
 * The four campuses the landing ends on, once the globe has come down on Boston, in the order they
 * come in: the nearest first, then across the river and up to the farthest. Each is where its pin
 * goes: Northeastern's Centennial Common, Marsh Plaza on Boston University's stretch of
 * Commonwealth Avenue, MIT's Great Dome over Killian Court, and Harvard Yard.
 */
export const CITY_PLACES: readonly CityPlace[] = [
  { name: 'Northeastern University', at: [-71.0892, 42.3398] },
  { name: 'Boston University', at: [-71.1066, 42.3503] },
  { name: 'Massachusetts Institute of Technology', at: [-71.0921, 42.3597] },
  { name: 'Harvard University', at: [-71.1167, 42.3744] },
]
