// The landing's held screen, painted: the night, the globe, the route and pins, the traveller and
// the city at the end, each frame's light as lib/globeLight, lib/travellerLight and lib/cityLight
// paint it. Painting is most of what the held screen costs a frame, so it runs off the page's own
// thread (heroPaint.worker.ts), a frame's job at a time, and PixelHero prints what comes back
// (heroPaintClient.ts).
//
// A job is everything a frame is painted from, as plain numbers: PixelHero works out the story's
// poses and where everything goes, and hands this the painters' settings. What comes back is each
// picture of light as painted, copied into arrays the page can keep, print and give back to be
// painted into again. No DOM here.

import { GLOBE_SAMPLES, globeReady, paintGlobe, paintMarks, paintSky, prepareGlobe, skyImage, type GlobeLight, type GlobeMarks, type LightImage, type SkyLight } from './globeLight.ts'
import { cityModel } from './bostonMap.ts'
import { cityImage, cityMarks, paintCity, type CityLight, type CityMarks } from './cityLight.ts'
import { lightImage, paintTile, tilePicture, type TileState } from './travellerLight.ts'

/** The route's most samples: a sample a cell over as much of the globe as it crosses. */
export const ROUTE_SAMPLES = 160_000

/** The screen the pictures are made for: CSS px, and a cell's side. */
export type HeroSize = { width: number; height: number; grain: number }

/** A frame of the story, from the cover on, and of the city after it. */
export type StoryJob = {
  kind: 'story'
  /** The night's settings, or null for no night. */
  sky: SkyLight | null
  /** The globe's, or null once the city covers the screen. */
  globe: GlobeLight | null
  marks: GlobeMarks
  /** The traveller's square and time, its cell, and how far it is in, or null while it isn't flying. */
  traveller: { state: TileState; grain: number; shown: number } | null
  /** The city's, painted over the globe and mixed into its light, or null before it comes. */
  city: CityLight | null
}

/** A frame of the morph: the planet alone. */
export type MorphJob = { kind: 'morph'; globe: GlobeLight }

export type HeroJob = StoryJob | MorphJob

/** What a job painted, each picture of light only if there is anything of it to print. */
export type HeroPainted = {
  /** Whether the globe's maps are made: until they are, the planet paints nothing. */
  ready: boolean
  sky: LightImage | null
  planet: LightImage | null
  route: LightImage | null
  traveller: LightImage | null
  /** The city's light, and its single cells (lib/cityLight). */
  city: LightImage | null
  cityMarks: CityMarks | null
  /** What painting took, ms. */
  ms: number
}

/**
 * Arrays to copy pictures into, given back once printed: a job's pictures are taken from here, so
 * frame after frame the same few arrays go round.
 */
export class Spares {
  private readonly kept: Float32Array[] = []
  /** An array of at least `length` floats: a spare one if there is one, else a new one. */
  take(length: number): Float32Array {
    let best = -1
    for (let k = 0; k < this.kept.length; k++) {
      const size = this.kept[k]!.length
      if (size >= length && (best < 0 || size < this.kept[best]!.length)) best = k
    }
    if (best >= 0) return this.kept.splice(best, 1)[0]!
    // Rounded up, so one array serves a picture that grows a little from frame to frame.
    return new Float32Array(Math.max(1, Math.ceil(length / 16384)) * 16384)
  }
  give(data: Float32Array): void {
    if (data.length > 0 && this.kept.length < 16) this.kept.push(data)
  }
}

/**
 * The painter: the pictures of light for a screen, kept and painted into a job at a time. What it
 * returns are copies, taken from its spares, for the page on the other thread to keep.
 */
export class HeroPainter {
  readonly spares = new Spares()
  private size: HeroSize | null = null
  private sky: LightImage | null = null
  private readonly planet: LightImage = { width: 0, height: 0, data: new Float32Array(GLOBE_SAMPLES * 4), x: 0, y: 0, scale: 1.5 }
  private readonly route: LightImage = { width: 0, height: 0, data: new Float32Array(ROUTE_SAMPLES * 4), x: 0, y: 0, scale: 1.5 }
  private readonly traveller = lightImage(64 * 64)
  private city: LightImage | null = null
  private readonly cityMarks = cityMarks()

  /** The pictures made for a screen, again only when it or its cells have changed size. */
  setSize(size: HeroSize): void {
    const was = this.size
    if (was && was.width === size.width && was.height === size.height && was.grain === size.grain) return
    this.size = size
    this.sky = skyImage(size.width, size.height, size.grain)
    this.city = null
  }

  /** The slow work done ahead, so the first frames are quick: the globe's maps, the traveller's picture and the city. */
  prepare(): void {
    prepareGlobe()
    tilePicture()
    cityModel()
  }

  paint(job: HeroJob): HeroPainted {
    const began = performance.now()
    const out: HeroPainted = { ready: false, sky: null, planet: null, route: null, traveller: null, city: null, cityMarks: null, ms: 0 }
    if (job.kind === 'story' && job.sky && this.sky && paintSky(this.sky, job.sky)) out.sky = this.keep(this.sky)
    const planet = job.globe && paintGlobe(this.planet, job.globe)
    if (planet) out.planet = this.keep(this.planet)
    out.ready = globeReady()
    if (job.kind === 'story') {
      paintMarks(this.route, job.marks)
      if (this.route.width > 0) out.route = this.keep(this.route)
      const flying = job.traveller
      if (flying) {
        const traveller = this.traveller
        paintTile(traveller, tilePicture(), flying.state, flying.grain)
        for (let k = 3, n = traveller.width * traveller.height * 4; k < n; k += 4) traveller.data[k] = traveller.data[k]! * flying.shown
        out.traveller = this.keep(traveller)
      }
      const lights = job.city
      if (lights) {
        const size = this.size
        this.city ??= cityImage(size?.width ?? lights.width, size?.height ?? lights.height, size?.grain ?? lights.grain)
        lights.globe = planet ? this.planet : null
        if (paintCity(this.city, this.cityMarks, lights)) {
          out.city = this.keep(this.city)
          const count = this.cityMarks.count
          const data = this.spares.take(count * 4)
          data.set(this.cityMarks.data.subarray(0, count * 4))
          out.cityMarks = { data, count }
        }
        lights.globe = null
      }
    }
    out.ms = performance.now() - began
    return out
  }

  /** A copy of a picture as painted. */
  private keep(image: LightImage): LightImage {
    const length = image.width * image.height * 4
    const data = this.spares.take(length)
    data.set(image.data.subarray(0, length))
    return { width: image.width, height: image.height, data, x: image.x, y: image.y, scale: image.scale }
  }
}

/** Every array a painted job holds, to move to another thread or give back as spares. */
export function arraysOf(painted: HeroPainted): Float32Array[] {
  const arrays: Float32Array[] = []
  for (const image of [painted.sky, painted.planet, painted.route, painted.traveller, painted.city]) if (image) arrays.push(image.data)
  if (painted.cityMarks) arrays.push(painted.cityMarks.data)
  return arrays
}
