// Reading pictures safely: what a file is by its first bytes, and fetching one from another
// server for the page (routes/pictures.ts) without ever passing on anything that isn't a picture.

import { allowedPicture } from '../../shared/pictures.ts'
import { ApiError } from './http.ts'

/** The kinds of picture the site takes, by their usual file extension, and each one's type. */
export const PICTURE_TYPES = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  avif: 'image/avif',
} as const
export type PictureKind = keyof typeof PICTURE_TYPES

/** What the file is by its first bytes (16 are enough), never by its name or the type it claims. */
export function sniffPicture(bytes: Uint8Array): PictureKind | null {
  const at = (offset: number, ...values: number[]) => values.every((value, index) => bytes[offset + index] === value)
  if (at(0, 0xff, 0xd8, 0xff)) return 'jpg'
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'png'
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return 'webp'
  if (at(0, 0x47, 0x49, 0x46, 0x38) && (at(4, 0x37, 0x61) || at(4, 0x39, 0x61))) return 'gif'
  // An AVIF file is an ISO box: its size, then "ftyp", then the brand "avif" or "avis".
  if (at(4, 0x66, 0x74, 0x79, 0x70) && (at(8, 0x61, 0x76, 0x69, 0x66) || at(8, 0x61, 0x76, 0x69, 0x73))) return 'avif'
  return null
}

/** Settings for fetching a picture from another server. */
export const PICTURE_FETCH = {
  /** The most a picture may weigh. Devpost's full-size covers run to about 2 MB. */
  maxBytes: 8 * 1024 * 1024,
  /** How long to wait for the other server, in ms. */
  timeoutMs: 10_000,
  /** How long the edge keeps a fetched picture, in seconds: the addresses never change their picture. */
  edgeSeconds: 30 * 24 * 60 * 60,
} as const

const NOT_AVAILABLE = 'That picture isn’t available.'

/** The body, read to the end, or null as soon as it runs past `max` bytes (the rest is never read). */
export async function readCapped(body: ReadableStream<Uint8Array> | null, max: number): Promise<Uint8Array<ArrayBuffer> | null> {
  if (!body) return new Uint8Array(0)
  const reader = body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > max) {
      await reader.cancel().catch(() => {})
      return null
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(size)
  let at = 0
  for (const chunk of chunks) {
    bytes.set(chunk, at)
    at += chunk.byteLength
  }
  return bytes
}

/**
 * A picture from one of the allowed servers (shared/pictures.ts), as bytes and the type its bytes
 * show. Refused with 400 when the address isn't allowed, and with 502 when the server answers with
 * anything but the picture itself: an error, a redirect (to anywhere, so it can never lead off the
 * list), a type that isn't an image, a file over the size cap, or bytes that aren't a picture.
 */
export async function fetchPicture(
  raw: string,
  fetcher: (url: string, init: RequestInit) => Promise<Response> = fetch,
): Promise<{ bytes: Uint8Array<ArrayBuffer>; kind: PictureKind }> {
  const url = allowedPicture(raw)
  if (!url) throw new ApiError(400, 'That picture’s address isn’t one this site shows.')

  const response = await fetcher(url.href, {
    redirect: 'manual',
    headers: { Accept: 'image/avif,image/webp,image/png,image/jpeg,image/gif;q=0.8' },
    signal: AbortSignal.timeout(PICTURE_FETCH.timeoutMs),
    // Kept at Cloudflare's edge, so each picture is fetched from its server once in a long while.
    cf: { cacheEverything: true, cacheTtl: PICTURE_FETCH.edgeSeconds },
  } as RequestInit).catch(() => null)
  if (!response) throw new ApiError(502, NOT_AVAILABLE)

  const refuse = async () => {
    await response.body?.cancel().catch(() => {})
    throw new ApiError(502, NOT_AVAILABLE)
  }
  if (response.status !== 200) return refuse()
  if (!(response.headers.get('Content-Type') ?? '').toLowerCase().startsWith('image/')) return refuse()
  if (Number(response.headers.get('Content-Length') ?? 0) > PICTURE_FETCH.maxBytes) return refuse()

  const bytes = await readCapped(response.body, PICTURE_FETCH.maxBytes)
  const kind = bytes && sniffPicture(bytes.subarray(0, 16))
  if (!bytes || !kind) throw new ApiError(502, NOT_AVAILABLE)
  return { bytes, kind }
}
