// Default cover photos for events with no photo of their own: Boston University buildings and
// views from Wikimedia Commons. Each is credited on the page, as its licence requires. A cover
// added in the portal always wins; swap these for Proto's own photos as they come in.

import type { EventKind } from '../../shared/constants.ts'

export interface CoverPhoto {
  src: string
  alt: string
  author: string
  license: string
  /** The photo's page on Commons, for the credit link. */
  source: string
}

const commons = (path: string, file: string) =>
  `https://upload.wikimedia.org/wikipedia/commons/thumb/${path}/${file}/1920px-${file}`

const CDS: CoverPhoto = {
  src: commons('e/e2', 'Boston_University_Center_for_Computing_and_Data_Sciences_June_2025_1.jpg'),
  alt: 'The Center for Computing and Data Sciences on Commonwealth Avenue',
  author: '4300streetcar',
  license: 'CC BY 4.0',
  source: 'https://commons.wikimedia.org/wiki/File:Boston_University_Center_for_Computing_and_Data_Sciences_June_2025_1.jpg',
}

/** A cover at thumbnail size: Commons serves a 500px copy beside the 1920px one. */
export const coverThumb = (src: string) => src.replace('/1920px-', '/500px-')

/** A cover at the sizes Commons serves between the thumbnail and the full 1920px, for a srcset. */
export const coverSrcSet = (src: string) =>
  [500, 960, 1280].map((width) => `${src.replace('/1920px-', `/${width}px-`)} ${width}w`).join(', ')

const BASE_COVERS: Record<Exclude<EventKind, 'Fireside' | 'Social' | 'Pitch night'>, CoverPhoto> = {
  'Build night': CDS,
  'Hack night': CDS,
  'Demo night': {
    src: commons('6/60', '2023-0323-Boston_University_Center_of_Computing_and_Data_Science.jpg'),
    alt: 'The Center for Computing and Data Sciences seen across the Charles River',
    author: 'Bobak Ha’Eri',
    license: 'CC BY 3.0',
    source: 'https://commons.wikimedia.org/wiki/File:2023-0323-Boston_University_Center_of_Computing_and_Data_Science.jpg',
  },
  'Why hackathons': {
    src: commons('0/07', 'Boston_University_Marsh_Chapel%2C_Boston_MA.jpg'),
    alt: 'Marsh Chapel at Boston University',
    author: 'John Phelan',
    license: 'CC BY 3.0',
    source: 'https://commons.wikimedia.org/wiki/File:Boston_University_Marsh_Chapel,_Boston_MA.jpg',
  },
  Panel: {
    src: commons('7/72', 'Mugar_Memorial_Library_from_Commonwealth_Avenue%2C_July_2021.jpg'),
    alt: 'Mugar Memorial Library from Commonwealth Avenue',
    author: 'Pi.1415926535',
    license: 'CC BY-SA 4.0',
    source: 'https://commons.wikimedia.org/wiki/File:Mugar_Memorial_Library_from_Commonwealth_Avenue,_July_2021.jpg',
  },
  Workshop: {
    src: commons('2/2f', 'Boston_University_College_of_Arts_and_Sciences.jpg'),
    alt: 'The College of Arts and Sciences on Commonwealth Avenue',
    author: 'Fletcher6',
    license: 'CC BY-SA 3.0',
    source: 'https://commons.wikimedia.org/wiki/File:Boston_University_College_of_Arts_and_Sciences.jpg',
  },
  'Prep night': {
    src: commons('3/37', 'Sunset_and_Photonics_Center.JPG'),
    alt: 'The Photonics Center at sunset',
    author: 'Pi.1415926535',
    license: 'CC BY-SA 3.0',
    source: 'https://commons.wikimedia.org/wiki/File:Sunset_and_Photonics_Center.JPG',
  },
}

/** Firesides share the panel's photo, socials and pitch nights the workshop's. */
export const EVENT_COVERS: Record<EventKind, CoverPhoto> = {
  ...BASE_COVERS,
  Fireside: BASE_COVERS.Panel,
  Social: BASE_COVERS.Workshop,
  'Pitch night': BASE_COVERS.Workshop,
}

/**
 * The building build nights are in and the street outside it, each from somewhere else and in
 * another light, so a run of them on the landing (components/NightPosters) is never one picture
 * over and over: which night gets which is lib/nightCovers'. They are in an order that keeps two
 * alike apart. `focus` is the place to keep in sight when one is cropped, as shares of its width
 * and height.
 */
export const BUILD_NIGHT_COVERS: readonly (CoverPhoto & { focus: readonly [x: number, y: number] })[] = [
  {
    src: commons('c/cf', 'MBTA_Green_Line_Pride_train_near_BU_East_June_2025.jpg'),
    alt: 'A Green Line train in Pride colors on Commonwealth Avenue, near BU East',
    author: '4300streetcar',
    license: 'CC BY 4.0',
    source: 'https://commons.wikimedia.org/wiki/File:MBTA_Green_Line_Pride_train_near_BU_East_June_2025.jpg',
    focus: [0.36, 0.6],
  },
  {
    src: commons('c/c2', 'Boston_University_Center_for_Computing_and_Data_Sciences_-_1.jpg'),
    alt: 'The red fins of the Center for Computing and Data Sciences behind green trees',
    author: 'Daderot',
    license: 'CC0',
    source: 'https://commons.wikimedia.org/wiki/File:Boston_University_Center_for_Computing_and_Data_Sciences_-_1.jpg',
    focus: [0.6, 0.45],
  },
  {
    src: commons('9/9c', 'BU_Data_Sciences_Building.jpg'),
    alt: 'The Center for Computing and Data Sciences from below, under heavy cloud',
    author: 'Pacamah',
    license: 'CC BY-SA 4.0',
    source: 'https://commons.wikimedia.org/wiki/File:BU_Data_Sciences_Building.jpg',
    focus: [0.5, 0.36],
  },
  { ...BASE_COVERS['Demo night'], focus: [0.5, 0.55] },
  {
    // The photo itself is 1278px wide, so 960px is the largest copy Commons serves.
    src: commons('3/39', 'Boston_University_CDS_building.jpg').replace('/1920px-', '/960px-'),
    alt: 'The Center for Computing and Data Sciences at dusk, its lower floors lit',
    author: 'Jennyxch',
    license: 'CC BY-SA 4.0',
    source: 'https://commons.wikimedia.org/wiki/File:Boston_University_CDS_building.jpg',
    focus: [0.42, 0.42],
  },
  {
    src: commons('3/34', 'BU_Data_Science_Facade.jpg'),
    alt: 'Low sun on the Boston skyline, the Center for Computing and Data Sciences at its edge',
    author: 'Pacamah',
    license: 'CC BY-SA 4.0',
    source: 'https://commons.wikimedia.org/wiki/File:BU_Data_Science_Facade.jpg',
    focus: [0.53, 0.62],
  },
]

/** For hackathons without a cover: the BU Bridge, where every trip out of Boston starts. */
export const HACKATHON_COVER: CoverPhoto = {
  src: commons('8/81', 'Boston_University_Bridge_March_2025_1.jpg'),
  alt: 'The Boston University Bridge over the Charles River',
  author: '4300streetcar',
  license: 'CC BY 4.0',
  source: 'https://commons.wikimedia.org/wiki/File:Boston_University_Bridge_March_2025_1.jpg',
}
