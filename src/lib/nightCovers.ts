// Which photograph each night's poster on the landing is printed over (components/NightPosters): the
// night's own when it has one, and otherwise a credited one of campus (content/covers).

import type { ProtoEvent } from '../../shared/api.ts'
import { readablePicture } from '../../shared/pictures.ts'
import { BUILD_NIGHT_COVERS, EVENT_COVERS, type CoverPhoto } from '../content/covers.ts'

/** A poster's photograph. */
export interface NightPhoto {
  /** Its address, and its copies by width for a srcset when its server has them. */
  src: string
  srcSet?: string
  /** A small copy whose pixels the page can read, for printing it in the inks. */
  readable: string
  alt: string
  /** The place to keep in sight when it is cropped, as shares of its width and height. */
  focus: readonly [x: number, y: number]
  /** Who took it and on what terms, where it isn't the night's own. */
  credit: Pick<CoverPhoto, 'author' | 'license' | 'source'> | null
}

/** The widths Commons serves a photo at. */
const COMMONS_WIDTHS = [500, 960, 1280, 1920] as const

/** A Commons photo's copy at one of those widths. */
const at = (src: string, width: number) => src.replace(/\/\d+px-/, `/${width}px-`)

function fromCover(cover: CoverPhoto & { focus?: readonly [number, number] }): NightPhoto {
  const largest = Number(cover.src.match(/\/(\d+)px-/)?.[1] ?? 0)
  const widths = COMMONS_WIDTHS.filter((width) => width <= largest)
  const { src, alt, author, license, source } = cover
  return {
    src,
    srcSet: widths.length > 0 ? widths.map((width) => `${at(src, width)} ${width}w`).join(', ') : undefined,
    readable: widths.length > 0 ? at(src, 500) : src,
    alt,
    focus: cover.focus ?? [0.5, 0.4],
    credit: { author, license, source },
  }
}

/**
 * Each night's photograph, in the nights' order, no two the same. A night without its own starts
 * from the one its number gives it, so it keeps it from week to week, and takes the next only when
 * a night before it on the wall already has that one.
 */
export function nightPhotos(nights: readonly Pick<ProtoEvent, 'id' | 'kind' | 'title' | 'photo'>[]): NightPhoto[] {
  const taken = new Set<string>()
  return nights.map(({ id, kind, title, photo }) => {
    if (photo) return { src: photo, readable: readablePicture(photo), alt: `The picture for ${title}`, focus: [0.5, 0.4], credit: null }
    const weekly = kind === 'Build night' || kind === 'Hack night'
    const start = id % BUILD_NIGHT_COVERS.length
    const inTurn = [...BUILD_NIGHT_COVERS.slice(start), ...BUILD_NIGHT_COVERS.slice(0, start)]
    const choices: readonly CoverPhoto[] = weekly ? inTurn : [EVENT_COVERS[kind], ...inTurn]
    const cover = choices.find(({ src }) => !taken.has(src)) ?? choices[0]!
    taken.add(cover.src)
    return fromCover(cover)
  })
}
